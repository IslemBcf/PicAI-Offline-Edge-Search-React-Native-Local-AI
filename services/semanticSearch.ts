import * as MediaLibrary from 'expo-media-library';
import { GalleryAsset } from './gallery';
import { supabase } from './supabase';

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
const EMBEDDING_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key=${GEMINI_API_KEY}`;

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface SearchResult {
  matchedAssets: GalleryAsset[];
  totalAnalyzed: number;
  matchCount: number;
  error?: string;
}

interface EmbeddingResponse {
  embedding?: {
    values: number[];
  };
  error?: {
    message: string;
  };
}

interface MatchResult {
  local_asset_id: string;
  similarity: number;
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

/**
 * Generates an embedding for a text query using Gemini.
 */
async function generateTextEmbedding(text: string): Promise<number[] | null> {
  if (!GEMINI_API_KEY) throw new Error('Missing Gemini API Key in .env');

  const payload = {
    model: 'models/gemini-embedding-2',
    content: {
      parts: [
        { text }
      ]
    },
    outputDimensionality: 768,
  };

  const response = await fetch(EMBEDDING_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as EmbeddingResponse;

  if (!response.ok || data.error) {
    console.error('[SemanticSearch] Gemini Embedding API Error:', data.error?.message || response.statusText);
    return null;
  }

  if (data.embedding && Array.isArray(data.embedding.values)) {
    return data.embedding.values;
  }

  return null;
}

/**
 * Resolves a list of local_asset_ids directly from the device's MediaLibrary,
 * completely bypassing any truncated in-memory state.
 */
async function resolveAssetsFromDevice(assetIds: string[]): Promise<GalleryAsset[]> {
  const resolved: GalleryAsset[] = [];

  for (const id of assetIds) {
    try {
      const info = await MediaLibrary.getAssetInfoAsync(id);
      if (info) {
        resolved.push({
          id: info.id,
          uri: info.localUri || info.uri,
          filename: info.filename,
          width: info.width,
          height: info.height,
          creationTime: info.creationTime,
          mediaType: info.mediaType as string,
        });
      }
    } catch (err) {
      console.warn(`[SemanticSearch] Could not resolve asset ${id}:`, err);
    }
  }

  return resolved;
}

// ─── Core Search Function ─────────────────────────────────────────────────────

/**
 * Performs a vector search by embedding the user's query and finding the closest matches
 * in the Supabase pgvector database, then resolving matched photos directly from the device.
 */
export async function performSemanticSearch(
  userQuery: string,
  _localAssets: GalleryAsset[] // kept for interface compat but no longer used for matching
): Promise<SearchResult> {
  const trimmed = userQuery.trim();
  if (!trimmed) {
    return {
      matchedAssets: [],
      totalAnalyzed: 0,
      matchCount: 0,
      error: 'Empty query provided.',
    };
  }

  try {
    // 1. Get current user (use fallback UUID for guests)
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    const userId = user?.id || '00000000-0000-0000-0000-000000000000';

    // 2. Generate text embedding for the query.
    // We MUST use the official Gemini prefix here. Without it, text embeddings 
    // and image embeddings are completely unaligned in vector space (scoring ~0.35).
    // With it, a generic search like "car" scores ~0.64, clearing our threshold.
    const enhancedQuery = "task: search result | query: " + trimmed;
    const queryEmbedding = await generateTextEmbedding(enhancedQuery);
    if (!queryEmbedding) {
      throw new Error('Failed to generate query embedding.');
    }

    // 3. Perform vector similarity search via Supabase RPC.
    // Quality cutoff set to 0.60 as requested.
    const { data, error: rpcError } = await supabase.rpc('match_photos', {
      query_embedding: queryEmbedding,
      match_threshold: 0.60,
      match_count: 15,
      p_user_id: userId
    });

    if (rpcError) {
      console.error('[SemanticSearch] Supabase RPC Error:', rpcError.message);
      return {
        matchedAssets: [],
        totalAnalyzed: 0,
        matchCount: 0,
      };
    }

    // Sort results by similarity descending (highest relevance first)
    const rawMatches = (data as MatchResult[]) || [];
    let matches = rawMatches.sort((a, b) => b.similarity - a.similarity);

    // 4. Client-Side Drop-Off Filter (Safety Net)
    // If we have matches, prevent low-scoring irrelevant noise from padding the results.
    if (matches.length > 0) {
      const topScore = matches[0].similarity;
      // We truncate the array if the similarity drops drastically below the top score.
      const DROP_OFF_TOLERANCE = 0.04;
      matches = matches.filter(m => (topScore - m.similarity) <= DROP_OFF_TOLERANCE);
    }

    console.log(`[SemanticSearch] Found ${matches.length} matches after quality filtering.`);
    if (matches.length > 0) {
      console.log(`[SemanticSearch] Top match similarity: ${matches[0].similarity}`);
      console.log(`[SemanticSearch] Lowest match similarity: ${matches[matches.length - 1].similarity}`);
    }

    if (matches.length === 0) {
      return {
        matchedAssets: [],
        totalAnalyzed: 0,
        matchCount: 0,
      };
    }

    // 4. Deduplicate asset IDs to prevent duplicate React keys.
    //    The RPC can return the same local_asset_id more than once if duplicates
    //    exist in photo_embeddings (e.g. re-indexed photos).
    const seen = new Set<string>();
    const uniqueIds: string[] = [];
    for (const m of matches) {
      if (!seen.has(m.local_asset_id)) {
        seen.add(m.local_asset_id);
        uniqueIds.push(m.local_asset_id);
      }
    }

    // 5. Resolve matched assets DIRECTLY from the device's MediaLibrary
    //    This completely bypasses the truncated localAssets array from the UI state.
    const matchedAssets = await resolveAssetsFromDevice(uniqueIds);

    console.log(`[SemanticSearch] Resolved ${matchedAssets.length}/${uniqueIds.length} unique assets from device.`);

    return {
      matchedAssets,
      totalAnalyzed: matches.length,
      matchCount: matchedAssets.length,
    };
  } catch (error: any) {
    console.error('[SemanticSearch] Exception:', error);
    return {
      matchedAssets: [],
      totalAnalyzed: 0,
      matchCount: 0,
      error: error.message || 'A network or processing error occurred.',
    };
  }
}


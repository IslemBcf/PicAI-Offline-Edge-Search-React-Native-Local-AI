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

    // 2. Generate text embedding for the query with Gemini multimodal alignment prefix
    const enhancedQuery = "task: search result | query: " + trimmed;
    const queryEmbedding = await generateTextEmbedding(enhancedQuery);
    if (!queryEmbedding) {
      throw new Error('Failed to generate query embedding.');
    }

    // 3. Perform vector similarity search via Supabase RPC
    const { data, error: rpcError } = await supabase.rpc('match_photos', {
      query_embedding: queryEmbedding,
      match_threshold: 0.58,
      match_count: 50,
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

    const matches = (data as MatchResult[]) || [];
    console.log(`[SemanticSearch] Found ${matches.length} raw matches above threshold.`);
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

    // 4. Resolve matched assets DIRECTLY from the device's MediaLibrary
    //    This completely bypasses the truncated localAssets array from the UI state.
    const matchedIds = matches.map((m) => m.local_asset_id);
    const matchedAssets = await resolveAssetsFromDevice(matchedIds);

    console.log(`[SemanticSearch] Resolved ${matchedAssets.length}/${matches.length} assets from device.`);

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


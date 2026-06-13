import * as MediaLibrary from 'expo-media-library';
import { GalleryAsset } from './gallery';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CLIP_VIT_BASE_PATCH32_TEXT, TextEmbeddingsModule } from 'react-native-executorch';
import { localIndex } from './indexer';

// Variable to hold the local text embeddings model
let localClipModel: any = null;

// Helper to fetch the mapping from numerical IDs back to the device's local_asset_id
async function getAssetIdFromKey(numericKey: number): Promise<string | null> {
  try {
    const ASYNC_STORAGE_MAP_KEY = '@picai_vector_key_map';
    const data = await AsyncStorage.getItem(ASYNC_STORAGE_MAP_KEY);
    if (!data) return null;
    const map = JSON.parse(data);
    return map[numericKey] || null;
  } catch (err) {
    console.error('[SemanticSearch] Error reading key mapping:', err);
    return null;
  }
}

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
    // 0. Search Guard: Ensure index is not empty
    if (localIndex.count === 0) {
      console.warn("[Search] Aborting search: Index file is missing or empty.");
      return {
        matchedAssets: [],
        totalAnalyzed: 0,
        matchCount: 0,
      };
    }

    // 1. Vectorize the incoming search phrase locally
    if (!localClipModel) {
      console.log("[AI Engine] Starting download of text/image models...");
      try {
        localClipModel = await TextEmbeddingsModule.fromModelName(CLIP_VIT_BASE_PATCH32_TEXT);
      } catch (err) {
        console.error("[AI Engine] Error loading Text model:", err);
        throw err;
      }
    }

    // Augment short queries to align better with CLIP's training data for images
    const isShortQuery = userQuery.trim().split(/\s+/).length <= 2;
    const clipPrompt = isShortQuery ? `a photo of a ${userQuery.trim()}` : userQuery;
    
    const textVector = await localClipModel.forward(clipPrompt);

    if (!textVector) {
      throw new Error('Failed to generate local query embedding.');
    }

    // 2. Perform Approximate Nearest Neighbor (ANN) search against our local graph
    // We request the top 15 results.
    const searchResults = await localIndex.search(textVector, 15);

    if (!searchResults || searchResults.length === 0) {
      return {
        matchedAssets: [],
        totalAnalyzed: localIndex.count,
        matchCount: 0,
      };
    }

    // Map `expo-vector-search` SearchResult objects { key, distance } back to our format
    // similarity = 1 - distance (approximate since we used 'cos' metric)
    const rawMatches = searchResults.map((r: any) => ({
      numericKey: r.key,
      similarity: 1 - r.distance,
    }));

    // Sort by similarity descending
    let matches = rawMatches.sort((a: any, b: any) => b.similarity - a.similarity);

    // 3. Client-Side Drop-Off & Absolute Threshold Filter
    // We enforce an absolute minimum to avoid completely random images, 
    // and a drop-off to keep the group cohesive.
    const ABSOLUTE_MIN_SIMILARITY = 0.245; // Balanced threshold for better recall
    matches = matches.filter((m: any) => m.similarity >= ABSOLUTE_MIN_SIMILARITY);

    if (matches.length > 0) {
      const topScore = matches[0].similarity;
      const DROP_OFF_TOLERANCE = 0.025; // Balanced tolerance
      matches = matches.filter((m: any) => (topScore - m.similarity) <= DROP_OFF_TOLERANCE);
    }

    console.log(`[SemanticSearch] Found ${matches.length} vector matches after quality filtering.`);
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

    // 4. Map back to device IDs and deduplicate
    const seen = new Set<string>();
    const matchedAssets: GalleryAsset[] = [];
    
    // We fetch the whole map once to optimize lookups
    const ASYNC_STORAGE_MAP_KEY = '@picai_vector_key_map';
    const mapStr = await AsyncStorage.getItem(ASYNC_STORAGE_MAP_KEY);
    const keyMap = mapStr ? JSON.parse(mapStr) : {};

    // First: Collect OCR matches (Full Text Search)
    const queryLower = trimmed.toLowerCase();
    for (const key of Object.keys(keyMap)) {
      const mapped = keyMap[key];
      if (typeof mapped === 'object' && mapped.extractedText) {
        if (mapped.extractedText.toLowerCase().includes(queryLower)) {
          if (!seen.has(mapped.id)) {
            seen.add(mapped.id);
            matchedAssets.push(mapped);
          }
        }
      }
    }

    // Second: Collect Vector matches
    for (const m of matches) {
      const mapped = keyMap[m.numericKey];
      const assetId = typeof mapped === 'string' ? mapped : mapped?.id;
      
      if (assetId && !seen.has(assetId)) {
        seen.add(assetId);
        if (typeof mapped === 'object' && mapped.uri) {
           matchedAssets.push(mapped);
        } else {
           // Fallback to resolving from device if it's an old string mapping
           const resolved = await resolveAssetsFromDevice([assetId]);
           if (resolved.length > 0) matchedAssets.push(resolved[0]);
        }
      }
    }

    console.log(`[SemanticSearch] Resolved ${matchedAssets.length} unique assets (OCR + Vector).`);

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


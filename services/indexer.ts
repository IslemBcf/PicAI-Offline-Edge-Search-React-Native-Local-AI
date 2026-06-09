import * as MediaLibrary from 'expo-media-library';
import * as ImageManipulator from 'expo-image-manipulator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const ASYNC_STORAGE_INDEXED_KEY = '@picai_indexed_assets';
const ASYNC_STORAGE_CURSOR_KEY = '@picai_last_media_cursor';
const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
const EMBEDDING_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key=${GEMINI_API_KEY}`;

// ─── Abort Controller ─────────────────────────────────────────────────────────

let _aborted = false;

/** Call this to immediately stop any running sync loop. */
export function abortSync(): void {
  _aborted = true;
}

/** Wipe the local AsyncStorage cache and reset the abort flag. */
export async function resetIndexerState(): Promise<void> {
  _aborted = true;
  await AsyncStorage.multiRemove([ASYNC_STORAGE_INDEXED_KEY, ASYNC_STORAGE_CURSOR_KEY]);
  console.log('[Indexer] All local state cleared (indexed IDs + cursor).');
}

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface EmbeddingResponse {
  embedding?: {
    values: number[];
  };
  error?: {
    message: string;
  };
}

export interface BatchProgress {
  isSyncing: boolean;
  processed: number;
  batchSize: number;
  succeeded: number;
  failed: number;
  error: string | null;
}

export interface GalleryStats {
  totalOnDevice: number;
  totalIndexed: number;
  hasMore: boolean;
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

function inferMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic') return 'image/heic';
  return 'image/jpeg';
}

async function getIndexedAssetIds(): Promise<Set<string>> {
  try {
    const data = await AsyncStorage.getItem(ASYNC_STORAGE_INDEXED_KEY);
    if (data) {
      return new Set(JSON.parse(data) as string[]);
    }
  } catch (err) {
    console.error('[Indexer] Error reading indexed assets:', err);
  }
  return new Set();
}

async function saveIndexedAssetIds(ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(ASYNC_STORAGE_INDEXED_KEY, JSON.stringify(Array.from(ids)));
  } catch (err) {
    console.error('[Indexer] Error saving indexed assets:', err);
  }
}

async function generateImageEmbedding(base64Data: string, mimeType: string): Promise<number[] | null> {
  if (!GEMINI_API_KEY) throw new Error('Missing Gemini API Key in .env');

  const payload = {
    model: 'models/gemini-embedding-2',
    content: {
      parts: [{ inlineData: { mimeType, data: base64Data } }],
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
    console.error('[Indexer] Gemini Embedding API Error:', data.error?.message || response.statusText);
    return null;
  }

  if (data.embedding && Array.isArray(data.embedding.values)) {
    return data.embedding.values;
  }

  return null;
}

// ─── Gallery Stats ────────────────────────────────────────────────────────────

/**
 * Returns the total number of photos on the device and the total indexed in Supabase.
 */
export async function getGalleryStats(): Promise<GalleryStats> {
  try {
    // Get total photos on device
    const media = await MediaLibrary.getAssetsAsync({
      first: 1,
      mediaType: ['photo'],
    });
    const totalOnDevice = media.totalCount;

    // Get total indexed in Supabase
    const { data: { user } } = await supabase.auth.getUser();
    const userId = user?.id || '00000000-0000-0000-0000-000000000000';

    const { count, error } = await supabase
      .from('photo_embeddings')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    const totalIndexed = error ? 0 : (count ?? 0);

    return {
      totalOnDevice,
      totalIndexed,
      hasMore: totalIndexed < totalOnDevice,
    };
  } catch (err) {
    console.error('[Indexer] getGalleryStats error:', err);
    return { totalOnDevice: 0, totalIndexed: 0, hasMore: false };
  }
}

// ─── User-Controlled Batch Sync ───────────────────────────────────────────────

/**
 * Processes exactly `batchSize` photos starting from the saved cursor position.
 * The user triggers this manually via the UI button.
 */
export async function syncNextBatch(
  batchSize: number = 50,
  onProgress?: (status: BatchProgress) => void
): Promise<BatchProgress> {
  const progress: BatchProgress = {
    isSyncing: true,
    processed: 0,
    batchSize,
    succeeded: 0,
    failed: 0,
    error: null,
  };

  const updateProgress = (updates: Partial<BatchProgress>) => {
    Object.assign(progress, updates);
    onProgress?.({ ...progress });
  };

  _aborted = false;

  try {
    // 1. Get current user
    const { data: { user } } = await supabase.auth.getUser();
    const userId = user?.id || '00000000-0000-0000-0000-000000000000';

    // 2. Read saved cursor from AsyncStorage
    const savedCursor = await AsyncStorage.getItem(ASYNC_STORAGE_CURSOR_KEY);

    // 3. Fetch the next batch using cursor-based pagination
    const fetchOptions: MediaLibrary.AssetsOptions = {
      first: batchSize,
      mediaType: ['photo'],
      sortBy: [MediaLibrary.SortBy.creationTime],
    };

    // Only pass 'after' if we have a cursor from a previous batch
    if (savedCursor) {
      fetchOptions.after = savedCursor;
    }

    const media = await MediaLibrary.getAssetsAsync(fetchOptions);
    const batchAssets = media.assets;

    if (batchAssets.length === 0) {
      updateProgress({ isSyncing: false, error: 'No more photos to index.' });
      return progress;
    }

    // Update actual batch size to the real number of photos fetched
    updateProgress({ batchSize: batchAssets.length });

    // 4. Load existing indexed set
    const indexedSet = await getIndexedAssetIds();

    // 5. Process the batch
    for (const asset of batchAssets) {
      if (_aborted) {
        console.log('[Indexer] Batch sync aborted by user.');
        updateProgress({ isSyncing: false, error: 'Sync was cancelled.' });
        return progress;
      }

      try {
        // Skip if already indexed
        if (indexedSet.has(asset.id)) {
          updateProgress({ processed: progress.processed + 1, succeeded: progress.succeeded + 1 });
          continue;
        }

        let fileUri = asset.uri;

        // Strict Path Resolution for iOS ph:// assets
        if (fileUri.startsWith('ph://')) {
          const info = await MediaLibrary.getAssetInfoAsync(asset.id);
          if (!info.localUri) {
            throw new Error('Could not resolve local path (might be iCloud only).');
          }
          fileUri = info.localUri;
        }

        // Downscale to 256px thumbnail
        const manipResult = await ImageManipulator.manipulateAsync(
          fileUri,
          [{ resize: { width: 256 } }],
          { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG, base64: true }
        );

        if (!manipResult.base64) {
          throw new Error('ImageManipulator failed to generate base64');
        }

        const mimeType = inferMimeType(asset.filename);
        const embedding = await generateImageEmbedding(manipResult.base64, mimeType);

        if (embedding) {
          const { error: dbError } = await supabase.from('photo_embeddings').upsert({
            user_id: userId,
            local_asset_id: asset.id,
            embedding: embedding,
          });

          if (dbError) {
            throw new Error(`Supabase Insert Error: ${dbError.message}`);
          }

          indexedSet.add(asset.id);
          await saveIndexedAssetIds(indexedSet);
          updateProgress({ processed: progress.processed + 1, succeeded: progress.succeeded + 1 });
        } else {
          throw new Error('Gemini returned null embedding');
        }
      } catch (assetErr) {
        console.warn(`[Indexer] Failed to process asset ${asset.id}`, assetErr);
        updateProgress({ processed: progress.processed + 1, failed: progress.failed + 1 });
      }

      // Rate limiter: 2-second delay per photo to prevent Gemini 429 errors
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // 6. Save the new cursor so the next batch picks up where we left off
    if (media.endCursor) {
      await AsyncStorage.setItem(ASYNC_STORAGE_CURSOR_KEY, media.endCursor);
      console.log(`[Indexer] Cursor saved: ${media.endCursor}`);
    }

    updateProgress({ isSyncing: false });
    return progress;
  } catch (error: any) {
    console.error('[Indexer] syncNextBatch error:', error);
    updateProgress({ isSyncing: false, error: error.message || 'Unknown error occurred.' });
    return progress;
  }
}

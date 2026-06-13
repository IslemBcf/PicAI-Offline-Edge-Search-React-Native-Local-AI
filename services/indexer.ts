import * as MediaLibrary from 'expo-media-library';
import * as ImageManipulator from 'expo-image-manipulator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import { ImageEmbeddingsModule, CLIP_VIT_BASE_PATCH32_IMAGE } from 'react-native-executorch';
import { VectorIndex } from 'expo-vector-search';

const ASYNC_STORAGE_INDEXED_KEY = '@picai_indexed_assets';
const ASYNC_STORAGE_CURSOR_KEY = '@picai_last_media_cursor';
const getIndexPath = () => {
  const docDir = FileSystem.Paths?.document?.uri || (FileSystem as any).documentDirectory;
  const path = docDir + (docDir.endsWith('/') ? '' : '/') + 'local_vector_index.bin';
  return path.replace(/^file:\/\//, '');
};

// Initialize the local image embeddings engine variable at the top of the file
let imageEmbeddingsModel: any = null;

// Replace Supabase with Local HNSW Indexing
export const localIndex = new VectorIndex(512, { quantization: 'i8', metric: 'cos' });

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

/**
 * Hashes a string (like a UUID) into a signed 32-bit integer.
 */
export function hashStringToInt(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash;
}

/**
 * Saves the mapping from the integer key back to the original local_asset_id
 */
export async function saveKeyMapping(numericKey: number, assetId: any): Promise<void> {
  try {
    const ASYNC_STORAGE_MAP_KEY = '@picai_vector_key_map';
    const data = await AsyncStorage.getItem(ASYNC_STORAGE_MAP_KEY);
    const map = data ? JSON.parse(data) : {};
    map[numericKey] = assetId;
    await AsyncStorage.setItem(ASYNC_STORAGE_MAP_KEY, JSON.stringify(map));
  } catch (err) {
    console.error('[Indexer] Error saving key mapping:', err);
  }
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

    // We are running fully offline, so totalIndexed is just the count of our localIndex.
    // If the index is empty, try to load it from disk first.
    if (localIndex.count === 0) {
      try {
        const path = getIndexPath();
        let fileExists = false;
        if ((FileSystem as any).File) {
          fileExists = new (FileSystem as any).File(path).exists;
        } else {
          // @ts-ignore
          const fileInfo = await FileSystem.getInfoAsync(path);
          fileExists = fileInfo.exists;
        }
        if (fileExists) {
          localIndex.load(path);
        }
      } catch (err) {
        console.log('[Indexer] No existing local index found on disk.');
      }
    }

    const totalIndexed = localIndex.count;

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

// ─── Automated Local Indexing Lifecycle ───────────────────────────────────────

/**
 * Automatically initializes models, checks for existing index, and processes all gallery assets.
 */
export async function autoIndexGallery(
  onStatus: (status: string) => void
): Promise<void> {
  _aborted = false;

  try {
    // 1. Check if index already exists
    if (localIndex.count === 0) {
      try {
        const path = getIndexPath();
        let fileExists = false;
        if ((FileSystem as any).File) {
          fileExists = new (FileSystem as any).File(path).exists;
        } else {
          // @ts-ignore
          const fileInfo = await FileSystem.getInfoAsync(path);
          fileExists = fileInfo.exists;
        }
        if (fileExists) {
          localIndex.load(path);
        }
      } catch (err) {
        // ignore
      }
    }

    if (localIndex.count > 0) {
      onStatus('Local AI indexing complete!');
      return; // Already indexed
    }

    // 2. Ensure local models are initialized
    if (!imageEmbeddingsModel) {
      onStatus('Downloading local AI models (this happens once)...');
      console.log("[Local Indexer] Starting download of text/image models...");
      try {
        imageEmbeddingsModel = await ImageEmbeddingsModule.fromModelName(CLIP_VIT_BASE_PATCH32_IMAGE);
      } catch (err) {
        console.error("[Local Indexer] Error loading Image model:", err);
        onStatus('Error: Failed to load AI models.');
        return;
      }
    }

    // 3. Fetch up to 100 assets for initial setup limit
    onStatus('Fetching gallery photos...');
    const media = await MediaLibrary.getAssetsAsync({
      first: 100,
      mediaType: ['photo'],
      sortBy: [MediaLibrary.SortBy.creationTime],
    });
    const allAssets = media.assets;

    if (allAssets.length === 0) {
      onStatus('Local AI indexing complete!');
      return;
    }

    // 4. Process the batch
    const totalAssets = allAssets.length;
    for (let i = 0; i < totalAssets; i++) {
      if (_aborted) {
        console.log('[Local Indexer] Sync aborted by user.');
        onStatus('Indexing aborted.');
        return;
      }

      const asset = allAssets[i];
      onStatus(`Analyzing photo ${i + 1} of ${totalAssets}...`);
      console.log(`[Local Indexer] Processing photo ${i + 1} of ${totalAssets}...`);

      try {
        let fileUri = asset.uri;
        let tempFileUri: string | null = null;

        if (fileUri.startsWith('ph://')) {
          const info = await MediaLibrary.getAssetInfoAsync(asset.id);
          if (!info.localUri) {
            throw new Error('Could not resolve local path');
          }
          fileUri = info.localUri;
        } else if (fileUri.startsWith('content://')) {
           const cacheDir = FileSystem.Paths?.cache?.uri || (FileSystem as any).cacheDirectory;
           const ext = asset.filename.split('.').pop() || 'jpg';
           tempFileUri = cacheDir + (cacheDir.endsWith('/') ? '' : '/') + `temp_${asset.id}.${ext}`;
           
           if ((FileSystem as any).File) {
               await new (FileSystem as any).File(fileUri).copy(new (FileSystem as any).File(tempFileUri));
           } else {
               // @ts-ignore
               await FileSystem.copyAsync({ from: fileUri, to: tempFileUri });
           }
           fileUri = tempFileUri;
        }

        // 3. Generate image embedding using the local device CPU/GPU
        const imageVector = await imageEmbeddingsModel.forward(fileUri);
        
        // 4. Perform Optical Character Recognition (OCR) to extract text
        let extractedText = '';
        try {
          // ML Kit expects local file URIs (like file:// or content://)
          const ocrResult = await TextRecognition.recognize(fileUri);
          extractedText = ocrResult?.text || '';
        } catch (ocrErr) {
          console.warn(`[Local Indexer] OCR Failed for ${asset.id}:`, ocrErr);
        }
        
        // Clean up temporary file
        if (tempFileUri) {
           try {
             if ((FileSystem as any).File) {
                 const f = new (FileSystem as any).File(tempFileUri);
                 if (f.exists) f.delete();
             } else {
                 // @ts-ignore
                 await FileSystem.deleteAsync(tempFileUri, { idempotent: true });
             }
           } catch (e) {}
        }

        if (imageVector) {
          const numericKey = hashStringToInt(asset.id);
          localIndex.add(numericKey, imageVector);
          await saveKeyMapping(numericKey, { ...asset, extractedText });
        } else {
          console.warn(`[Local Indexer] Null embedding for ${asset.id}`);
        }
      } catch (assetErr) {
        console.warn(`[Local Indexer] Failed to process asset ${asset.id}`, assetErr);
      }
    }

    // 5. Explicitly write index to disk after loop
    const finalPath = getIndexPath();
    console.log("[Local Indexer] Attempting to save to:", finalPath);
    localIndex.save(finalPath);
    console.log("[Local Indexer] Success! Local vector database written to disk.");
    onStatus('Local AI indexing complete!');

  } catch (error: any) {
    console.error('[Local Indexer] autoIndexGallery error:', error);
    onStatus('Error during indexing.');
  }
}

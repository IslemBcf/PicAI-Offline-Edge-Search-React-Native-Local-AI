import * as MediaLibrary from 'expo-media-library';
import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface GalleryAsset {
  id: string;
  uri: string;
  filename: string;
  width: number;
  height: number;
  creationTime: number;
  mediaType: string;
}

export interface GalleryFetchResult {
  assets: GalleryAsset[];
  hasPermission: boolean;
  totalCount: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PHOTO_BATCH_SIZE = 40;
const MAX_IMAGE_DIMENSION = 512; // Optimization: Max width/height to keep payload small

// ─── Permission Helpers ───────────────────────────────────────────────────────

export async function requestGalleryPermission(): Promise<boolean> {
  const { status } = await MediaLibrary.requestPermissionsAsync();
  return status === 'granted';
}

export async function checkGalleryPermission(): Promise<boolean> {
  const { status } = await MediaLibrary.getPermissionsAsync();
  return status === 'granted';
}

// ─── Asset Fetching ───────────────────────────────────────────────────────────

export async function fetchRecentPhotos(): Promise<GalleryFetchResult> {
  const hasPermission = await requestGalleryPermission();

  if (!hasPermission) {
    return { assets: [], hasPermission: false, totalCount: 0 };
  }

  const result = await MediaLibrary.getAssetsAsync({
    first: PHOTO_BATCH_SIZE,
    mediaType: MediaLibrary.MediaType.photo,
    sortBy: [MediaLibrary.SortBy.creationTime],
  });

  const assets: GalleryAsset[] = result.assets.map((a) => ({
    id: a.id,
    uri: a.uri,
    filename: a.filename,
    width: a.width,
    height: a.height,
    creationTime: a.creationTime,
    mediaType: a.mediaType,
  }));

  return {
    assets,
    hasPermission: true,
    totalCount: result.totalCount,
  };
}

// ─── Base64 Conversion & Optimization ─────────────────────────────────────────

/**
 * Safely fetches a readable local URI, optionally scaling the image down,
 * and converts it to a Base64 string for API transit.
 */
export async function optimizeAndConvertAssetToBase64(asset: GalleryAsset): Promise<string> {
  let readableUri = asset.uri;

  // 1. Resolve iOS ph:// URIs
  if (asset.uri.startsWith('ph://')) {
    const info = await MediaLibrary.getAssetInfoAsync(asset.id);
    if (info.localUri) {
      readableUri = info.localUri;
    } else {
      throw new Error(`Could not resolve local URI for iOS asset: ${asset.id}`);
    }
  }

  // 2. Scale the image to keep API payload small
  const manipResult = await ImageManipulator.manipulateAsync(
    readableUri,
    [{ resize: { width: MAX_IMAGE_DIMENSION } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
  );

  if (manipResult.base64) {
    return manipResult.base64;
  }

  // Fallback if base64 wasn't returned
  const fallbackFile = new File(manipResult.uri);
  return await fallbackFile.base64();
}

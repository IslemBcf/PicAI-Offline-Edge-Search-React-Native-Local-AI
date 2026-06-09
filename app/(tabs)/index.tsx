import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Alert,
  Keyboard,
  Dimensions,
  Animated,
  Modal,
  PanResponder,
  FlatList,
} from 'react-native';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../services/supabase';
import { deductSearchCredit, addSearchHistory } from '../../services/database';
import { fetchRecentPhotos, GalleryAsset } from '../../services/gallery';
import { performSemanticSearch } from '../../services/semanticSearch';
import { syncNextBatch, getGalleryStats, BatchProgress, GalleryStats } from '../../services/indexer';
import { useAuth } from '../../context/AuthContext';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const C = {
  canvas: '#0B0C10',
  surface: 'rgba(22, 23, 31, 0.75)',
  surfaceSolid: '#16171F',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  inputBg: 'rgba(255, 255, 255, 0.05)',
  inputBorder: 'rgba(255, 255, 255, 0.08)',
  indigo: '#4F46E5',
  electric: '#0EA5E9',
  white: '#FFFFFF',
  whiteDim: 'rgba(255, 255, 255, 0.92)',
  textSec: 'rgba(255, 255, 255, 0.55)',
  textTert: 'rgba(255, 255, 255, 0.35)',
  textMuted: 'rgba(255, 255, 255, 0.20)',
  success: '#10B981',
  error: '#EF4444',
  skeletonBg: 'rgba(255, 255, 255, 0.05)',
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const COL_GAP = 12;
const PADDING = 16;
const COL_WIDTH = (SCREEN_WIDTH - PADDING * 2 - COL_GAP) / 2;

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface SearchState {
  status: 'idle' | 'loading' | 'success' | 'empty' | 'error';
  results: GalleryAsset[];
  query: string;
  totalAnalyzed: number;
  error?: string;
}

// ─── Suggestion Chips ─────────────────────────────────────────────────────────

const SUGGESTIONS = [
  { icon: 'camera-outline' as const, label: 'Selfies' },
  { icon: 'paw-outline' as const, label: 'Pets' },
  { icon: 'document-text-outline' as const, label: 'Documents' },
  { icon: 'sunny-outline' as const, label: 'Beach photos' },
];

// ─── Pinterest Masonry Components ─────────────────────────────────────────────

const SkeletonCard = ({ height }: { height: number }) => {
  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.7, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ]),
    ).start();
  }, [pulseAnim]);

  return (
    <Animated.View
      style={[
        styles.masonryCard,
        { height, backgroundColor: C.skeletonBg, opacity: pulseAnim },
      ]}
    />
  );
};

const MasonryCard = ({
  asset,
  height,
  onPress,
}: {
  asset: GalleryAsset;
  height: number;
  onPress: () => void;
}) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <Pressable onPress={onPress}>
      <Animated.View style={[styles.masonryCard, { height, opacity: fadeAnim }]}>
        <Image
          source={{ uri: asset.uri }}
          style={styles.masonryImage}
          contentFit="cover"
          transition={250}
        />
        <View style={styles.cardOverlay}>
          <Text style={styles.cardFilename} numberOfLines={1}>
            {asset.filename}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
};

// ─── Full-Screen Image Viewer Modal ───────────────────────────────────────────

const ImageViewerModal = ({
  visible,
  asset,
  onClose,
}: {
  visible: boolean;
  asset: GalleryAsset | null;
  onClose: () => void;
}) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const [saving, setSaving] = useState(false);

  // Reset animations when modal opens
  useEffect(() => {
    if (visible) {
      translateY.setValue(0);
      opacity.setValue(1);
    }
  }, [visible, translateY, opacity]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only capture vertical swipes
        return Math.abs(gestureState.dy) > 10 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      },
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          translateY.setValue(gestureState.dy);
          // Fade the background as user drags down
          const newOpacity = Math.max(0, 1 - gestureState.dy / (SCREEN_HEIGHT * 0.4));
          opacity.setValue(newOpacity);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 120 || gestureState.vy > 0.5) {
          // Dismiss the modal
          Animated.parallel([
            Animated.timing(translateY, {
              toValue: SCREEN_HEIGHT,
              duration: 250,
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 0,
              duration: 250,
              useNativeDriver: true,
            }),
          ]).start(() => {
            onClose();
          });
        } else {
          // Snap back
          Animated.parallel([
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
              tension: 80,
              friction: 10,
            }),
            Animated.timing(opacity, {
              toValue: 1,
              duration: 200,
              useNativeDriver: true,
            }),
          ]).start();
        }
      },
    })
  ).current;

  const handleSaveToRecents = async () => {
    if (!asset) return;
    setSaving(true);
    try {
      // Resolve the actual local URI for ph:// assets
      let localUri = asset.uri;
      if (localUri.startsWith('ph://')) {
        const info = await MediaLibrary.getAssetInfoAsync(asset.id);
        if (info.localUri) {
          localUri = info.localUri;
        }
      }
      await MediaLibrary.createAssetAsync(localUri);
      Alert.alert('✅ Saved!', 'Photo duplicated to the top of your Camera Roll.');
    } catch (err) {
      console.error('[Viewer] Save failed:', err);
      Alert.alert('Save Failed', 'Could not save this photo to your recents.');
    } finally {
      setSaving(false);
    }
  };

  if (!asset) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <Animated.View style={[styles.viewerBackdrop, { opacity }]}>
        <Animated.View
          style={[styles.viewerImageWrap, { transform: [{ translateY }] }]}
          {...panResponder.panHandlers}
        >
          <Image
            source={{ uri: asset.uri }}
            style={styles.viewerImage}
            contentFit="contain"
            transition={200}
          />
        </Animated.View>

        {/* Top Close Button */}
        <SafeAreaView style={styles.viewerTopBar} edges={['top']}>
          <TouchableOpacity onPress={onClose} style={styles.viewerCloseBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={26} color={C.white} />
          </TouchableOpacity>
          <Text style={styles.viewerFilename} numberOfLines={1}>{asset.filename}</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>

        {/* Bottom Action Bar */}
        <View style={styles.viewerBottomBar}>
          <TouchableOpacity
            style={styles.viewerSaveBtn}
            onPress={handleSaveToRecents}
            activeOpacity={0.7}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={C.white} />
            ) : (
              <Ionicons name="download-outline" size={22} color={C.white} />
            )}
            <Text style={styles.viewerSaveText}>
              {saving ? 'Saving...' : 'Save to Recents'}
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </Modal>
  );
};

// ─── Search Screen ────────────────────────────────────────────────────────────

export default function SearchScreen() {
  const router = useRouter();
  const { isAuthenticated, isGuest } = useAuth();

  const [query, setQuery] = useState('');
  const [isLoadingGallery, setIsLoadingGallery] = useState(true);
  const [galleryAssets, setGalleryAssets] = useState<GalleryAsset[]>([]);
  const [masonryHeights, setMasonryHeights] = useState<Record<string, number>>({});

  // Sync Hub state
  const [galleryStats, setGalleryStats] = useState<GalleryStats>({
    totalOnDevice: 0,
    totalIndexed: 0,
    hasMore: false,
  });
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Full-screen viewer state
  const [viewerVisible, setViewerVisible] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<GalleryAsset | null>(null);

  const [searchState, setSearchState] = useState<SearchState>({
    status: 'idle',
    results: [],
    query: '',
    totalAnalyzed: 0,
  });

  // ── 1. Auth Guard ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated && !isGuest) {
      router.replace('/');
    }
  }, [isAuthenticated, isGuest, router]);

  // ── 2. Initial Gallery Load + Stats ───────────────────────────────────
  useEffect(() => {
    let mounted = true;
    const loadGallery = async () => {
      try {
        setIsLoadingGallery(true);
        const { assets, hasPermission } = await fetchRecentPhotos();
        if (mounted && hasPermission) {
          setGalleryAssets(assets);

          const heights: Record<string, number> = {};
          assets.forEach((asset) => {
            if (asset.width && asset.height) {
              const ratio = asset.height / asset.width;
              heights[asset.id] = Math.max(150, Math.min(COL_WIDTH * ratio, 320));
            } else {
              heights[asset.id] = 180 + Math.floor(Math.random() * 120);
            }
          });
          setMasonryHeights(heights);
        }

        // Fetch gallery stats for the Sync Hub
        const stats = await getGalleryStats();
        if (mounted) setGalleryStats(stats);
      } catch (e) {
        console.error('Failed to load gallery', e);
      } finally {
        if (mounted) setIsLoadingGallery(false);
      }
    };
    loadGallery();
    return () => { mounted = false; };
  }, []);

  // ── 3. Sync Next Batch Handler ────────────────────────────────────────
  const handleSyncBatch = useCallback(async () => {
    if (batchProgress?.isSyncing) return;

    setBatchProgress({
      isSyncing: true,
      processed: 0,
      batchSize: 50,
      succeeded: 0,
      failed: 0,
      error: null,
    });
    setSyncToast(null);

    const finalProgress = await syncNextBatch(50, (status) => {
      setBatchProgress({ ...status });
    });

    // Refresh stats after batch completes
    const updatedStats = await getGalleryStats();
    setGalleryStats(updatedStats);

    if (finalProgress.error) {
      setSyncToast(`⚠️ ${finalProgress.error}`);
    } else {
      setSyncToast(`✅ ${finalProgress.succeeded} memories unlocked!`);
    }

    // Clear toast after 4 seconds
    setTimeout(() => setSyncToast(null), 4000);
  }, [batchProgress]);

  // ── 4. Search Logic ───────────────────────────────────────────────────
  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchState({ status: 'idle', results: [], query: '', totalAnalyzed: 0 });
      return;
    }

    Keyboard.dismiss();
    setSearchState({ status: 'loading', results: [], query: trimmed, totalAnalyzed: 0 });

    try {
      const result = await performSemanticSearch(trimmed, galleryAssets);

      if (result.error) {
        setSearchState({ status: 'error', results: [], query: trimmed, totalAnalyzed: result.totalAnalyzed, error: result.error });
        return;
      }

      // Record history if authenticated
      if (isAuthenticated) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            await deductSearchCredit();
            await addSearchHistory(trimmed);
          }
        } catch {
          // ignore
        }
      }

      // Pre-calculate heights for any new result assets
      const newHeights = { ...masonryHeights };
      result.matchedAssets.forEach((asset) => {
        if (!newHeights[asset.id]) {
          if (asset.width && asset.height) {
            const ratio = asset.height / asset.width;
            newHeights[asset.id] = Math.max(150, Math.min(COL_WIDTH * ratio, 320));
          } else {
            newHeights[asset.id] = 180 + Math.floor(Math.random() * 120);
          }
        }
      });
      setMasonryHeights(newHeights);

      if (result.matchedAssets.length > 0) {
        setSearchState({
          status: 'success',
          results: result.matchedAssets,
          query: trimmed,
          totalAnalyzed: result.totalAnalyzed,
        });
      } else {
        setSearchState({
          status: 'empty',
          results: [],
          query: trimmed,
          totalAnalyzed: result.totalAnalyzed,
        });
      }
    } catch (error) {
      console.error('[SearchScreen]', error);
      setSearchState({ status: 'error', results: [], query: trimmed, totalAnalyzed: 0, error: 'Unexpected error' });
    }
  };

  const handleClear = () => {
    setQuery('');
    setSearchState({ status: 'idle', results: [], query: '', totalAnalyzed: 0 });
  };

  // ── 5. Image Viewer ───────────────────────────────────────────────────
  const openViewer = (asset: GalleryAsset) => {
    setSelectedAsset(asset);
    setViewerVisible(true);
  };

  const closeViewer = () => {
    setViewerVisible(false);
    setSelectedAsset(null);
  };

  // ── 6. Layout Builders ────────────────────────────────────────────────
  const buildMasonryColumns = (assets: GalleryAsset[]): [GalleryAsset[], GalleryAsset[]] => {
    const leftCol: GalleryAsset[] = [];
    const rightCol: GalleryAsset[] = [];
    let leftH = 0;
    let rightH = 0;

    assets.forEach((asset) => {
      const h = masonryHeights[asset.id] ?? 200;
      if (leftH <= rightH) {
        leftCol.push(asset);
        leftH += h + COL_GAP;
      } else {
        rightCol.push(asset);
        rightH += h + COL_GAP;
      }
    });

    return [leftCol, rightCol];
  };

  const currentDisplayAssets = searchState.status === 'success' ? searchState.results : (searchState.status === 'idle' ? galleryAssets : []);
  const [leftCol, rightCol] = buildMasonryColumns(currentDisplayAssets);

  // Progress bar calculations
  const progressPercent = galleryStats.totalOnDevice > 0
    ? Math.min(100, Math.round((galleryStats.totalIndexed / galleryStats.totalOnDevice) * 100))
    : 0;

  const isBatchRunning = batchProgress?.isSyncing ?? false;

  // ── 7. Render Components ──────────────────────────────────────────────

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      {/* ═══ Sync Hub Card ═══ */}
      <View style={styles.syncHubCard}>
        <View style={styles.syncHubHeader}>
          <MaterialCommunityIcons name="brain" size={20} color={C.electric} />
          <Text style={styles.syncHubTitle}>
            AI Gallery: {galleryStats.totalIndexed} / {galleryStats.totalOnDevice} Photos
          </Text>
        </View>

        {/* Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
        </View>
        <Text style={styles.progressLabel}>{progressPercent}% indexed</Text>

        {/* Sync Toast */}
        {syncToast && (
          <View style={styles.syncToast}>
            <Text style={styles.syncToastText}>{syncToast}</Text>
          </View>
        )}

        {/* Sync Action Button */}
        <TouchableOpacity
          style={[
            styles.syncButton,
            isBatchRunning && styles.syncButtonDisabled,
          ]}
          onPress={handleSyncBatch}
          activeOpacity={0.7}
          disabled={isBatchRunning}
        >
          {isBatchRunning ? (
            <>
              <ActivityIndicator size="small" color={C.white} />
              <Text style={styles.syncButtonText}>
                Analyzing... {batchProgress?.processed ?? 0}/{batchProgress?.batchSize ?? 50}
              </Text>
            </>
          ) : (
            <>
              <Ionicons name="sparkles" size={18} color={C.white} />
              <Text style={styles.syncButtonText}>
                {galleryStats.hasMore ? 'Unlock Next 50 Memories' : 'All Photos Indexed ✓'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ═══ Search Bar ═══ */}
      <View style={styles.searchBarContainer}>
        <Ionicons name="search" size={18} color={C.textTert} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search your photos..."
          placeholderTextColor={C.textMuted}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
          editable={searchState.status !== 'loading'}
        />
        {query.length > 0 && searchState.status !== 'loading' && (
          <TouchableOpacity onPress={handleClear} style={styles.clearInput}>
            <Ionicons name="close-circle" size={18} color={C.textTert} />
          </TouchableOpacity>
        )}
        {searchState.status === 'loading' && (
          <ActivityIndicator size="small" color={C.electric} style={styles.searchSpinner} />
        )}
      </View>

      {/* Idle Suggestions */}
      {searchState.status === 'idle' && (
        <View style={styles.suggestionsRow}>
          {SUGGESTIONS.map((s, i) => (
            <TouchableOpacity
              key={i}
              style={styles.chip}
              onPress={() => {
                setQuery(s.label);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name={s.icon} size={14} color={C.electric} />
              <Text style={styles.chipText}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Results Badge */}
      {searchState.status === 'success' && (
        <View style={styles.resultsBadge}>
          <View style={styles.resultsBadgeLeft}>
            <Ionicons name="checkmark-circle" size={16} color={C.success} />
            <Text style={styles.resultsBadgeText}>
              {searchState.results.length} {searchState.results.length === 1 ? 'match' : 'matches'}
            </Text>
            <Text style={styles.resultsBadgeSub}>
              · {searchState.totalAnalyzed} analyzed
            </Text>
          </View>
        </View>
      )}

      {/* Empty State */}
      {searchState.status === 'empty' && (
        <View style={styles.messageContainer}>
          <MaterialCommunityIcons name="image-off-outline" size={36} color={C.textTert} />
          <Text style={styles.messageTitle}>No matches found</Text>
          <Text style={styles.messageSubtext}>We couldn't find any memories matching "{searchState.query}".</Text>
        </View>
      )}

      {/* Error State */}
      {searchState.status === 'error' && (
        <View style={styles.messageContainer}>
          <Ionicons name="alert-circle-outline" size={36} color={C.error} />
          <Text style={styles.messageTitle}>Something went wrong</Text>
          <Text style={styles.messageSubtext}>{searchState.error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={handleSearch} activeOpacity={0.7}>
            <Text style={styles.retryText}>Retry Search</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Loading Skeletons */}
      {(isLoadingGallery || searchState.status === 'loading') && (
        <View style={styles.masonryContainer}>
          <View style={styles.masonryColumn}>
            <SkeletonCard height={240} />
            <SkeletonCard height={180} />
            <SkeletonCard height={280} />
          </View>
          <View style={styles.masonryColumn}>
            <SkeletonCard height={180} />
            <SkeletonCard height={260} />
            <SkeletonCard height={200} />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {renderHeader()}
        <FlatList
          data={[(searchState.status === 'success' || searchState.status === 'idle') && !isLoadingGallery ? 1 : 0]}
          keyExtractor={(item, index) => index.toString()}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            if (item === 0 || (leftCol.length === 0 && rightCol.length === 0)) return null;
            return (
              <View style={styles.masonryContainer}>
                <View style={styles.masonryColumn}>
                  {leftCol.map((asset) => (
                    <MasonryCard
                      key={asset.id}
                      asset={asset}
                      height={masonryHeights[asset.id] ?? 200}
                      onPress={() => openViewer(asset)}
                    />
                  ))}
                </View>
                <View style={styles.masonryColumn}>
                  {rightCol.map((asset) => (
                    <MasonryCard
                      key={asset.id}
                      asset={asset}
                      height={masonryHeights[asset.id] ?? 200}
                      onPress={() => openViewer(asset)}
                    />
                  ))}
                </View>
              </View>
            );
          }}
        />
      </SafeAreaView>

      {/* Full-Screen Image Viewer */}
      <ImageViewerModal
        visible={viewerVisible}
        asset={selectedAsset}
        onClose={closeViewer}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.canvas,
  },
  safeArea: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: PADDING,
    paddingTop: 8,
    paddingBottom: 100,
  },
  headerBlock: {
    paddingHorizontal: PADDING,
    paddingTop: 8,
    marginBottom: 16,
  },

  // ── Sync Hub Card ──────────────────────────────
  syncHubCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.surfaceBorder,
    padding: 18,
    marginBottom: 16,
  },
  syncHubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  syncHubTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: C.whiteDim,
    flex: 1,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: C.electric,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: C.textTert,
    marginBottom: 14,
  },
  syncToast: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  syncToastText: {
    fontSize: 13,
    fontWeight: '500',
    color: C.success,
    textAlign: 'center',
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.indigo,
    paddingVertical: 14,
    borderRadius: 14,
  },
  syncButtonDisabled: {
    backgroundColor: 'rgba(79, 70, 229, 0.4)',
  },
  syncButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: C.white,
  },

  // ── Search Bar ──────────────────────────────
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.inputBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.inputBorder,
    height: 50,
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: C.white,
  },
  clearInput: {
    padding: 4,
  },
  searchSpinner: {
    marginLeft: 4,
  },

  // ── Suggestions ─────────────────────────────
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14, 165, 233, 0.08)',
    borderRadius: 100,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.15)',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: C.textSec,
  },

  // ── Results Badge ───────────────────────────
  resultsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 4,
  },
  resultsBadgeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultsBadgeText: {
    fontSize: 15,
    fontWeight: '600',
    color: C.whiteDim,
  },
  resultsBadgeSub: {
    fontSize: 13,
    fontWeight: '400',
    color: C.textTert,
  },

  // ── Messages (Empty/Error) ──────────────────
  messageContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: C.surfaceSolid,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.surfaceBorder,
    paddingHorizontal: 20,
    marginTop: 20,
  },
  messageTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: C.whiteDim,
    marginTop: 16,
    marginBottom: 8,
  },
  messageSubtext: {
    fontSize: 14,
    fontWeight: '400',
    color: C.textTert,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: 'rgba(79, 70, 229, 0.15)',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.3)',
    marginTop: 12,
  },
  retryText: {
    color: C.indigo,
    fontSize: 15,
    fontWeight: '600',
  },

  // ── Masonry Grid ────────────────────────────
  masonryContainer: {
    flexDirection: 'row',
    gap: COL_GAP,
  },
  masonryColumn: {
    flex: 1,
    gap: COL_GAP,
  },
  masonryCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: C.surfaceSolid,
  },
  masonryImage: {
    width: '100%',
    height: '100%',
  },
  cardOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
  },
  cardFilename: {
    fontSize: 11,
    fontWeight: '500',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  // ── Full-Screen Viewer ──────────────────────
  viewerBackdrop: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImageWrap: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.75,
  },
  viewerTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  viewerCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerFilename: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.7)',
    marginHorizontal: 12,
  },
  viewerBottomBar: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  viewerSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: C.indigo,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    width: '100%',
  },
  viewerSaveText: {
    fontSize: 16,
    fontWeight: '600',
    color: C.white,
  },
});

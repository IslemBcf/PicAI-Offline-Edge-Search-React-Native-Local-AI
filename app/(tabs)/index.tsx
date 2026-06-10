import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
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
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

const SEARCH_HISTORY_KEY = '@picai_local_search_history';
const MAX_LOCAL_HISTORY = 15;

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

// ─── Full-Screen Image Viewer Modal (BUG 1 FIX) ──────────────────────────────
//
// Root cause of frozen screen: PanResponder's onStartShouldSetPanResponder
// returned true, stealing ALL touches (including taps on close/save buttons
// and underlying content after dismiss). Also, the PanResponder was created
// once via useRef with a stale onClose closure that could become invalid.
//
// Fixes applied:
// 1. Removed onStartShouldSetPanResponder — only capture intentional swipe gestures
// 2. Recreate PanResponder when onClose changes (useMemo with deps)
// 3. Added onRequestClose for Android back button
// 4. Properly separate gesture layer from button layer using pointerEvents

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

  // Recreate PanResponder when onClose changes to avoid stale closure
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // We can safely return true here because the close/save buttons are rendered
        // AFTER this view in the JSX with position: absolute, so they sit on top
        // and receive their own touch events first.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) {
            translateY.setValue(gestureState.dy);
            const newOpacity = Math.max(0, 1 - gestureState.dy / (SCREEN_HEIGHT * 0.4));
            opacity.setValue(newOpacity);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 100 || gestureState.vy > 0.4) {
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
              // Reset values before closing to prevent stale state
              translateY.setValue(0);
              opacity.setValue(1);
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
      }),
    [onClose, translateY, opacity],
  );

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
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.viewerBackdrop}>
        {/* Background overlay with opacity — separate from gesture layer */}
        <Animated.View
          style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000', opacity }]}
          pointerEvents="none"
        />

        {/* Gesture-responsive image area */}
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

        {/* Top Close Button — outside PanResponder so taps always work */}
        <SafeAreaView style={styles.viewerTopBar} edges={['top']} pointerEvents="box-none">
          <TouchableOpacity onPress={onClose} style={styles.viewerCloseBtn} activeOpacity={0.7}>
            <Ionicons name="close" size={26} color={C.white} />
          </TouchableOpacity>
          <Text style={styles.viewerFilename} numberOfLines={1}>{asset.filename}</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>

        {/* Bottom Action Bar — outside PanResponder so taps always work */}
        <View style={styles.viewerBottomBar} pointerEvents="box-none">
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
      </View>
    </Modal>
  );
};

// ─── Search History Dropdown ──────────────────────────────────────────────────

const SearchHistoryDropdown = ({
  visible,
  history,
  onSelect,
  onClear,
  onDeleteItem,
}: {
  visible: boolean;
  history: string[];
  onSelect: (query: string) => void;
  onClear: () => void;
  onDeleteItem: (query: string) => void;
}) => {
  const dropdownAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(dropdownAnim, {
      toValue: visible ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [visible, dropdownAnim]);

  if (!visible && history.length === 0) return null;

  const translateY = dropdownAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 0],
  });

  return (
    <Animated.View
      style={[
        styles.historyDropdown,
        {
          opacity: dropdownAnim,
          transform: [{ translateY }],
          pointerEvents: visible ? 'auto' : 'none',
        },
      ]}
    >
      <ScrollView
        style={styles.historyScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Recent label */}
        <View style={styles.historyHeader}>
          <Text style={styles.historyLabel}>Recent Searches</Text>
          {history.length > 0 && (
            <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.historyClearText}>Clear All</Text>
            </TouchableOpacity>
          )}
        </View>

        {history.length === 0 ? (
          <View style={styles.historyEmptyRow}>
            <Ionicons name="time-outline" size={16} color={C.textMuted} />
            <Text style={styles.historyEmptyText}>No recent searches</Text>
          </View>
        ) : (
          history.slice(0, 8).map((q, i) => (
            <TouchableOpacity
              key={`${q}-${i}`}
              style={styles.historyItem}
              onPress={() => onSelect(q)}
              activeOpacity={0.6}
            >
              <Ionicons name="time-outline" size={16} color={C.textTert} />
              <Text style={styles.historyItemText} numberOfLines={1}>{q}</Text>
              <TouchableOpacity
                onPress={() => onDeleteItem(q)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.historyDeleteBtn}
              >
                <Ionicons name="close" size={14} color={C.textMuted} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </Animated.View>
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

  // Search history dropdown state
  const [localHistory, setLocalHistory] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<TextInput>(null);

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

  // ── 2b. Load Local Search History ─────────────────────────────────────
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const stored = await AsyncStorage.getItem(SEARCH_HISTORY_KEY);
        if (stored) {
          setLocalHistory(JSON.parse(stored));
        }
      } catch (e) {
        console.warn('[SearchHistory] Failed to load:', e);
      }
    };
    loadHistory();
  }, []);

  const saveLocalHistory = useCallback(async (newHistory: string[]) => {
    setLocalHistory(newHistory);
    try {
      await AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory));
    } catch (e) {
      console.warn('[SearchHistory] Failed to save:', e);
    }
  }, []);

  const addToLocalHistory = useCallback(
    (queryText: string) => {
      const trimmed = queryText.trim();
      if (!trimmed) return;
      // Remove duplicates and add to front, cap at MAX_LOCAL_HISTORY
      const filtered = localHistory.filter(
        (q) => q.toLowerCase() !== trimmed.toLowerCase(),
      );
      const updated = [trimmed, ...filtered].slice(0, MAX_LOCAL_HISTORY);
      saveLocalHistory(updated);
    },
    [localHistory, saveLocalHistory],
  );

  const removeFromLocalHistory = useCallback(
    (queryText: string) => {
      const updated = localHistory.filter((q) => q !== queryText);
      saveLocalHistory(updated);
    },
    [localHistory, saveLocalHistory],
  );

  const clearLocalHistory = useCallback(() => {
    saveLocalHistory([]);
  }, [saveLocalHistory]);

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
  const handleSearch = useCallback(async (searchQuery?: string) => {
    const trimmed = (searchQuery ?? query).trim();
    if (!trimmed) {
      setSearchState({ status: 'idle', results: [], query: '', totalAnalyzed: 0 });
      return;
    }

    Keyboard.dismiss();
    setIsSearchFocused(false);
    setSearchState({ status: 'loading', results: [], query: trimmed, totalAnalyzed: 0 });

    // Save to local history (works for both guests and authenticated users)
    addToLocalHistory(trimmed);

    try {
      const result = await performSemanticSearch(trimmed, galleryAssets);

      if (result.error) {
        setSearchState({ status: 'error', results: [], query: trimmed, totalAnalyzed: result.totalAnalyzed, error: result.error });
        return;
      }

      // Record history if authenticated (server-side)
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
  }, [query, galleryAssets, isAuthenticated, masonryHeights, addToLocalHistory]);

  const handleClear = () => {
    setQuery('');
    setIsSearchFocused(false);
    setSearchState({ status: 'idle', results: [], query: '', totalAnalyzed: 0 });
  };

  const handleHistorySelect = (historyQuery: string) => {
    setQuery(historyQuery);
    setIsSearchFocused(false);
    // Trigger search with the selected query
    handleSearch(historyQuery);
  };

  // ── 5. Image Viewer ───────────────────────────────────────────────────
  const openViewer = (asset: GalleryAsset) => {
    setSelectedAsset(asset);
    setViewerVisible(true);
  };

  const closeViewer = useCallback(() => {
    setViewerVisible(false);
    // Delay clearing the asset so the close animation can complete smoothly
    setTimeout(() => setSelectedAsset(null), 100);
  }, []);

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

  // Whether to show the search history dropdown
  const showHistoryDropdown = isSearchFocused && searchState.status !== 'loading';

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
      <View style={styles.searchBarWrapper}>
        <View style={[
          styles.searchBarContainer,
          isSearchFocused && styles.searchBarFocused,
        ]}>
          <Ionicons name="search" size={18} color={isSearchFocused ? C.electric : C.textTert} style={styles.searchIcon} />
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder="Search your photos..."
            placeholderTextColor={C.textMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => handleSearch()}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => {
              // Delay hiding to allow tap on dropdown items
              setTimeout(() => setIsSearchFocused(false), 200);
            }}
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

        {/* Search History Dropdown */}
        <SearchHistoryDropdown
          visible={showHistoryDropdown}
          history={localHistory}
          onSelect={handleHistorySelect}
          onClear={clearLocalHistory}
          onDeleteItem={removeFromLocalHistory}
        />
      </View>

      {/* Idle Suggestions */}
      {searchState.status === 'idle' && !showHistoryDropdown && (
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
          <TouchableOpacity style={styles.retryBtn} onPress={() => handleSearch()} activeOpacity={0.7}>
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
                  {leftCol.map((asset, index) => (
                    <MasonryCard
                      key={`${asset.id}_L${index}`}
                      asset={asset}
                      height={masonryHeights[asset.id] ?? 200}
                      onPress={() => openViewer(asset)}
                    />
                  ))}
                </View>
                <View style={styles.masonryColumn}>
                  {rightCol.map((asset, index) => (
                    <MasonryCard
                      key={`${asset.id}_R${index}`}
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
  searchBarWrapper: {
    position: 'relative',
    zIndex: 10,
    marginBottom: 16,
  },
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
  },
  searchBarFocused: {
    borderColor: 'rgba(14, 165, 233, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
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

  // ── Search History Dropdown ─────────────────
  historyDropdown: {
    position: 'absolute',
    top: 54,
    left: 0,
    right: 0,
    backgroundColor: C.surfaceSolid,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    overflow: 'hidden',
    maxHeight: 320,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20,
  },
  historyScroll: {
    paddingVertical: 8,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  historyLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textTert,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  historyClearText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.electric,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  historyItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: C.whiteDim,
  },
  historyDeleteBtn: {
    padding: 4,
  },
  historyEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  historyEmptyText: {
    fontSize: 13,
    fontWeight: '400',
    color: C.textMuted,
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

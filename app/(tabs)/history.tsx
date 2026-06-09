import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { getSearchHistory } from '../../services/database';
import { SearchHistory, supabase } from '../../services/supabase';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const C = {
  canvas: '#0B0C10',
  surface: 'rgba(22, 23, 31, 0.75)',
  surfaceSolid: '#16171F',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  indigo: '#4F46E5',
  indigoLight: '#6366F1',
  electric: '#0EA5E9',
  white: '#FFFFFF',
  whiteDim: 'rgba(255, 255, 255, 0.92)',
  textSec: 'rgba(255, 255, 255, 0.55)',
  textTert: 'rgba(255, 255, 255, 0.35)',
  textMuted: 'rgba(255, 255, 255, 0.20)',
  error: '#EF4444',
  errorBg: 'rgba(239, 68, 68, 0.10)',
};

// ─── History Card ─────────────────────────────────────────────────────────────

const HistoryCard = ({
  item,
  index,
  onLongPress,
}: {
  item: SearchHistory;
  index: number;
  onLongPress: () => void;
}) => {
  const getRelativeTime = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    const weeks = Math.floor(days / 7);
    if (weeks < 4) return `${weeks}w ago`;
    const months = Math.floor(days / 30);
    return `${months}mo ago`;
  };

  return (
    <TouchableOpacity
      style={styles.historyCard}
      activeOpacity={0.75}
      delayLongPress={500}
      onLongPress={onLongPress}
    >
      {/* Icon */}
      <View style={styles.cardIcon}>
        <Ionicons
          name={index % 2 === 0 ? 'search' : 'time-outline'}
          size={16}
          color={C.indigo}
        />
      </View>

      {/* Content */}
      <View style={styles.cardContent}>
        <Text style={styles.cardQuery} numberOfLines={2}>
          {item.query_text}
        </Text>
        <Text style={styles.cardTime}>{getRelativeTime(item.created_at)}</Text>
      </View>

      {/* Chevron */}
      <Ionicons name="chevron-forward" size={16} color={C.textMuted} />
    </TouchableOpacity>
  );
};

// ─── History Screen ───────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const router = useRouter();
  const [history, setHistory] = useState<SearchHistory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  const fetchData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setIsAuthenticated(!!session);

      if (session) {
        const historyData = await getSearchHistory();
        setHistory(historyData);
      } else {
        setHistory([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  useEffect(() => {
    if (!isLoading) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }
  }, [isLoading, fadeAnim]);

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchData();
  };

  const handleClearHistory = async () => {
    Alert.alert(
      'Clear History',
      'Delete all search history? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: { user } } = await supabase.auth.getUser();
              if (user) {
                await supabase.from('search_history').delete().eq('user_id', user.id);
                setHistory([]);
              }
            } catch (error) {
              console.error('Error clearing history:', error);
              Alert.alert('Error', 'Failed to clear history.');
            }
          },
        },
      ],
    );
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      await supabase.from('search_history').delete().eq('id', itemId);
      setHistory(history.filter((item) => item.id !== itemId));
    } catch (error) {
      console.error('Error deleting item:', error);
    }
  };

  // ── Render Helpers ──────────────────────────────────────────────────────

  const renderItem = ({ item, index }: { item: SearchHistory; index: number }) => (
    <HistoryCard
      item={item}
      index={index}
      onLongPress={() => handleDeleteItem(item.id)}
    />
  );

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.pageTitle}>History</Text>
          <Text style={styles.pageSubtitle}>
            {history.length} {history.length === 1 ? 'search' : 'searches'}
          </Text>
        </View>
        {history.length > 0 && (
          <TouchableOpacity
            style={styles.deleteAllBtn}
            onPress={handleClearHistory}
            activeOpacity={0.7}
          >
            <Ionicons name="trash-outline" size={16} color={C.error} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (isLoading) return null;

    if (!isAuthenticated) {
      return (
        <View style={styles.guestCard}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="lock-closed-outline" size={32} color={C.indigo} />
          </View>
          <Text style={styles.emptyTitle}>Sign in to view history</Text>
          <Text style={styles.emptySubtext}>
            Your past AI searches will appear here{'\n'}after you create an account.
          </Text>
          <TouchableOpacity 
            style={styles.signInBtn}
            onPress={() => router.push('/(auth)/login' as any)}
            activeOpacity={0.8}
          >
            <Text style={styles.signInBtnText}>Sign In / Sign Up</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconWrap}>
          <Ionicons name="time-outline" size={32} color={C.textTert} />
        </View>
        <Text style={styles.emptyTitle}>No search history</Text>
        <Text style={styles.emptySubtext}>
          Your past AI searches will appear here.{'\n'}Try searching for something!
        </Text>
      </View>
    );
  };

  // ── Main Render ─────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {isLoading && !isRefreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={C.indigo} />
          </View>
        ) : (
          <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
            <FlatList
              data={history}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              ListHeaderComponent={renderHeader}
              ListEmptyComponent={renderEmpty}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={onRefresh}
                  tintColor={C.indigo}
                  colors={[C.indigo]}
                  progressBackgroundColor={C.surfaceSolid}
                />
              }
            />
          </Animated.View>
        )}
      </SafeAreaView>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 100,
  },

  // ── Header ──────────────────────────────────
  headerContainer: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: C.whiteDim,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: C.textTert,
    marginTop: 4,
  },
  deleteAllBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.errorBg,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── History Cards ───────────────────────────
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surfaceSolid,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: C.surfaceBorder,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(79, 70, 229, 0.10)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: {
    flex: 1,
    minWidth: 0,
  },
  cardQuery: {
    fontSize: 15,
    fontWeight: '500',
    color: C.whiteDim,
    lineHeight: 22,
    marginBottom: 2,
  },
  cardTime: {
    fontSize: 12,
    fontWeight: '400',
    color: C.textTert,
  },

  // ── Empty State ─────────────────────────────
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 80,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: C.whiteDim,
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  emptySubtext: {
    fontSize: 14,
    fontWeight: '400',
    color: C.textTert,
    textAlign: 'center',
    lineHeight: 22,
  },
  guestCard: {
    backgroundColor: C.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.surfaceBorder,
    padding: 32,
    alignItems: 'center',
    marginTop: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  signInBtn: {
    backgroundColor: C.indigo,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    marginTop: 20,
    width: '100%',
    alignItems: 'center',
  },
  signInBtnText: {
    color: C.white,
    fontSize: 16,
    fontWeight: '600',
  },
});

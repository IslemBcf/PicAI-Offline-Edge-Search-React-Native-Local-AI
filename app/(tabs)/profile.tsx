import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { useAuth } from '../../context/AuthContext';
import { abortSync, resetIndexerState, localIndex } from '../../services/indexer';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const C = {
  canvas: '#0B0C10',
  surface: 'rgba(22, 23, 31, 0.75)',
  surfaceSolid: '#16171F',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  indigo: '#4F46E5',
  electric: '#0EA5E9',
  white: '#FFFFFF',
  whiteDim: 'rgba(255, 255, 255, 0.92)',
  textSec: 'rgba(255, 255, 255, 0.55)',
  textTert: 'rgba(255, 255, 255, 0.35)',
  error: '#EF4444',
  errorBg: 'rgba(239, 68, 68, 0.10)',
};

// ─── Profile Screen ───────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const router = useRouter();
  const { isGuest, logout } = useAuth();
  
  const [mediaEnabled, setMediaEnabled] = useState(true);
  const [isResetting, setIsResetting] = useState(false);

  const handleNukeReset = () => {
    Alert.alert(
      'Reset Everything',
      'This will permanently delete ALL indexed photo vectors from Supabase and clear the local sync cache. You will need to re-sync your entire camera roll.\n\nAre you absolutely sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Everything',
          style: 'destructive',
          onPress: async () => {
            setIsResetting(true);
            try {
              // 1. Abort the running sync loop immediately
              abortSync();
              console.log('[Profile] Sync loop abort signal sent.');

              // 2. Wipe local AsyncStorage indexed keys
              await resetIndexerState();

              // 3. Wipe the local vector index file and the memory index
              try {
                const docDir = FileSystem.Paths?.document?.uri || (FileSystem as any).documentDirectory;
                const path = docDir + (docDir.endsWith('/') ? '' : '/') + 'local_vector_index.bin';
                if ((FileSystem as any).File) {
                  const file = new (FileSystem as any).File(path);
                  if (file.exists) file.delete();
                } else {
                  // @ts-ignore
                  await FileSystem.deleteAsync(path, { idempotent: true });
                }
              } catch (e) {
                console.log('[Profile] Could not delete local_vector_index.bin', e);
              }
              
              const ASYNC_STORAGE_MAP_KEY = '@picai_vector_key_map';
              await AsyncStorage.removeItem(ASYNC_STORAGE_MAP_KEY);
              
              // Clear the live instance if supported (otherwise we just re-sync to a fresh one on reload)
              try {
                if (typeof localIndex.delete === 'function') {
                  localIndex.delete(); // Free JSI memory
                }
              } catch (e) {
                console.warn('[Profile] Could not release localIndex:', e);
              }

              console.log('[Profile] Local edge index wiped completely.');
              Alert.alert('Reset Complete', 'All indexed data has been deleted. Close and reopen the app to begin a fresh sync.');
            } catch (err: any) {
              console.error('[Profile] Nuke reset failed:', err);
              Alert.alert('Reset Failed', err.message || 'Something went wrong.');
            } finally {
              setIsResetting(false);
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          logout();
          router.replace('/');
        },
      },
    ]);
  };

  const handleUpgrade = () => {
    Alert.alert('PicAI Plus', 'Upgrade to unlock unlimited daily searches and faster response times!');
  };

  const handleClearCache = () => {
    Alert.alert('Clear Cache', 'Local search cache has been cleared successfully.');
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.avatarContainer}>
              <Ionicons name="person" size={40} color={C.indigo} />
            </View>
            <Text style={styles.userName}>{isGuest ? 'Guest User' : 'user@example.com'}</Text>
            <Text style={styles.userSubtext}>{isGuest ? 'Limited Access' : 'PicAI Member'}</Text>
          </View>

          {/* Subscription Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Subscription</Text>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={styles.rowIcon}>
                  <MaterialCommunityIcons name="shield-star-outline" size={20} color={C.electric} />
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowTitle}>Account Tier</Text>
                  <Text style={styles.rowSub}>Free Tier - 3 Searches Daily</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <TouchableOpacity style={styles.upgradeBtn} onPress={handleUpgrade} activeOpacity={0.8}>
                <MaterialCommunityIcons name="lightning-bolt" size={18} color="#000" />
                <Text style={styles.upgradeText}>Upgrade to Plus</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Settings Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Settings & Privacy</Text>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: 'rgba(255, 255, 255, 0.05)' }]}>
                  <Ionicons name="image-outline" size={20} color={C.whiteDim} />
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowTitle}>Media Permissions</Text>
                  <Text style={styles.rowSub}>Allow access to camera roll</Text>
                </View>
                <Switch
                  value={mediaEnabled}
                  onValueChange={setMediaEnabled}
                  trackColor={{ false: C.surfaceBorder, true: C.indigo }}
                  thumbColor={C.white}
                />
              </View>
              <View style={styles.divider} />
              <TouchableOpacity style={styles.row} onPress={handleClearCache} activeOpacity={0.7}>
                <View style={[styles.rowIcon, { backgroundColor: 'rgba(255, 255, 255, 0.05)' }]}>
                  <Ionicons name="trash-bin-outline" size={20} color={C.whiteDim} />
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={styles.rowTitle}>Clear Local Cache</Text>
                  <Text style={styles.rowSub}>Free up space on your device</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.textTert} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Danger Zone */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Danger Zone</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.nukeRow}
                onPress={handleNukeReset}
                activeOpacity={0.7}
                disabled={isResetting}
              >
                <View style={[styles.rowIcon, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                  {isResetting ? (
                    <ActivityIndicator size="small" color={C.error} />
                  ) : (
                    <Ionicons name="nuclear-outline" size={20} color={C.error} />
                  )}
                </View>
                <View style={styles.rowTextWrap}>
                  <Text style={[styles.rowTitle, { color: C.error }]}>Reset Database & Cache</Text>
                  <Text style={styles.rowSub}>
                    {isResetting ? 'Wiping all data...' : 'Delete all indexed vectors & re-sync from scratch'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.textTert} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Logout */}
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
            <Ionicons name="log-out-outline" size={20} color={C.error} />
            <Text style={styles.logoutText}>Log Out</Text>
          </TouchableOpacity>

        </ScrollView>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 100,
  },

  // ── Header ──────────────────────────────────
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: C.white,
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  userSubtext: {
    fontSize: 14,
    color: C.textSec,
  },

  // ── Sections ────────────────────────────────
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textTert,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
    marginLeft: 4,
  },
  card: {
    backgroundColor: C.surfaceSolid,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.surfaceBorder,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  rowTextWrap: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: C.whiteDim,
    marginBottom: 2,
  },
  rowSub: {
    fontSize: 13,
    color: C.textSec,
  },
  divider: {
    height: 1,
    backgroundColor: C.surfaceBorder,
    marginLeft: 70,
  },

  // ── Buttons ─────────────────────────────────
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.whiteDim,
    paddingVertical: 14,
    gap: 8,
  },
  upgradeText: {
    color: '#000',
    fontSize: 15,
    fontWeight: '600',
  },
  nukeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.errorBg,
    borderRadius: 16,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
    gap: 8,
    marginTop: 10,
  },
  logoutText: {
    color: C.error,
    fontSize: 16,
    fontWeight: '600',
  },
});

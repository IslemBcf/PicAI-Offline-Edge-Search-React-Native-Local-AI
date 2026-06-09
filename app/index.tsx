import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const COLORS = {
  canvas: '#0B0C10',
  surface: 'rgba(22, 23, 31, 0.75)',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  surfaceBorderLight: 'rgba(255, 255, 255, 0.12)',
  indigo: '#4F46E5',
  indigoLight: '#6366F1',
  electric: '#0EA5E9',
  electricMuted: 'rgba(14, 165, 233, 0.15)',
  white: '#FFFFFF',
  whiteDim: 'rgba(255, 255, 255, 0.92)',
  textSecondary: 'rgba(255, 255, 255, 0.55)',
  textTertiary: 'rgba(255, 255, 255, 0.35)',
  textMuted: 'rgba(255, 255, 255, 0.20)',
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const ORB_SIZE = SCREEN_WIDTH * 0.55;

// ─── Animated Gradient Orb ────────────────────────────────────────────────────

const GlowOrb = () => {
  const pulseAnim = useRef(new Animated.Value(0.6)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 3000,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1.08,
            duration: 3000,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 0.6,
            duration: 3000,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 3000,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ).start();
  }, [pulseAnim, scaleAnim]);

  return (
    <Animated.View
      style={[
        styles.orbContainer,
        {
          opacity: pulseAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <LinearGradient
        colors={['#4F46E5', '#0EA5E9', '#06B6D4']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.orbGradient}
      />
    </Animated.View>
  );
};

import { useAuth } from '../context/AuthContext';

// ─── Onboarding Screen ────────────────────────────────────────────────────────

export default function OnboardingScreen() {
  const router = useRouter();
  const { continueAsGuest } = useAuth();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideUpAnim = useRef(new Animated.Value(40)).current;
  const panelSlide = useRef(new Animated.Value(60)).current;
  const panelFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Staggered entrance
    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(slideUpAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(panelFade, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(panelSlide, {
          toValue: 0,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [fadeAnim, slideUpAnim, panelFade, panelSlide]);

  const handleContinueWithApple = () => {
    // TODO: Implement Apple Sign In
    router.push('/(auth)/login' as any);
  };

  const handleContinueWithGoogle = () => {
    // TODO: Implement Google Sign In
    router.push('/(auth)/login' as any);
  };

  const handleGuestAccess = () => {
    continueAsGuest();
    router.replace('/(tabs)' as any);
  };

  const handleLoginPress = () => {
    router.push('/(auth)/login' as any);
  };

  return (
    <View style={styles.container}>
      {/* ── Background Gradient ─────────────────────────────────── */}
      <LinearGradient
        colors={['#0B0C10', '#0F1018', '#0B0C10']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        {/* ── Top Half: Brand Hero ──────────────────────────────── */}
        <Animated.View
          style={[
            styles.heroSection,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideUpAnim }],
            },
          ]}
        >
          {/* Gradient Orb */}
          <GlowOrb />

          {/* App Icon */}
          <View style={styles.appIconContainer}>
            <MaterialCommunityIcons
              name="image-search"
              size={32}
              color={COLORS.white}
            />
          </View>

          {/* Brand */}
          <Text style={styles.brandName}>PicAI</Text>
          <Text style={styles.brandSubtitle}>
            Find any photo in your camera roll{'\n'}using natural language.
          </Text>

          {/* Feature Pills */}
          <View style={styles.featurePills}>
            <View style={styles.pill}>
              <MaterialCommunityIcons name="lightning-bolt" size={12} color={COLORS.electric} />
              <Text style={styles.pillText}>AI-Powered</Text>
            </View>
            <View style={styles.pillDivider} />
            <View style={styles.pill}>
              <MaterialCommunityIcons name="shield-lock-outline" size={12} color={COLORS.electric} />
              <Text style={styles.pillText}>Private & Secure</Text>
            </View>
            <View style={styles.pillDivider} />
            <View style={styles.pill}>
              <MaterialCommunityIcons name="flash-outline" size={12} color={COLORS.electric} />
              <Text style={styles.pillText}>Instant Results</Text>
            </View>
          </View>
        </Animated.View>

        {/* ── Bottom Half: Actions Panel ────────────────────────── */}
        <Animated.View
          style={[
            styles.actionsPanel,
            {
              opacity: panelFade,
              transform: [{ translateY: panelSlide }],
            },
          ]}
        >
          <View style={styles.panelInner}>
            {/* Continue with Apple */}
            <TouchableOpacity
              style={styles.appleButton}
              onPress={handleContinueWithApple}
              activeOpacity={0.85}
            >
              <Ionicons name="logo-apple" size={20} color="#FFFFFF" />
              <Text style={styles.appleButtonText}>Continue with Apple</Text>
            </TouchableOpacity>

            {/* Continue with Google */}
            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleContinueWithGoogle}
              activeOpacity={0.85}
            >
              <Ionicons name="logo-google" size={18} color={COLORS.whiteDim} />
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Continue as Guest */}
            <TouchableOpacity
              style={styles.guestButton}
              onPress={handleGuestAccess}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="account-outline" size={18} color={COLORS.electric} />
              <Text style={styles.guestButtonText}>Continue as Guest</Text>
            </TouchableOpacity>
          </View>

          {/* Already have an account */}
          <TouchableOpacity
            style={styles.loginLink}
            onPress={handleLoginPress}
            activeOpacity={0.7}
          >
            <Text style={styles.loginLinkText}>
              Already have an account?{' '}
              <Text style={styles.loginLinkAccent}>Log In</Text>
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },

  // ── Hero Section ────────────────────────────
  heroSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  orbContainer: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.06,
    alignSelf: 'center',
  },
  orbGradient: {
    width: '100%',
    height: '100%',
    borderRadius: ORB_SIZE / 2,
    opacity: 0.12,
  },
  appIconContainer: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(79, 70, 229, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.30)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  brandName: {
    fontSize: 42,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: -1.5,
    marginBottom: 12,
  },
  brandSubtitle: {
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 28,
  },
  featurePills: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 100,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    letterSpacing: 0.3,
  },
  pillDivider: {
    width: 1,
    height: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    marginHorizontal: 12,
  },

  // ── Actions Panel ───────────────────────────
  actionsPanel: {
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 8 : 24,
  },
  panelInner: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    padding: 24,
    gap: 14,
  },

  // Apple Button
  appleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    height: 56,
    gap: 10,
  },
  appleButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
    letterSpacing: -0.2,
  },

  // Google Button
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    height: 56,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorderLight,
  },
  googleButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.whiteDim,
    letterSpacing: -0.2,
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  dividerText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textMuted,
    textTransform: 'lowercase',
  },

  // Guest Button
  guestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.electricMuted,
    borderRadius: 16,
    height: 52,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.20)',
  },
  guestButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.electric,
    letterSpacing: -0.2,
  },

  // Login Link
  loginLink: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  loginLinkText: {
    fontSize: 14,
    fontWeight: '400',
    color: COLORS.textTertiary,
  },
  loginLinkAccent: {
    fontWeight: '600',
    color: COLORS.indigoLight,
  },
});

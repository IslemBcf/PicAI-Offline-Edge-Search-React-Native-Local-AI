import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  Animated,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// ─── Design Tokens ────────────────────────────────────────────────────────────

const COLORS = {
  canvas: '#0B0C10',
  surface: 'rgba(22, 23, 31, 0.75)',
  surfaceSolid: '#16171F',
  surfaceBorder: 'rgba(255, 255, 255, 0.08)',
  surfaceBorderLight: 'rgba(255, 255, 255, 0.12)',
  inputBg: 'rgba(255, 255, 255, 0.04)',
  inputBorder: 'rgba(255, 255, 255, 0.08)',
  inputBorderFocus: 'rgba(79, 70, 229, 0.50)',
  indigo: '#4F46E5',
  indigoLight: '#6366F1',
  electric: '#0EA5E9',
  white: '#FFFFFF',
  whiteDim: 'rgba(255, 255, 255, 0.92)',
  textSecondary: 'rgba(255, 255, 255, 0.55)',
  textTertiary: 'rgba(255, 255, 255, 0.35)',
  textPlaceholder: 'rgba(255, 255, 255, 0.25)',
  error: '#EF4444',
};

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface LoginFormState {
  email: string;
  password: string;
  confirmPassword?: string;
}

import { useAuth } from '../../context/AuthContext';

// ─── Login Screen ─────────────────────────────────────────────────────────────

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [form, setForm] = useState<LoginFormState>({ email: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmPasswordFocused, setConfirmPasswordFocused] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleSubmit = async () => {
    if (!form.email.trim() || !form.password.trim()) {
      Alert.alert('Missing Fields', 'Please enter both your email and password.');
      return;
    }

    if (isSignUp && form.password !== form.confirmPassword) {
      Alert.alert('Passwords Mismatch', 'Your passwords do not match.');
      return;
    }

    Keyboard.dismiss();
    setIsLoading(true);

    try {
      // TODO: Wire up Supabase auth (signInWithPassword / signUp)
      await new Promise((resolve) => setTimeout(resolve, 1500));
      login();
      Alert.alert(
        isSignUp ? 'Account Created' : 'Signed In',
        `Welcome${isSignUp ? '!' : ' back!'} Redirecting to your dashboard.`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)' as any) }],
      );
    } catch (error) {
      console.error('[LoginScreen] Auth error:', error);
      Alert.alert('Error', 'Authentication failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    router.back();
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.inner}>
              {/* ── Top Bar ──────────────────────────────────────── */}
              <View style={styles.topBar}>
                <TouchableOpacity
                  style={styles.backButton}
                  onPress={handleBack}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-back" size={22} color={COLORS.whiteDim} />
                </TouchableOpacity>
              </View>

              {/* ── Header ──────────────────────────────────────── */}
              <Animated.View
                style={[
                  styles.headerSection,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateY: slideAnim }],
                  },
                ]}
              >
                <View style={styles.headerIconContainer}>
                  <MaterialCommunityIcons
                    name="shield-lock-outline"
                    size={28}
                    color={COLORS.indigo}
                  />
                </View>
                <Text style={styles.headerTitle}>
                  {isSignUp ? 'Create Account' : 'Welcome Back'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  {isSignUp
                    ? 'Sign up to unlock all PicAI features.'
                    : 'Sign in to access your AI-powered gallery.'}
                </Text>
              </Animated.View>

              {/* ── Form Card ───────────────────────────────────── */}
              <Animated.View
                style={[
                  styles.formCard,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateY: slideAnim }],
                  },
                ]}
              >
                {/* Email Input */}
                <View style={styles.fieldContainer}>
                  <Text style={styles.fieldLabel}>Email Address</Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      emailFocused && styles.inputWrapperFocused,
                    ]}
                  >
                    <Ionicons
                      name="mail-outline"
                      size={18}
                      color={emailFocused ? COLORS.indigo : COLORS.textTertiary}
                      style={styles.inputIcon}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="you@example.com"
                      placeholderTextColor={COLORS.textPlaceholder}
                      value={form.email}
                      onChangeText={(text) => setForm((s) => ({ ...s, email: text }))}
                      onFocus={() => setEmailFocused(true)}
                      onBlur={() => setEmailFocused(false)}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="next"
                      editable={!isLoading}
                    />
                  </View>
                </View>

                {/* Password Input */}
                <View style={styles.fieldContainer}>
                  <Text style={styles.fieldLabel}>Password</Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      passwordFocused && styles.inputWrapperFocused,
                    ]}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={18}
                      color={passwordFocused ? COLORS.indigo : COLORS.textTertiary}
                      style={styles.inputIcon}
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Enter your password"
                      placeholderTextColor={COLORS.textPlaceholder}
                      value={form.password}
                      onChangeText={(text) => setForm((s) => ({ ...s, password: text }))}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleSubmit}
                      editable={!isLoading}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.eyeToggle}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color={COLORS.textTertiary}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Confirm Password Input (Sign Up Only) */}
                {isSignUp && (
                  <View style={styles.fieldContainer}>
                    <Text style={styles.fieldLabel}>Confirm Password</Text>
                    <View
                      style={[
                        styles.inputWrapper,
                        confirmPasswordFocused && styles.inputWrapperFocused,
                      ]}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color={confirmPasswordFocused ? COLORS.indigo : COLORS.textTertiary}
                        style={styles.inputIcon}
                      />
                      <TextInput
                        style={styles.textInput}
                        placeholder="Confirm your password"
                        placeholderTextColor={COLORS.textPlaceholder}
                        value={form.confirmPassword}
                        onChangeText={(text) => setForm((s) => ({ ...s, confirmPassword: text }))}
                        onFocus={() => setConfirmPasswordFocused(true)}
                        onBlur={() => setConfirmPasswordFocused(false)}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="done"
                        onSubmitEditing={handleSubmit}
                        editable={!isLoading}
                      />
                    </View>
                  </View>
                )}

                {/* Submit Button */}
                <TouchableOpacity
                  style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
                  onPress={handleSubmit}
                  disabled={isLoading}
                  activeOpacity={0.85}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitButtonText}>
                      {isSignUp ? 'Create Account' : 'Sign In'}
                    </Text>
                  )}
                </TouchableOpacity>

                {/* Toggle Sign Up / Sign In */}
                <TouchableOpacity
                  style={styles.toggleLink}
                  onPress={() => setIsSignUp(!isSignUp)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.toggleLinkText}>
                    {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
                    <Text style={styles.toggleLinkAccent}>
                      {isSignUp ? 'Sign In' : 'Sign Up'}
                    </Text>
                  </Text>
                </TouchableOpacity>
              </Animated.View>

              {/* Spacer */}
              <View style={styles.spacer} />
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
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
  },
  keyboardView: {
    flex: 1,
  },
  inner: {
    flex: 1,
    paddingHorizontal: 24,
  },

  // ── Top Bar ─────────────────────────────────
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Header ──────────────────────────────────
  headerSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 32,
  },
  headerIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(79, 70, 229, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: -0.8,
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 15,
    fontWeight: '400',
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },

  // ── Form Card ───────────────────────────────
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    padding: 24,
    gap: 20,
  },
  fieldContainer: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    height: 54,
    paddingHorizontal: 16,
    gap: 10,
  },
  inputWrapperFocused: {
    borderColor: COLORS.inputBorderFocus,
    backgroundColor: 'rgba(79, 70, 229, 0.04)',
  },
  inputIcon: {
    marginRight: 0,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.white,
    lineHeight: 22,
  },
  eyeToggle: {
    padding: 4,
  },

  // ── Submit Button ───────────────────────────
  submitButton: {
    backgroundColor: COLORS.indigo,
    borderRadius: 16,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    // Subtle glow
    shadowColor: COLORS.indigo,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.30,
    shadowRadius: 12,
    elevation: 4,
  },
  submitButtonDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },

  // ── Toggle Link ─────────────────────────────
  toggleLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  toggleLinkText: {
    fontSize: 14,
    fontWeight: '400',
    color: COLORS.textTertiary,
  },
  toggleLinkAccent: {
    fontWeight: '600',
    color: COLORS.indigoLight,
  },

  // ── Spacer ──────────────────────────────────
  spacer: {
    flex: 1,
  },
});

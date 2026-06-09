/**
 * Premium Design System: Lumina AI (LIGHT THEME ONLY)
 * Modern 2026 SaaS Color System & Typography
 * Reference: Stripe, Linear, Notion, Vercel, Framer
 * 
 * Uses Slate palette for a premium blue-tinted neutral.
 * Shadow-only card elevation. No unnecessary borders.
 */

import { Platform } from 'react-native';

// ─── Light Theme Color System ─────────────────────────────────────────────────
export const LightThemeColors = {
  // Background & Surfaces
  background: '#FAFBFC',       // Cool white — Vercel/GitHub style
  surface: '#FFFFFF',           // Pure white cards
  surfaceSecondary: '#F4F5F7',  // Warm neutral secondary
  surfaceHover: '#F8FAFC',      // Hover state (Slate-50)

  // Text Colors (Slate palette)
  text: '#0F172A',              // Slate-900 — deep, premium
  textSecondary: '#64748B',     // Slate-500 — refined secondary
  textTertiary: '#94A3B8',      // Slate-400 — subtle labels

  // Borders (Slate palette — softer, less harsh)
  border: '#E2E8F0',            // Slate-200
  borderLight: '#F1F5F9',       // Slate-100

  // Primary Accent — Vibrant Blue
  primary: '#2563EB',           // Blue-600 — strong brand
  primaryDark: '#1D4ED8',       // Blue-700 — hover/active state
  primaryLight: '#DBEAFE',      // Blue-100 — backgrounds
  primaryLighter: '#EFF6FF',    // Blue-50 — very light
  primaryGlow: 'rgba(37, 99, 235, 0.15)', // Blue glow for focus states

  // Secondary Accent — Violet (richer than indigo)
  secondary: '#7C3AED',        // Violet-600
  secondaryLight: '#EDE9FE',   // Violet-100

  // Status Colors (WCAG AA contrast on white)
  success: '#047857',           // Emerald-700
  successLight: '#D1FAE5',      // Emerald-100
  warning: '#92400E',           // Amber-800
  warningLight: '#FEF3C7',      // Amber-100
  error: '#DC2626',             // Red-600
  errorLight: '#FEF2F2',        // Red-50

  // Utility
  disabled: '#CBD5E1',          // Slate-300
  disabledBackground: '#F8FAFC', // Slate-50
};

// ─── Backwards Compatibility Layer ────────────────────────────────────────────
export const DesignSystemColors = {
  surface: LightThemeColors.surface,
  surfaceDim: LightThemeColors.surfaceSecondary,
  surfaceBright: LightThemeColors.surface,
  surfaceContainerLowest: LightThemeColors.background,
  surfaceContainerLow: LightThemeColors.surfaceSecondary,
  surfaceContainer: LightThemeColors.surfaceSecondary,
  surfaceContainerHigh: LightThemeColors.background,
  surfaceContainerHighest: LightThemeColors.background,

  onSurface: LightThemeColors.text,
  onSurfaceVariant: LightThemeColors.textSecondary,

  inverseSurface: LightThemeColors.text,
  inverseOnSurface: LightThemeColors.surface,

  outline: LightThemeColors.border,
  outlineVariant: LightThemeColors.borderLight,

  primary: LightThemeColors.primary,
  onPrimary: '#FFFFFF',
  primaryContainer: LightThemeColors.primaryLight,
  onPrimaryContainer: LightThemeColors.primary,
  inversePrimary: LightThemeColors.primary,
  primaryFixed: LightThemeColors.primaryLight,
  primaryFixedDim: LightThemeColors.primary,
  onPrimaryFixed: LightThemeColors.primary,
  onPrimaryFixedVariant: LightThemeColors.primary,

  secondary: LightThemeColors.secondary,
  onSecondary: '#FFFFFF',
  secondaryContainer: LightThemeColors.secondaryLight,
  onSecondaryContainer: LightThemeColors.secondary,
  secondaryFixed: LightThemeColors.secondaryLight,
  secondaryFixedDim: LightThemeColors.secondary,
  onSecondaryFixed: LightThemeColors.secondary,
  onSecondaryFixedVariant: LightThemeColors.secondary,

  tertiary: LightThemeColors.warning,
  onTertiary: '#FFFFFF',
  tertiaryContainer: LightThemeColors.warningLight,
  onTertiaryContainer: LightThemeColors.warning,
  tertiaryFixed: LightThemeColors.warningLight,
  tertiaryFixedDim: LightThemeColors.warning,
  onTertiaryFixed: LightThemeColors.warning,
  onTertiaryFixedVariant: LightThemeColors.warning,

  error: LightThemeColors.error,
  onError: '#FFFFFF',
  errorContainer: LightThemeColors.errorLight,
  onErrorContainer: LightThemeColors.error,

  background: LightThemeColors.background,
  onBackground: LightThemeColors.text,

  surfaceTint: LightThemeColors.primary,

  // Status helpers
  success: LightThemeColors.success,
  successLight: LightThemeColors.successLight,
  warning: LightThemeColors.warning,
  warningLight: LightThemeColors.warningLight,
};

export const Colors = {
  light: {
    text: LightThemeColors.text,
    background: LightThemeColors.background,
    tint: LightThemeColors.primary,
    icon: LightThemeColors.textSecondary,
    tabIconDefault: LightThemeColors.textTertiary,
    tabIconSelected: LightThemeColors.primary,
  },
  dark: {
    // Kept for compatibility but app forces light mode
    text: '#ECEDEE',
    background: '#151718',
    tint: '#fff',
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: '#fff',
  },
};

// ─── Fonts ────────────────────────────────────────────────────────────────────
export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "'JetBrains Mono', SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

// ─── Typography Scale (Inter) ─────────────────────────────────────────────────
export const Typography = {
  // Display — hero sections, landing pages
  displayLg: {
    fontSize: 40,
    fontWeight: '700' as const,
    lineHeight: 48,
    letterSpacing: -1.2,
  },
  displayMd: {
    fontSize: 34,
    fontWeight: '700' as const,
    lineHeight: 42,
    letterSpacing: -1,
  },
  // Headlines
  headlineXl: {
    fontSize: 36,
    fontWeight: '700' as const,
    lineHeight: 44,
    letterSpacing: -0.8,
  },
  headlineLg: {
    fontSize: 30,
    fontWeight: '700' as const,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  headlineMd: {
    fontSize: 24,
    fontWeight: '700' as const,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  headlineSm: {
    fontSize: 20,
    fontWeight: '600' as const,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  // Body text
  bodyLg: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 24,
  },
  bodyMd: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodySm: {
    fontSize: 13,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  // Labels — buttons, badges, chips
  labelLg: {
    fontSize: 15,
    fontWeight: '600' as const,
    lineHeight: 20,
    letterSpacing: 0.01,
  },
  labelMd: {
    fontSize: 13,
    fontWeight: '600' as const,
    lineHeight: 18,
    letterSpacing: 0.01,
  },
  labelSm: {
    fontSize: 11,
    fontWeight: '600' as const,
    lineHeight: 14,
    letterSpacing: 0.03,
  },
  // Mobile overrides
  headlineXlMobile: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  headlineLgMobile: {
    fontSize: 24,
    fontWeight: '700' as const,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
};

// ─── Spacing Scale (8pt grid, expanded) ───────────────────────────────────────
export const Spacing = {
  // Legacy compat
  stackSm: 8,
  stackMd: 16,
  stackLg: 24,
  gutter: 12,
  safeAreaBottom: 34,
  // Core scale
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  // Semantic
  marginPage: 20,    // Increased from 16 — more breathing room
  section: 40,       // Between major sections
};

// ─── Shadow System (Warm, Premium) ────────────────────────────────────────────
// Uses Slate-900 as shadow color for warmer, less harsh shadows
export const Shadows = {
  none: 'none',
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  base: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 20,
    elevation: 8,
  },
  xl: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 28,
    elevation: 12,
  },
  // Colored glow shadows for interactive elements
  primaryGlow: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
};

// ─── Border Radius (Modern rounded) ──────────────────────────────────────────
export const BorderRadius = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  xxl: 24,
  full: 9999,
};

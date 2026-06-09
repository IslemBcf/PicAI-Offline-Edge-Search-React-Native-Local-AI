import { useRouter } from 'expo-router';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LightThemeColors, Spacing, BorderRadius, Shadows } from '../constants/theme';

export default function ModalScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      {/* Icon */}
      <View style={styles.iconContainer}>
        <MaterialCommunityIcons
          name="information-outline"
          size={28}
          color={LightThemeColors.primary}
        />
      </View>

      {/* Title */}
      <Text style={styles.title}>About Lumina AI</Text>

      {/* Description */}
      <Text style={styles.description}>
        Search your photo gallery using natural language powered by AI. Find any memory in seconds.
      </Text>

      {/* Back Button */}
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
        activeOpacity={0.85}
      >
        <Text style={styles.backButtonText}>Go to Home</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xxl,
    backgroundColor: LightThemeColors.background,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.lg,
    backgroundColor: LightThemeColors.primaryLighter,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: LightThemeColors.text,
    marginBottom: Spacing.md,
    letterSpacing: -0.3,
  },
  description: {
    fontSize: 15,
    fontWeight: '400',
    color: LightThemeColors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
  },
  backButton: {
    backgroundColor: LightThemeColors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    paddingHorizontal: Spacing.xxl,
    ...Shadows.primaryGlow,
  },
  backButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

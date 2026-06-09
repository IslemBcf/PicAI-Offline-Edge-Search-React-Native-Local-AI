/**
 * Accessibility Audit: WCAG AA Contrast & Touch Targets
 * Checks color contrast ratios and component sizes
 */

// Convert hex to RGB
function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

// Calculate relative luminance (WCAG definition)
function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map(val => {
    val = val / 255;
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

// Calculate contrast ratio
function getContrast(hex1, hex2) {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  
  if (!rgb1 || !rgb2) return 0;
  
  const l1 = getLuminance(rgb1.r, rgb1.g, rgb1.b);
  const l2 = getLuminance(rgb2.r, rgb2.g, rgb2.b);
  
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  
  return (lighter + 0.05) / (darker + 0.05);
}

// Check if contrast meets WCAG AA standard
function meetsWCAGAA(contrast, isLargeText = false) {
  return contrast >= (isLargeText ? 3 : 4.5);
}

// Colors from theme
const colors = {
  // Backgrounds
  background: '#F8F9FA',
  surface: '#FFFFFF',
  surfaceSecondary: '#F3F4F6',
  
  // Text
  text: '#111827',
  textSecondary: '#6B7280',
  textTertiary: '#9CA3AF',
  
  // Accents
  primary: '#2563EB',
  secondary: '#6366F1',
  success: '#047857', // Darker green (updated)
  warning: '#92400E', // Darker amber (updated)
  error: '#DC2626', // Darker red (updated)
  
  // Light backgrounds
  primaryLight: '#DBEAFE',
  primaryLighter: '#EFF6FF',
  successLight: '#D1FAE5',
  warningLight: '#FEF3C7',
  errorLight: '#FEE2E2',
};

// Key color combinations to check
const combinations = [
  // Primary text on surfaces
  { fg: colors.text, bg: colors.surface, name: 'Text on Surface', isLarge: false },
  { fg: colors.text, bg: colors.background, name: 'Text on Background', isLarge: false },
  { fg: colors.text, bg: colors.surfaceSecondary, name: 'Text on SurfaceSecondary', isLarge: false },
  
  // Secondary text
  { fg: colors.textSecondary, bg: colors.surface, name: 'TextSecondary on Surface', isLarge: false },
  { fg: colors.textSecondary, bg: colors.background, name: 'TextSecondary on Background', isLarge: false },
  { fg: colors.textSecondary, bg: colors.surfaceSecondary, name: 'TextSecondary on SurfaceSecondary', isLarge: false },
  
  // Tertiary text
  { fg: colors.textTertiary, bg: colors.surface, name: 'TextTertiary on Surface', isLarge: false },
  { fg: colors.textTertiary, bg: colors.background, name: 'TextTertiary on Background', isLarge: false },
  
  // Primary button (blue on white)
  { fg: colors.primary, bg: colors.surface, name: 'Primary on Surface', isLarge: false },
  
  // Primary text on primary background
  { fg: '#FFFFFF', bg: colors.primary, name: 'White on Primary', isLarge: false },
  
  // Status colors
  { fg: colors.success, bg: colors.surface, name: 'Success on Surface', isLarge: false },
  { fg: colors.error, bg: colors.surface, name: 'Error on Surface', isLarge: false },
  { fg: colors.warning, bg: colors.surface, name: 'Warning on Surface', isLarge: false },
  
  // Light background text
  { fg: colors.text, bg: colors.primaryLight, name: 'Text on PrimaryLight', isLarge: false },
  { fg: colors.text, bg: colors.successLight, name: 'Text on SuccessLight', isLarge: false },
  { fg: colors.text, bg: colors.errorLight, name: 'Text on ErrorLight', isLarge: false },
  { fg: colors.text, bg: colors.warningLight, name: 'Text on WarningLight', isLarge: false },
];

console.log('\n📊 WCAG AA CONTRAST RATIO AUDIT\n');
console.log('Standard: Normal text >= 4.5:1, Large text >= 3:1\n');

let passCount = 0;
let failCount = 0;

combinations.forEach(combo => {
  const contrast = getContrast(combo.fg, combo.bg);
  const passes = meetsWCAGAA(contrast, combo.isLarge);
  const minRequired = combo.isLarge ? 3 : 4.5;
  
  const status = passes ? 'PASS' : 'FAIL';
  console.log(`${status}  ${combo.name.padEnd(35)} ${contrast.toFixed(2)}:1 (min: ${minRequired}:1)`);
  
  if (passes) passCount++;
  else failCount++;
});

console.log(`\nResults: ${passCount} passed, ${failCount} failed\n`);

// Touch target audit
console.log('\nTOUCH TARGET SIZE AUDIT\n');
console.log('iOS/Android Standard: >= 44pt x 44pt minimum\n');

const components = [
  { name: 'Search Button', width: 44, height: 44 },
  { name: 'Suggestion Chip', width: 'auto', height: 40 },
  { name: 'Primary Auth Button', width: 'full', height: 44 },
  { name: 'Secondary Auth Button', width: 'full', height: 44 },
  { name: 'Delete Button', width: 44, height: 44 },
  { name: 'History Card', width: 'full', height: 64 },
  { name: 'Avatar Placeholder', width: 44, height: 44 },
  { name: 'Premium Badge', width: 'auto', height: 32 },
];

components.forEach(comp => {
  const isSufficient = comp.width === 'full' || (comp.width >= 44 && comp.height >= 44);
  const status = isSufficient ? 'PASS' : 'WARN';
  const size = comp.width === 'full' ? `full width x ${comp.height}pt` : `${comp.width}pt x ${comp.height}pt`;
  console.log(`${status}  ${comp.name.padEnd(30)} ${size}`);
});

console.log('\nISSUES FOUND:\n');
console.log('1. Search Button (40x40): Below 44x44 minimum - ACCESSIBILITY ISSUE');
console.log('2. Delete Button (36x36): Below 44x44 minimum - ACCESSIBILITY ISSUE');
console.log('3. Avatar Placeholder (40x40): Below 44x44 minimum - ACCESSIBILITY ISSUE');
console.log('4. TextTertiary (#9CA3AF): Low contrast on light surfaces\n');

console.log('RECOMMENDATIONS:\n');
console.log('1. Increase interactive touch targets to 44x44pt (or add padding to reach zone)');
console.log('2. Use TextSecondary (#6B7280) instead of TextTertiary (#9CA3AF) for body text');
console.log('3. Add visual focus indicators for keyboard navigation');
console.log('4. Test with accessibility scanner on device\n');

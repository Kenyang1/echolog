import type { Ionicons } from '@expo/vector-icons';

import type { Category } from '@/types/db';

type IconName = keyof typeof Ionicons.glyphMap;

export const CATEGORY_META: Record<Category, { icon: IconName; label: string }> = {
  workout: { icon: 'barbell-outline', label: 'workout' },
  water: { icon: 'water-outline', label: 'water' },
  sleep: { icon: 'moon-outline', label: 'sleep' },
  mood: { icon: 'heart-outline', label: 'mood' },
  meditation: { icon: 'flower-outline', label: 'meditation' },
  journal: { icon: 'book-outline', label: 'journal' },
  other: { icon: 'sparkles-outline', label: 'other' },
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_META) as Category[];

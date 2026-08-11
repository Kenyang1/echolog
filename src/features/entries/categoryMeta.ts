import type { Ionicons } from '@expo/vector-icons';

import { t } from '@/locales/i18n';
import type { Category } from '@/types/db';

type IconName = keyof typeof Ionicons.glyphMap;

export const CATEGORY_META: Record<Category, { icon: IconName; label: string }> = {
  workout: { icon: 'barbell-outline', label: t('categories.workout') },
  water: { icon: 'water-outline', label: t('categories.water') },
  sleep: { icon: 'moon-outline', label: t('categories.sleep') },
  mood: { icon: 'heart-outline', label: t('categories.mood') },
  meditation: { icon: 'flower-outline', label: t('categories.meditation') },
  journal: { icon: 'book-outline', label: t('categories.journal') },
  other: { icon: 'sparkles-outline', label: t('categories.other') },
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_META) as Category[];

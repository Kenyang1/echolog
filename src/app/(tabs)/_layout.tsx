import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/locales/i18n';
import { colors, controls, fonts, radii, shadows, spacing } from '@/theme/tokens';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'mic-outline',
  timeline: 'calendar-outline',
  progress: 'trending-up',
};

// Floating pill tab bar per PDS v1.1: white pill 20px from the edges, active
// tab is a violet pill with icon + label, inactive tabs are icon-only.
function EchoTabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { bottom: insets.bottom + 12 }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = options.title ?? route.name;
        const active = state.index === index;
        const icon = TAB_ICONS[route.name] ?? 'ellipse-outline';

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!active && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        if (active) {
          return (
            <Pressable key={route.key} onPress={onPress} style={styles.activeTab}>
              <Ionicons name={icon} size={20} color={colors.card} />
              <Text style={styles.activeLabel}>{label}</Text>
            </Pressable>
          );
        }
        return (
          <Pressable key={route.key} onPress={onPress} style={styles.inactiveTab} hitSlop={8}>
            <Ionicons name={icon} size={22} color={colors.inkSoft} />
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <EchoTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper } }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.talk') }} />
      <Tabs.Screen name="timeline" options={{ title: t('tabs.timeline') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.gutter,
    right: spacing.gutter,
    height: controls.tabBarHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    gap: 2,
    ...shadows.card,
  },
  activeTab: {
    height: 48,
    paddingHorizontal: 26,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activeLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.card,
  },
  inactiveTab: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

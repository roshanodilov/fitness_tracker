import { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './kit';
import { color, font, MAX_WIDTH } from './theme';

export type TabItem = { name: string; label: string; icon: LucideIcon };

/** Вкладки с тёмной плавающей навигацией: у активной видно название. */
export function PillTabs({ items }: { items: TabItem[] }) {
  const inset = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }}
      tabBar={({ state, emitter, navigateToTab }) => (
        <View style={[s.wrap, { bottom: inset.bottom + 14 }]}>
          <View style={s.bar} accessibilityRole="tablist">
            {state.routes.map((route, i) => {
              const item = items.find((x) => x.name === route.name);
              if (!item) return null;
              const on = state.index === i;
              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!on && !event.defaultPrevented) navigateToTab(route.key);
                  }}
                  style={[s.tab, on && s.tabOn]}>
                  <item.icon size={20} color={on ? color.ink : '#ffffff'} />
                  {on ? <Text style={{ fontFamily: font.semibold, fontSize: 14 }} numberOfLines={1}>{item.label}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}>
      {items.map((item) => <Tabs.Screen key={item.name} name={item.name} options={{ title: item.label }} />)}
    </Tabs>
  );
}

const s = StyleSheet.create({
  // Полоса поверх содержимого, но касания мимо кнопок проходят к экрану.
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', pointerEvents: 'box-none' },
  bar: {
    width: '100%', maxWidth: MAX_WIDTH - 32, height: 68, borderRadius: 40, paddingHorizontal: 10, backgroundColor: color.dark,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 14px 24px -8px rgba(0,0,0,0.4)',
  },
  tab: { height: 48, minWidth: 48, borderRadius: 30, paddingHorizontal: 12, gap: 7, backgroundColor: color.darkChip, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.lime, paddingHorizontal: 16 },
});

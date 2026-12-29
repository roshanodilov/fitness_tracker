import { View } from 'react-native';

import { color } from './theme';

/** Полоса выполнения от 0 до 1. */
export function Meter({ part, tint = '#8fb300', track = color.line, label }: { part: number; tint?: string; track?: string; label: string }) {
  const p = Math.round(Math.min(1, Math.max(0, Number.isFinite(part) ? part : 0)) * 100);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: p }}
      style={{ height: 8, borderRadius: 4, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${p}%`, height: '100%', borderRadius: 4, backgroundColor: tint }} />
    </View>
  );
}

import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Badge, Text } from './kit';
import { color, font } from './theme';

/** Сколько подходов сделано, кольцом. */
export function Ring({ done, total, size = 46 }: { done: number; total: number; size?: number }) {
  if (total > 0 && done >= total) return <Badge icon={Check} tint={color.ink} ink={color.lime} size={size} />;
  const part = total ? done / total : 0;
  const r = size / 2 - 3;
  const length = 2 * Math.PI * r;
  return (
    <View accessible accessibilityLabel={`${done} из ${total} подходов`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.line} strokeWidth={5} fill="none" />
        {part ? (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="#8fb300" strokeWidth={5} fill="none" strokeLinecap="round"
            strokeDasharray={[length * part, length]} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </Svg>
      <Text style={{ fontFamily: font.semibold, fontSize: 11, lineHeight: 14 }}>{Math.round(part * 100)}%</Text>
    </View>
  );
}

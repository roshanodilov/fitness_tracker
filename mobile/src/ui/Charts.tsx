import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { dayLabel, parse, WEEKDAYS, weekday } from '@/lib/calendar';
import { num } from '@/lib/format';
import { Row, Text } from './kit';
import { color } from './theme';

const useWidth = () => {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)] as const;
};

/** Линия веса. Касание показывает ближайшую запись, пунктир отмечает цель. */
export function WeightChart({ data, goal }: { data: { day: string; kg: number }[]; goal?: number }) {
  const [width, onLayout] = useWidth();
  const [picked, setPicked] = useState<string>();
  const H = 140;
  const pad = 10;
  const values = data.map((d) => d.kg).concat(goal === undefined ? [] : [goal]);
  const lo = Math.min(...values) - 0.5;
  const hi = Math.max(...values) + 0.5;
  // Расстояние по датам: пропуск в записях не должен выглядеть как один день.
  const t = (day: string) => parse(day).getTime();
  const [t0, t1] = [t(data[0].day), t(data[data.length - 1].day)];
  const x = (day: string) => pad + ((t(day) - t0) / Math.max(1, t1 - t0)) * (width - pad * 2);
  const y = (kg: number) => pad + ((hi - kg) / (hi - lo)) * (H - pad * 2);
  const current = data.find((d) => d.day === picked) ?? data[data.length - 1];
  const touch = (px: number) => setPicked(data.reduce((a, b) => (Math.abs(x(b.day) - px) < Math.abs(x(a.day) - px) ? b : a)).day);

  return (
    <View style={{ gap: 4 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text v="note">{dayLabel(current.day)}: <Text v="strong">{num(current.kg)} кг</Text></Text>
        {goal === undefined ? null : <Text v="note">- - цель {num(goal)} кг</Text>}
      </Row>
      <View
        onLayout={onLayout} style={{ height: H }}
        accessible accessibilityLabel={`График веса: с ${num(data[0].kg)} до ${num(data[data.length - 1].kg)} килограммов`}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => touch(e.nativeEvent.locationX)}
        onResponderMove={(e) => touch(e.nativeEvent.locationX)}>
        {width ? (
          <Svg width={width} height={H} pointerEvents="none">
            {goal === undefined ? null : <Line x1={0} x2={width} y1={y(goal)} y2={y(goal)} stroke={color.mute} strokeWidth={1} strokeDasharray="4 5" />}
            <Line x1={x(current.day)} x2={x(current.day)} y1={0} y2={H} stroke={color.line} strokeWidth={1} />
            <Path d={data.map((d, i) => `${i ? 'L' : 'M'}${x(d.day)},${y(d.kg)}`).join('')} fill="none" stroke={color.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={x(current.day)} cy={y(current.kg)} r={5} fill={color.lime} stroke={color.ink} strokeWidth={2} />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

/** Шаги по дням недели. Касание показывает точное число. */
export function StepBars({ days, goal }: { days: { day: string; steps: number }[]; goal: number }) {
  const last = days[days.length - 1].day;
  const [picked, setPicked] = useState(last);
  const max = Math.max(goal, ...days.map((d) => d.steps));
  const current = days.find((d) => d.day === picked) ?? days[days.length - 1];
  return (
    <View style={{ gap: 8 }}>
      <Text v="note">{dayLabel(current.day)}: <Text v="strong">{num(current.steps)}</Text> из {num(goal)} шагов</Text>
      <View style={s.bars}>
        {days.map((d) => (
          <Pressable key={d.day} accessibilityRole="button" accessibilityLabel={`${dayLabel(d.day)}, ${d.steps} шагов`} onPress={() => setPicked(d.day)} style={s.slot}>
            <View style={s.track}>
              {/* Насыщенный цвет: дневная цель выполнена. */}
              <View style={{ width: '70%', height: `${(d.steps / max) * 100}%`, minHeight: d.steps ? 4 : 0, backgroundColor: d.steps >= goal ? '#8fb300' : '#c5c8bd', borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
            </View>
            <Text v="note" style={{ fontSize: 12 }} tint={d.day === current.day ? color.ink : color.mute}>{WEEKDAYS[weekday(d.day)]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Маленькая линия рядом с рекордом: как рос лучший вес. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const points = values.map((v, i) => `${i ? 'L' : 'M'}${2 + (i / (values.length - 1)) * 52},${hi === lo ? 12 : 21 - ((v - lo) / (hi - lo)) * 18}`);
  return <Svg width={56} height={24}><Path d={points.join('')} fill="none" stroke="#8fb300" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /></Svg>;
}

const s = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 2 },
  slot: { flex: 1, alignItems: 'center', gap: 4 },
  track: { height: 90, width: '100%', alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: color.line },
});

import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { addMonths, dayLabel, MONTH_NAMES, monthDays, type Phase, PHASES, today, WEEKDAYS } from '@/lib/calendar';
import { Card, IconButton, Row, Text } from './kit';
import { color, font } from './theme';

const FILL: Record<Phase, { backgroundColor: string; borderColor?: string }> = {
  pending: { backgroundColor: '#fbfeec', borderColor: '#b9d92c' },
  confirmed: { backgroundColor: color.lime },
  in_progress: { backgroundColor: color.lime },
  move_requested: { backgroundColor: '#ffe7cc' },
  done: { backgroundColor: color.ink },
  missed: { backgroundColor: color.redSoft },
};
const LEGEND = [['confirmed', 'Подтверждено'], ['pending', 'Ждёт ответа'], ['done', 'Выполнено'], ['move_requested', 'Перенос'], ['missed', 'Пропуск']] as const;

/** Месяц. phases красит дни одного спортсмена, counts показывает число тренировок у всех. */
export function MonthGrid({ month, onMonth, selected, onSelect, phases, counts }: {
  month: string;
  onMonth: (month: string) => void;
  selected: string;
  onSelect: (day: string) => void;
  phases?: Record<string, Phase | undefined>;
  counts?: Record<string, number | undefined>;
}) {
  const [y, m] = month.split('-').map(Number);
  const now = today();
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <IconButton icon={ChevronLeft} label="Предыдущий месяц" tint={color.bg} onPress={() => onMonth(addMonths(month, -1))} />
        <Text v="heading">{MONTH_NAMES[m - 1]} {y}</Text>
        <IconButton icon={ChevronRight} label="Следующий месяц" tint={color.bg} onPress={() => onMonth(addMonths(month, 1))} />
      </Row>
      <View style={s.grid}>
        {WEEKDAYS.map((d) => <View key={d} style={s.cell}><Text v="note">{d}</Text></View>)}
        {monthDays(month).map((day) => {
          const phase = phases?.[day];
          const count = counts?.[day];
          const fill = phase ? FILL[phase] : null;
          const ink = phase === 'done' ? '#ffffff' : phase === 'missed' ? color.red : day.startsWith(month) ? color.ink : '#9a9e92';
          return (
            <View key={day} style={s.cell}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: day === selected }}
                accessibilityLabel={[dayLabel(day), phase && PHASES[phase].label, count && `тренировок: ${count}`].filter(Boolean).join(', ')}
                testID={`day-${day}`}
                onPress={() => onSelect(day)}
                style={[s.day, fill, day === now && s.today, day === selected && s.selected]}>
                <Text style={{ fontFamily: day === now ? font.bold : font.medium, fontSize: 14, lineHeight: 17 }} tint={ink}>{Number(day.slice(8))}</Text>
                {count ? <View style={s.count}><Text style={{ fontFamily: font.semibold, fontSize: 10, lineHeight: 12 }}>{count}</Text></View> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
      {phases ? (
        <View style={s.legend}>
          {LEGEND.map(([key, label]) => (
            <Row key={key} style={{ gap: 6 }}>
              <View style={[s.dot, FILL[key]]} />
              <Text v="note" style={{ fontSize: 12 }}>{label}</Text>
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  today: { borderColor: color.ink },
  selected: { outlineWidth: 2, outlineColor: '#8fb300', outlineStyle: 'solid', outlineOffset: 1 },
  count: { position: 'absolute', bottom: -3, minWidth: 16, height: 14, borderRadius: 7, paddingHorizontal: 4, backgroundColor: color.lime, alignItems: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 12 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: 'transparent' },
});

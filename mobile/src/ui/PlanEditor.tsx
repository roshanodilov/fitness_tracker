import { useQuery } from '@tanstack/react-query';
import { ArrowUp, Plus, X } from 'lucide-react-native';
import { useState } from 'react';

import { exercisesQuery } from '@/data/queries';
import type { PlanItem } from '@/data/training';
import type { Enums } from '@/lib/database.types';
import { num, parseNum, plural } from '@/lib/format';
import { entries, MUSCLES, UNITS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Badge, Button, Card, Chips, Empty, Field, Fill, IconButton, Item, Loaded, Row, SearchField, Sheet, Text } from './kit';
import { color } from './theme';

/** Черновик строки: числа держим текстом, пока их правят. */
export type DraftItem = { key: string; exercise_id: string; name: string; unit: Enums<'exercise_unit'>; sets: string; reps: string; weight: string };

let counter = 0;
export const draft = (x: PlanItem & { name: string; unit: Enums<'exercise_unit'> }): DraftItem => ({
  key: String(counter++), exercise_id: x.exercise_id, name: x.name, unit: x.unit, sets: num(x.sets), reps: num(x.reps), weight: num(x.weight),
});

function check(d: DraftItem) {
  const [sets, reps, weight] = [parseNum(d.sets), parseNum(d.reps), parseNum(d.weight) ?? 0];
  const whole = (n: number | null, max: number) => n !== null && Number.isInteger(n) && n >= 1 && n <= max;
  return {
    sets: whole(sets, 20) ? null : 'От 1 до 20',
    reps: whole(reps, 3600) ? null : 'От 1 до 3600',
    weight: weight >= 0 && weight <= 1000 ? null : 'До 1000',
  };
}

/** Готовый состав или null, если есть ошибки или он пуст. */
export function toPlan(items: DraftItem[]): PlanItem[] | null {
  if (!items.length || items.some((d) => Object.values(check(d)).some(Boolean))) return null;
  return items.map((d) => ({ exercise_id: d.exercise_id, sets: parseNum(d.sets)!, reps: parseNum(d.reps)!, weight: parseNum(d.weight) ?? 0 }));
}

export function PlanEditor({ items, onChange }: { items: DraftItem[]; onChange: (items: DraftItem[]) => void }) {
  const [picking, setPicking] = useState(false);
  const patch = (key: string, part: Partial<DraftItem>) => onChange(items.map((d) => (d.key === key ? { ...d, ...part } : d)));
  const total = items.reduce((sum, d) => sum + (parseNum(d.sets) || 0), 0);

  return (
    <>
      <Text v="note">{plural(items.length, 'упражнение', 'упражнения', 'упражнений')} · {plural(total, 'подход', 'подхода', 'подходов')}</Text>
      {items.map((d, i) => {
        const bad = check(d);
        return (
          <Card key={d.key} style={{ gap: 10 }}>
            <Row style={{ gap: 6 }}>
              <Fill><Text v="strong">{i + 1}. {d.name}</Text></Fill>
              <IconButton icon={ArrowUp} tint={color.bg} label={`Поднять выше: ${d.name}`} disabled={i === 0}
                onPress={() => onChange(items.map((x, j) => (j === i - 1 ? d : j === i ? items[i - 1] : x)))} />
              <IconButton icon={X} tint={color.bg} label={`Убрать: ${d.name}`} onPress={() => onChange(items.filter((x) => x.key !== d.key))} />
            </Row>
            <Row style={{ alignItems: 'flex-start' }}>
              <Fill><Field label="Подходы" value={d.sets} onChangeText={(sets) => patch(d.key, { sets })} keyboardType="number-pad" error={bad.sets} style={{ textAlign: 'center' }} /></Fill>
              <Fill><Field label={UNITS[d.unit]} value={d.reps} onChangeText={(reps) => patch(d.key, { reps })} keyboardType="number-pad" error={bad.reps} style={{ textAlign: 'center' }} /></Fill>
              <Fill><Field label="Вес, кг" value={d.weight} onChangeText={(weight) => patch(d.key, { weight })} keyboardType="decimal-pad" error={bad.weight} style={{ textAlign: 'center' }} /></Fill>
            </Row>
          </Card>
        );
      })}
      {items.length ? null : <Empty>Добавьте упражнения из библиотеки</Empty>}
      <Button kind="soft" icon={Plus} title="Добавить упражнение" onPress={() => setPicking(true)} />
      <Picker open={picking} onClose={() => setPicking(false)} onPick={(item) => { onChange([...items, item]); setPicking(false); }} />
    </>
  );
}

function Picker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (item: DraftItem) => void }) {
  const query = useQuery(exercisesQuery(useMe().id));
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Enums<'muscle_group'> | ''>('');
  return (
    <Sheet open={open} onClose={onClose} title="Добавить упражнение" note="Из вашей библиотеки">
      <SearchField value={q} onChangeText={setQ} placeholder="Поиск в библиотеке" />
      <Chips options={[['', 'Все'] as const, ...entries(MUSCLES)]} selected={[group]} onToggle={setGroup} />
      <Loaded query={query}>
        {(all) => all
          .filter((e) => (!group || e.muscle_group === group) && e.name.toLowerCase().includes(q.trim().toLowerCase()))
          .map((e) => (
            <Item key={e.id} left={<Badge icon={Plus} size={36} />} title={e.name} note={e.muscles || MUSCLES[e.muscle_group]}
              onPress={() => onPick(draft({ exercise_id: e.id, name: e.name, unit: e.unit, sets: e.default_sets, reps: e.default_reps, weight: e.default_weight }))} />
          ))}
      </Loaded>
    </Sheet>
  );
}

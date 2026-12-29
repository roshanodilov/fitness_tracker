import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Droplet, Minus, Plus, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';

import { useAction } from '@/data/queries';
import { activityQuery, addMeal, deleteMeal, type Food, mealsQuery, recentFoodQuery, saveActivity, targetsQuery } from '@/data/progress';
import { addDays, dayLabel, today } from '@/lib/calendar';
import type { Enums } from '@/lib/database.types';
import { FOODS, MEALS } from '@/lib/foods';
import { num, parseNum } from '@/lib/format';
import { entries } from '@/lib/labels';
import { Badge, Button, Card, Empty, ErrorNote, Field, Fill, IconButton, Item, Row, SearchField, Segments, Sheet, Text } from './kit';
import { Meter } from './Meter';
import { color } from './theme';

const GLASS = 250;

/** Дневник питания. Спортсмен записывает, тренер смотрит. */
export function FoodDay({ athlete, editable, children }: { athlete: string; editable?: boolean; children?: (day: string) => ReactNode }) {
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState<Enums<'meal_kind'>>();
  const meals = useQuery(mealsQuery(athlete, day));
  const targets = useQuery(targetsQuery(athlete));
  const activity = useQuery(activityQuery(athlete, day, day));
  const remove = useAction(deleteMeal);
  const water = useAction(saveActivity);

  const t = targets.data;
  const list = meals.data ?? [];
  const sum = (key: 'kcal' | 'protein' | 'fat' | 'carbs') => list.reduce((n, m) => n + m[key], 0);
  const eaten = sum('kcal');
  const ml = water.isPending ? (water.variables.water_ml ?? 0) : (activity.data?.[0]?.water_ml ?? 0);
  const goalMl = t?.water_ml ?? 2500;
  const pour = (n: number) => water.mutate({ day, water_ml: Math.max(0, ml + n) });

  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton icon={ChevronLeft} label="Предыдущий день" onPress={() => setDay(addDays(day, -1))} />
        <Text v="heading">{dayLabel(day)}</Text>
        <IconButton icon={ChevronRight} label="Следующий день" disabled={day >= today()} onPress={() => setDay(addDays(day, 1))} />
      </Row>
      <ErrorNote error={meals.error ?? targets.error ?? activity.error ?? remove.error ?? water.error} />
      <Card style={{ gap: 14 }}>
        <Fill style={{ gap: 6 }}>
          <Text v="note">Съедено</Text>
          <Text v="big">{num(eaten)}<Text v="note"> {t?.kcal ? `из ${num(t.kcal)} ккал` : 'ккал'}</Text></Text>
          {t?.kcal ? (
            <>
              <Meter part={eaten / t.kcal} label="Калории за день" />
              <Text v="note">{eaten <= t.kcal ? `Осталось ${num(t.kcal - eaten)} ккал` : `Больше нормы на ${num(eaten - t.kcal)} ккал`}</Text>
            </>
          ) : <Text v="note">Норму калорий ещё не назначили</Text>}
        </Fill>
        <Row style={{ alignItems: 'flex-start' }}>
          {([['Белки', 'protein'], ['Жиры', 'fat'], ['Углеводы', 'carbs']] as const).map(([label, key]) => (
            <Fill key={key} style={{ gap: 4 }}>
              <Text v="note">{label}</Text>
              <Text v="strong">{num(Math.round(sum(key)))}<Text v="note">{t?.[key] ? ` / ${t[key]}` : ''} г</Text></Text>
              {t?.[key] ? <Meter part={sum(key) / t[key]} label={label} /> : null}
            </Fill>
          ))}
        </Row>
      </Card>
      <Card>
        <Row>
          <Badge icon={Droplet} tint={color.blueSoft} ink="#1d5f94" />
          <Fill style={{ gap: 4 }}>
            <Text v="strong">Вода: {num(ml / 1000)} из {num(goalMl / 1000)} л</Text>
            <Meter part={ml / goalMl} tint="#3f8fcb" label="Вода за день" />
          </Fill>
          {editable ? (
            <Row style={{ gap: 6 }}>
              <IconButton icon={Minus} tint={color.bg} label="Убрать стакан воды" disabled={!ml || water.isPending} onPress={() => pour(-GLASS)} />
              <IconButton icon={Plus} tint={color.lime} label="Добавить стакан воды" disabled={water.isPending || !activity.data} onPress={() => pour(GLASS)} />
            </Row>
          ) : null}
        </Row>
      </Card>
      {entries(MEALS).map(([kind, label]) => {
        const items = list.filter((m) => m.kind === kind);
        return (
          <Card key={kind} style={{ gap: 6 }}>
            <Row>
              <Fill>
                <Text v="strong">{label}</Text>
                <Text v="note">{items.length ? `${num(items.reduce((n, m) => n + m.kcal, 0))} ккал` : 'Ничего не записано'}</Text>
              </Fill>
              {editable ? <IconButton icon={Plus} tint={color.lime} label={`Добавить: ${label}`} onPress={() => setAdding(kind)} /> : null}
            </Row>
            {items.map((m) => (
              <Row key={m.id} style={{ minHeight: 44 }}>
                <Fill><Text>{m.name}</Text></Fill>
                <Text v="note">{num(m.kcal)} ккал</Text>
                {editable ? <IconButton icon={X} tint={color.card} ink={color.mute} label={`Удалить: ${m.name}`} onPress={() => remove.mutate(m.id)} /> : null}
              </Row>
            ))}
          </Card>
        );
      })}
      {children?.(day)}
      {adding ? <FoodSheet athlete={athlete} day={day} kind={adding} onClose={() => setAdding(undefined)} /> : null}
    </>
  );
}

function FoodSheet({ athlete, day, kind, onClose }: { athlete: string; day: string; kind: Enums<'meal_kind'>; onClose: () => void }) {
  const [tab, setTab] = useState<'list' | 'own'>('list');
  const [q, setQ] = useState('');
  const [own, setOwn] = useState({ name: '', kcal: '', protein: '', fat: '', carbs: '' });
  const recent = useQuery(recentFoodQuery(athlete));
  const add = useAction(addMeal);
  const save = (f: Food) => add.mutate({ ...f, day, kind }, { onSuccess: onClose });

  const names = new Set(recent.data?.map((f) => f.name));
  const text = q.trim().toLowerCase();
  const list = [...(recent.data ?? []), ...FOODS.filter((f) => !names.has(f.name))].filter((f) => f.name.toLowerCase().includes(text));

  const n = { kcal: parseNum(own.kcal), protein: parseNum(own.protein) ?? 0, fat: parseNum(own.fat) ?? 0, carbs: parseNum(own.carbs) ?? 0 };
  const okKcal = n.kcal !== null && Number.isInteger(n.kcal) && n.kcal <= 10000;
  const okGrams = [n.protein, n.fat, n.carbs].every((x) => x >= 0 && x <= 1000);
  const field = (key: keyof typeof own, label: string) => (
    <Fill><Field label={label} value={own[key]} onChangeText={(v) => setOwn((o) => ({ ...o, [key]: v }))} keyboardType="decimal-pad" /></Fill>
  );

  return (
    <Sheet open onClose={onClose} title={MEALS[kind]} note={dayLabel(day)}>
      <Segments options={[['list', 'Из списка'], ['own', 'Своё блюдо']] as const} value={tab} onChange={setTab} />
      <ErrorNote error={add.error} />
      {tab === 'list' ? (
        <>
          <SearchField value={q} onChangeText={setQ} placeholder="Поиск продукта" />
          {list.map((f) => (
            <Item key={f.name} title={f.name} note={`Б ${num(f.protein)} · Ж ${num(f.fat)} · У ${num(f.carbs)}`}
              right={<Text v="strong">{num(f.kcal)} ккал</Text>} onPress={() => { if (!add.isPending) save(f); }} />
          ))}
          {list.length ? null : <Empty>Не нашли? Запишите на вкладке «Своё блюдо»</Empty>}
        </>
      ) : (
        <>
          <Field label="Название" value={own.name} onChangeText={(name) => setOwn((o) => ({ ...o, name }))} placeholder="Плов, 300 г" maxLength={120} />
          <Row>{field('kcal', 'Калории')}{field('protein', 'Белки, г')}</Row>
          <Row>{field('fat', 'Жиры, г')}{field('carbs', 'Углеводы, г')}</Row>
          <Button kind="lime" title="Записать" busy={add.isPending} disabled={!own.name.trim() || !okKcal || !okGrams}
            onPress={() => save({ name: own.name.trim(), kcal: n.kcal!, protein: n.protein, fat: n.fat, carbs: n.carbs })} />
        </>
      )}
    </Sheet>
  );
}

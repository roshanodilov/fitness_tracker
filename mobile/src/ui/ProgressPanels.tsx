import { useQuery } from '@tanstack/react-query';
import {
  Beef, CalendarCheck, CheckCheck, Droplet, Dumbbell, Flame, Footprints, Lock, type LucideIcon, Medal, Plus, Star, Target, Trash2, TrendingUp, Trophy, Weight, Zap,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { exercisesQuery, useAction } from '@/data/queries';
import {
  activityQuery, addGoal, deleteGoal, goalsQuery, recordsQuery, saveActivity, saveTargets, saveWeight, statsQuery, targetsQuery, weightsQuery,
} from '@/data/progress';
import { dayQuery } from '@/data/training';
import { addDays, today } from '@/lib/calendar';
import type { Enums, Tables } from '@/lib/database.types';
import { num, parseDate, parseNum, plural, showDate } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Spark, StepBars, WeightChart } from './Charts';
import { Badge, Button, Card, Chips, Empty, ErrorNote, Field, Fill, IconButton, Item, Loaded, Row, SearchField, Sheet, Text } from './kit';
import { Meter } from './Meter';
import { color } from './theme';

const STEPS_GOAL = 10000;

// ---------- тело ----------

export function BodyPanel({ athlete, editable }: { athlete: string; editable?: boolean }) {
  const now = today();
  const from = addDays(now, -6);
  const weights = useQuery(weightsQuery(athlete));
  const activity = useQuery(activityQuery(athlete, from, now));
  const targets = useQuery(targetsQuery(athlete));
  const goals = useQuery(goalsQuery(athlete));
  // Тренировку сегодняшнего дня добавляем к расходу калорий.
  const day = useQuery(dayQuery({ role: 'athlete', id: athlete }, now));
  const [sheet, setSheet] = useState<'weight' | 'steps' | null>(null);

  const goal = goals.data?.filter((g) => g.metric === 'body_weight').at(-1)?.target_value;
  const week = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ day: d, steps: activity.data?.find((a) => a.day === d)?.steps ?? 0 }));
  const steps = week[6].steps;
  const minutes = (day.data ?? []).reduce((n, w) =>
    n + (w.status === 'done' && w.started_at && w.finished_at ? (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 6e4 : 0), 0);
  // Грубая оценка: 0,04 ккал за шаг и 7 ккал за минуту силовой, не дольше трёх часов.
  const burned = Math.round(steps * 0.04 + Math.min(180, minutes) * 7);

  return (
    <>
      <ErrorNote error={activity.error ?? targets.error ?? goals.error} />
      <Loaded query={weights}>
        {(list) => {
          const last = list.at(-1);
          const diff = last ? last.kg - list[0].kg : 0;
          return (
            <Card style={{ gap: 12 }}>
              <Row style={{ alignItems: 'flex-start' }}>
                <Fill>
                  <Text v="note">Вес тела</Text>
                  <Text v="big">{last ? num(last.kg) : 'Нет'}<Text v="note">{last ? ' кг' : ' записей'}</Text></Text>
                  {list.length > 1 ? <Text v="note">{diff > 0 ? '+' : ''}{num(diff)} кг с {showDate(list[0].day)}</Text> : null}
                </Fill>
                {editable ? <Button small kind="lime" icon={Plus} title="Записать" onPress={() => setSheet('weight')} /> : null}
              </Row>
              {list.length > 1 ? <WeightChart data={list} goal={goal} /> : <Text v="note">График появится после двух записей в разные дни.</Text>}
            </Card>
          );
        }}
      </Loaded>
      <Card style={{ gap: 12 }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <Fill><Text v="note">Шаги сегодня</Text><Text v="big">{num(steps)}</Text></Fill>
          {editable ? <Button small kind="lime" icon={Plus} title="Записать" onPress={() => setSheet('steps')} /> : null}
        </Row>
        <StepBars days={week} goal={targets.data?.steps ?? STEPS_GOAL} />
      </Card>
      <Card>
        <Row>
          <Badge icon={Flame} tint={color.amberSoft} ink={color.amber} />
          <Fill><Text v="strong">Сожжено сегодня: примерно {num(burned)} ккал</Text><Text v="note">Оценка по шагам и времени тренировки</Text></Fill>
        </Row>
      </Card>
      {sheet === 'weight' ? (
        <NumberSheet title="Записать вес" note="Лучше утром натощак" label="Вес, кг" initial={weights.data?.at(-1)?.kg} min={20} max={400} onClose={() => setSheet(null)}
          save={(kg) => saveWeight({ day: now, kg })} />
      ) : null}
      {sheet === 'steps' ? (
        <NumberSheet title="Шаги за сегодня" note="Возьмите число из приложения «Здоровье» или с часов" label="Шагов" initial={steps || undefined} min={0} max={200000} whole onClose={() => setSheet(null)}
          save={(n) => saveActivity({ day: now, steps: n })} />
      ) : null}
    </>
  );
}

function NumberSheet({ title, note, label, initial, min, max, whole, save, onClose }: {
  title: string; note: string; label: string; initial?: number; min: number; max: number; whole?: boolean;
  save: (n: number) => Promise<unknown>; onClose: () => void;
}) {
  const [text, setText] = useState(initial === undefined ? '' : num(initial));
  const run = useAction(save);
  const n = parseNum(text);
  const ok = n !== null && n >= min && n <= max && (!whole || Number.isInteger(n));
  return (
    <Sheet open onClose={onClose} title={title} note={note}>
      <Field label={label} value={text} onChangeText={setText} keyboardType={whole ? 'number-pad' : 'decimal-pad'} autoFocus
        error={text && !ok ? `Число от ${num(min)} до ${num(max)}` : null} />
      <ErrorNote error={run.error} />
      <Button title="Сохранить" disabled={!ok} busy={run.isPending} onPress={() => run.mutate(n!, { onSuccess: onClose })} />
    </Sheet>
  );
}

// ---------- цели и рекорды ----------

/** canEdit: тренер ставит и удаляет цели. */
export function StrengthPanel({ athlete, canEdit }: { athlete: string; canEdit?: boolean }) {
  const now = today();
  const goals = useQuery(goalsQuery(athlete));
  const records = useQuery(recordsQuery(athlete));
  const weights = useQuery(weightsQuery(athlete));
  const activity = useQuery(activityQuery(athlete, now, now));
  const [adding, setAdding] = useState(false);
  const remove = useAction(deleteGoal);

  const current = (g: Pick<Tables<'goals'>, 'metric' | 'exercise_id'>): number | undefined => {
    if (g.metric === 'body_weight') return weights.data?.at(-1)?.kg;
    if (g.metric === 'daily_steps') return activity.data?.[0]?.steps ?? 0;
    return records.data?.find((r) => r.exercise_id === g.exercise_id)?.best;
  };

  return (
    <>
      <Text v="heading">Цели</Text>
      <ErrorNote error={remove.error} />
      <Loaded query={goals}>
        {(list) => (
          <>
            {list.map((g) => {
              const value = current(g);
              const part = Math.min(1, Math.max(0, ((value ?? g.start_value) - g.start_value) / (g.target_value - g.start_value)));
              const unit = g.metric === 'daily_steps' ? '' : ' кг';
              return (
                <Card key={g.id} style={{ gap: 10 }}>
                  <Row>
                    <Badge icon={Target} tint={color.lime} />
                    <Fill>
                      <Text v="strong">{g.name}: {num(g.target_value)}{unit}</Text>
                      <Text v="note">{[value === undefined ? 'Пока нет данных' : `Сейчас ${num(value)}${unit}`, g.deadline ? `до ${showDate(g.deadline)}` : null].filter(Boolean).join(' · ')}</Text>
                    </Fill>
                    <Text v="strong">{Math.round(part * 100)}%</Text>
                    {canEdit ? <IconButton icon={Trash2} tint={color.card} ink={color.mute} label={`Удалить цель: ${g.name}`} onPress={() => remove.mutate(g.id)} /> : null}
                  </Row>
                  <Meter part={part} label={g.name} />
                </Card>
              );
            })}
            {list.length ? null : <Empty>{canEdit ? 'Целей пока нет' : 'Тренер ещё не поставил цели'}</Empty>}
          </>
        )}
      </Loaded>
      {canEdit ? <Button kind="lime" icon={Plus} title="Поставить цель" onPress={() => setAdding(true)} /> : null}
      <Text v="heading" style={{ marginTop: 6 }}>Личные рекорды</Text>
      <Loaded query={records}>
        {(list) => list.length ? list.map((r) => (
          <Item key={r.exercise_id} left={<Badge icon={Dumbbell} />} title={r.name} note={plural(r.history.length, 'тренировка', 'тренировки', 'тренировок')}
            right={<Row style={{ gap: 10 }}><Spark values={r.history} /><Text v="strong">{num(r.best)} кг</Text></Row>} />
        )) : <Empty>Рекорды появятся после тренировок с весом</Empty>}
      </Loaded>
      {adding ? <GoalSheet athlete={athlete} current={current} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

const METRICS = [['body_weight', 'Вес тела'], ['exercise_weight', 'Вес в упражнении'], ['daily_steps', 'Шаги в день']] as const;

function GoalSheet({ athlete, current, onClose }: {
  athlete: string;
  current: (g: { metric: Enums<'goal_metric'>; exercise_id: string | null }) => number | undefined;
  onClose: () => void;
}) {
  const library = useQuery(exercisesQuery(useMe().id));
  const [metric, setMetric] = useState<Enums<'goal_metric'>>('body_weight');
  const [exercise, setExercise] = useState<{ id: string; name: string }>();
  const [q, setQ] = useState('');
  const [start, setStart] = useState<string>();
  const [target, setTarget] = useState('');
  const [until, setUntil] = useState('');
  const add = useAction(addGoal);

  const lift = metric === 'exercise_weight';
  // Старт подставляем из данных, пока тренер не введёт свой.
  const known = current({ metric, exercise_id: exercise?.id ?? null });
  const startText = start ?? (known === undefined ? '' : num(known));
  const [from, to] = [parseNum(startText), parseNum(target)];
  const fits = (n: number | null) => n !== null && n >= 0 && n <= 200000;
  const deadline = parseDate(until);
  const dateOk = !until.trim() || (deadline !== null && deadline >= today());
  const ready = fits(from) && fits(to) && from !== to && dateOk && (!lift || exercise);
  const pick = (m: Enums<'goal_metric'>) => { setMetric(m); setStart(undefined); };
  const found = library.data?.filter((e) => e.unit === 'reps' && e.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) ?? [];

  return (
    <Sheet open onClose={onClose} title="Новая цель">
      <Chips options={METRICS} selected={[metric]} onToggle={pick} />
      {lift && exercise ? <Item title={exercise.name} note="Нажмите, чтобы выбрать другое" onPress={() => { setExercise(undefined); setStart(undefined); }} /> : null}
      {lift && !exercise ? (
        <>
          <SearchField value={q} onChangeText={setQ} placeholder="Найти упражнение" />
          {found.map((e) => <Item key={e.id} title={e.name} onPress={() => setExercise(e)} />)}
        </>
      ) : null}
      <Row style={{ alignItems: 'flex-start' }}>
        <Fill><Field label="Сейчас" value={startText} onChangeText={setStart} keyboardType="decimal-pad" /></Fill>
        <Fill><Field label="Цель" value={target} onChangeText={setTarget} keyboardType="decimal-pad" error={to !== null && to === from ? 'Равна старту' : null} /></Fill>
      </Row>
      <Field label="Срок, по желанию" value={until} onChangeText={setUntil} placeholder="ДД.ММ.ГГГГ" keyboardType="numbers-and-punctuation"
        error={dateOk ? null : 'Будущая дата в формате 31.12.2027'} />
      <ErrorNote error={add.error} />
      <Button kind="lime" title="Сохранить цель" disabled={!ready} busy={add.isPending}
        onPress={() => add.mutate({
          athlete_id: athlete, metric, exercise_id: lift ? exercise!.id : null, name: lift ? exercise!.name : METRICS.find(([k]) => k === metric)![1],
          start_value: from!, target_value: to!, deadline,
        }, { onSuccess: onClose })} />
    </Sheet>
  );
}

// ---------- дневные нормы ----------

export function TargetsCard({ athlete }: { athlete: string }) {
  const query = useQuery(targetsQuery(athlete));
  if (query.data === undefined) return <Loaded query={query}>{() => null}</Loaded>;
  return <TargetsForm athlete={athlete} saved={query.data} />;
}

const TARGETS = [
  ['kcal', 'Калории, ккал', 500, 10000], ['protein', 'Белки, г', 0, 1000], ['fat', 'Жиры, г', 0, 1000],
  ['carbs', 'Углеводы, г', 0, 2000], ['water_ml', 'Вода, мл', 0, 20000], ['steps', 'Шаги', 0, 100000],
] as const;

function TargetsForm({ athlete, saved }: { athlete: string; saved: Tables<'daily_targets'> | null }) {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(TARGETS.map(([key]) =>
    [key, String(saved?.[key] ?? { water_ml: 2500, steps: STEPS_GOAL }[key as string] ?? '')])));
  const save = useAction(saveTargets);
  const value = Object.fromEntries(TARGETS.map(([key]) => [key, parseNum(f[key])])) as Record<(typeof TARGETS)[number][0], number | null>;
  const bad = (key: (typeof TARGETS)[number][0], min: number, max: number) => {
    const n = value[key];
    // Вода и шаги обязательны, остальное можно не задавать.
    if (n === null) return key === 'water_ml' || key === 'steps' ? 'Укажите число' : null;
    return Number.isInteger(n) && n >= min && n <= max ? null : `От ${num(min)} до ${num(max)}`;
  };
  const ready = TARGETS.every(([key, , min, max]) => !bad(key, min, max));
  return (
    <Card style={{ gap: 12 }}>
      <Text v="heading">Дневные нормы</Text>
      <View style={s.pairs}>
        {TARGETS.map(([key, label, min, max]) => (
          <View key={key} style={s.pair}>
            <Field label={label} value={f[key]} onChangeText={(v) => { save.reset(); setF((x) => ({ ...x, [key]: v })); }} keyboardType="number-pad" error={bad(key, min, max)} />
          </View>
        ))}
      </View>
      <ErrorNote error={save.error} />
      <Button small title={save.isSuccess ? 'Сохранено' : 'Сохранить нормы'} disabled={!ready} busy={save.isPending}
        onPress={() => save.mutate({ athlete_id: athlete, ...value, water_ml: value.water_ml!, steps: value.steps! })} />
    </Card>
  );
}

// ---------- достижения ----------

const LEVELS = ['Новичок', 'Новичок', 'Любитель', 'Любитель', 'Атлет', 'Атлет', 'Атлет', 'Профи', 'Профи', 'Профи', 'Легенда'];
const LEVEL_XP = 400;

export function AchievementsPanel({ athlete }: { athlete: string }) {
  const stats = useQuery(statsQuery(athlete));
  const records = useQuery(recordsQuery(athlete));
  const weights = useQuery(weightsQuery(athlete));
  if (!stats.data || !records.data || !weights.data) {
    return <Loaded query={{ data: undefined, error: stats.error ?? records.error ?? weights.error, refetch: () => { stats.refetch(); records.refetch(); weights.refetch(); } }}>{() => null}</Loaded>;
  }
  const st = stats.data;
  // Рекорд: каждый раз, когда вес стал больше всех прежних.
  const beaten = records.data.reduce((n, r) => {
    let top = r.history[0];
    for (const v of r.history) if (v > top) { top = v; n += 1; }
    return n;
  }, 0);
  // Опыт считаем по лучшей серии: пропуск не отнимает уровень и награду.
  const xp = st.done * 120 + beaten * 300 + st.best_streak * 40;
  const level = Math.floor(xp / LEVEL_XP) + 1;
  const left = LEVEL_XP - (xp % LEVEL_XP);
  const all = st.done + st.missed;
  const w = weights.data;

  const badges: [LucideIcon, string, string, boolean][] = [
    [Footprints, 'Первая тренировка', 'Начало пути', st.done >= 1],
    [Flame, 'Серия из 5', `${Math.min(5, st.best_streak)} из 5 подряд`, st.best_streak >= 5],
    [Dumbbell, '10 тренировок', `${Math.min(10, st.done)} из 10`, st.done >= 10],
    [Medal, '25 тренировок', `${Math.min(25, st.done)} из 25`, st.done >= 25],
    [Trophy, 'Новый рекорд', 'Побит личный рекорд', beaten > 0],
    [Weight, '10 тонн за раз', 'Объём одной тренировки', st.best_volume >= 10000],
    [Zap, '10 000 шагов', 'За один день', st.best_steps >= 10000],
    [Beef, 'Норма белка', 'Выполнена за день', st.protein_days > 0],
    [Droplet, 'Водный баланс', '3 литра за день', st.best_water >= 3000],
    [TrendingUp, 'Вес под контролем', `${Math.min(10, w.length)} из 10 записей`, w.length >= 10],
    [CalendarCheck, 'Без пропусков', '12 тренировок и 100% плана', st.missed === 0 && st.done >= 12],
    [Star, 'Уровень 10', 'Опыт спортсмена', level >= 10],
  ];

  return (
    <>
      <Card tint={color.dark} style={{ gap: 12 }}>
        <Row>
          <View style={s.level}><Text v="title" style={{ fontSize: 24, lineHeight: 30 }}>{level}</Text></View>
          <Fill><Text v="note" tint="#b5b9ad">Уровень {level} · {LEVELS[Math.min(10, level)]}</Text><Text v="heading" tint="#ffffff">{num(xp)} очков</Text></Fill>
        </Row>
        <Meter part={1 - left / LEVEL_XP} tint={color.lime} track="#2c2d2a" label="До следующего уровня" />
        <Text v="note" tint="#b5b9ad">До уровня {level + 1}: {plural(left, 'очко', 'очка', 'очков')}</Text>
      </Card>
      <Row>
        <Card style={s.half}><Badge icon={Flame} tint={color.amberSoft} ink={color.amber} /><Text v="title">{st.streak}</Text><Text v="note">тренировок подряд</Text></Card>
        <Card style={s.half}><Badge icon={CheckCheck} tint={color.lime} /><Text v="title">{all ? Math.round((st.done / all) * 100) : 0}%</Text><Text v="note">плана выполнено</Text></Card>
      </Row>
      <Text v="heading" style={{ marginTop: 6 }}>Награды: {badges.filter((b) => b[3]).length} из {badges.length}</Text>
      <View style={s.badges}>
        {badges.map(([icon, title, note, on]) => (
          <View key={title} accessible accessibilityLabel={`${title}: ${on ? 'получена' : 'ещё не получена'}. ${note}`} style={[s.badge, !on && { backgroundColor: '#eceee6' }]}>
            <Badge icon={on ? icon : Lock} tint={on ? color.lime : '#dfe1d8'} ink={on ? color.ink : color.mute} />
            <Text v="strong" style={{ fontSize: 13, lineHeight: 17, textAlign: 'center' }} tint={on ? color.ink : color.mute}>{title}</Text>
            <Text v="note" style={{ fontSize: 12, lineHeight: 15, textAlign: 'center' }}>{note}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  half: { flex: 1, gap: 4 },
  level: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.lime, alignItems: 'center', justifyContent: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { flexGrow: 1, flexBasis: '30%', backgroundColor: color.card, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pair: { flexGrow: 1, flexBasis: '45%' },
});

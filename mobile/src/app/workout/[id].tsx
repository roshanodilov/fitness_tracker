import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, Check, Lightbulb, Play, Trophy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAction } from '@/data/queries';
import {
  bestsQuery, deleteWorkout, finishWorkout, moveWorkout, startWorkout, useLogSet, type Workout, type WorkoutExercise, workoutQuery, type WorkoutSet,
} from '@/data/training';
import { dayLabel, duration, phaseOf, PHASES, showTime, today } from '@/lib/calendar';
import { num, parseNum, plural } from '@/lib/format';
import { UNITS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { openUrl } from '@/lib/telegram';
import { ConfirmSheet, MoveRequestSheet } from '@/ui/ConfirmSheets';
import { Button, Card, Empty, ErrorNote, Fill, Header, IconButton, Loaded, Row, Screen, Sheet, Tag, Text } from '@/ui/kit';
import { MonthGrid } from '@/ui/MonthGrid';
import { color, font } from '@/ui/theme';

const REST_SECONDS = 90;

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  // Тренер видит подходы по мере того, как спортсмен их отмечает.
  const query = useQuery({
    ...workoutQuery(id),
    refetchInterval: ({ state }) => (me.role === 'coach' && state.data?.status === 'in_progress' ? 10_000 : false),
  });
  if (!query.data) return <Screen><Header title="Тренировка" /><Loaded query={query}>{() => <Empty>Тренировка удалена или недоступна</Empty>}</Loaded></Screen>;
  const w = query.data;
  if (w.status === 'done') return <Summary w={w} />;
  if (w.status === 'in_progress') return <Live w={w} mine={me.id === w.athlete_id} />;
  return <Preview w={w} mine={me.id === w.athlete_id} />;
}

const allSets = (w: Workout) => w.exercises.flatMap((e) => e.sets);
const target = (e: WorkoutExercise) => {
  const s = e.sets[0];
  if (!s) return '';
  return `${e.sets.length} × ${s.target_reps}${e.unit === 'seconds' ? ' сек' : ''}${s.target_weight ? ` · ${num(s.target_weight)} кг` : ''}`;
};

// ---------- до начала ----------

function Preview({ w, mine }: { w: Workout; mine: boolean }) {
  const [sheet, setSheet] = useState<'confirm' | 'askMove' | 'move' | 'delete' | null>(null);
  const [tech, setTech] = useState<WorkoutExercise>();
  const start = useAction(startWorkout);
  const phase = phaseOf(w);
  const isToday = w.day === today();
  const close = () => setSheet(null);

  return (
    <Screen>
      <Header title={mine ? undefined : w.athlete?.full_name} right={<Tag tone={PHASES[phase].tone}>{PHASES[phase].label}</Tag>} />
      <Card tint={color.dark} style={{ gap: 4, paddingVertical: 22 }}>
        <Text v="note" tint="#b5b9ad">{[dayLabel(w.day), showTime(w.arrival_time)].filter(Boolean).join(' · ')}</Text>
        <Text v="title" tint="#ffffff">{w.title}</Text>
        <Text v="note" tint="#b5b9ad">{plural(w.exercises.length, 'упражнение', 'упражнения', 'упражнений')} · {plural(allSets(w).length, 'подход', 'подхода', 'подходов')}</Text>
      </Card>
      {w.move_note ? <Card tint={color.amberSoft}><Text tint={color.amber}>Просьба о переносе: {w.move_note}</Text></Card> : null}
      <CoachNote w={w} />
      {w.exercises.map((e, i) => (
        <Card key={e.id} style={{ paddingVertical: 12 }}>
          <Row>
            <Fill><Text v="strong">{i + 1}. {e.name}</Text><Text v="note">{target(e)}</Text></Fill>
            <IconButton icon={Lightbulb} tint={color.limeSoft} label={`Техника: ${e.name}`} onPress={() => setTech(e)} />
          </Row>
        </Card>
      ))}
      <ErrorNote error={start.error} />
      {mine && phase !== 'missed' ? (
        <>
          {isToday ? <Button icon={Play} title="Начать тренировку" busy={start.isPending} onPress={() => start.mutate(w.id)} /> : null}
          <Row style={{ gap: 8 }}>
            <Button small kind={phase === 'pending' ? 'lime' : 'soft'} title={phase === 'confirmed' ? 'Изменить время' : 'Подтвердить'} style={{ flex: 1 }} onPress={() => setSheet('confirm')} />
            {phase === 'move_requested' ? null : <Button small kind="soft" title="Перенести" style={{ flex: 1 }} onPress={() => setSheet('askMove')} />}
          </Row>
        </>
      ) : null}
      {mine ? null : (
        <>
          {phase === 'missed' ? null : <Button title="Изменить программу дня" onPress={() => router.push({ pathname: '/workout-edit/[id]', params: { id: w.id } })} />}
          <Row style={{ gap: 8 }}>
            <Button small kind="soft" title="Перенести" style={{ flex: 1 }} onPress={() => setSheet('move')} />
            <Button small kind="danger" title="Удалить" style={{ flex: 1 }} onPress={() => setSheet('delete')} />
          </Row>
        </>
      )}
      {sheet === 'confirm' ? <ConfirmSheet ids={[w.id]} onClose={close} /> : null}
      {sheet === 'askMove' ? <MoveRequestSheet id={w.id} onClose={close} /> : null}
      {sheet === 'move' ? <MoveSheet w={w} onClose={close} /> : null}
      {sheet === 'delete' ? <DeleteSheet w={w} onClose={close} /> : null}
      <TechSheet exercise={tech} onClose={() => setTech(undefined)} />
    </Screen>
  );
}

function CoachNote({ w }: { w: Workout }) {
  if (!w.coach_note) return null;
  return <Card tint={color.limeSoft}><Text v="note" tint={color.limeInk}>Комментарий тренера</Text><Text>{w.coach_note}</Text></Card>;
}

function MoveSheet({ w, onClose }: { w: Workout; onClose: () => void }) {
  const [day, setDay] = useState(w.day < today() ? today() : w.day);
  const [month, setMonth] = useState(day.slice(0, 7));
  const move = useAction(moveWorkout);
  return (
    <Sheet open onClose={onClose} title="Перенести тренировку" note="Спортсмен подтвердит новый день">
      <MonthGrid month={month} onMonth={setMonth} selected={day} onSelect={setDay} />
      <ErrorNote error={move.error} />
      <Button title={`Перенести: ${dayLabel(day).toLowerCase()}`} disabled={day < today() || day === w.day} busy={move.isPending}
        onPress={() => move.mutate({ id: w.id, day }, { onSuccess: onClose })} />
    </Sheet>
  );
}

function DeleteSheet({ w, onClose }: { w: Workout; onClose: () => void }) {
  const remove = useAction(async (id: string) => {
    await deleteWorkout(id);
    onClose();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  });
  return (
    <Sheet open onClose={onClose} title="Удалить тренировку?" note={`${w.title}, ${dayLabel(w.day).toLowerCase()}`}>
      <Text>Она исчезнет и из календаря спортсмена.</Text>
      <ErrorNote error={remove.error} />
      <Button kind="danger" title="Удалить" busy={remove.isPending} onPress={() => remove.mutate(w.id)} />
      <Button kind="soft" title="Оставить" onPress={onClose} />
    </Sheet>
  );
}

function TechSheet({ exercise: e, onClose }: { exercise?: WorkoutExercise; onClose: () => void }) {
  if (!e) return null;
  const empty = !e.technique.length && !e.mistakes.length && !e.breathing && !e.video_url;
  return (
    <Sheet open onClose={onClose} title={e.name}>
      {empty ? <Text v="note">Подсказок для этого упражнения пока нет</Text> : null}
      {e.technique.length ? (
        <Card tint={color.limeSoft} style={{ gap: 8 }}>
          <Text v="heading">Техника</Text>
          {e.technique.map((t, i) => <Text key={i}>{i + 1}. {t}</Text>)}
        </Card>
      ) : null}
      {e.mistakes.length ? (
        <Card tint={color.redSoft} style={{ gap: 8 }}>
          <Text v="heading">Частые ошибки</Text>
          {e.mistakes.map((t, i) => <Text key={i}>• {t}</Text>)}
        </Card>
      ) : null}
      {e.breathing ? <Card tint={color.bg}><Text v="note">Дыхание</Text><Text>{e.breathing}</Text></Card> : null}
      {e.video_url ? <Button icon={Play} title="Смотреть видео" onPress={() => openUrl(e.video_url)} /> : null}
    </Sheet>
  );
}

// ---------- во время тренировки ----------

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Live({ w, mine }: { w: Workout; mine: boolean }) {
  const [rest, setRest] = useState<number | null>(null);
  const [tech, setTech] = useState<WorkoutExercise>();
  const [finishing, setFinishing] = useState(false);
  const bests = useQuery(bestsQuery(w.id));
  const log = useLogSet(w.id);
  const finish = useAction(finishWorkout);
  const sets = allSets(w);
  const done = sets.filter((s) => s.done_at).length;

  return (
    <Screen footer={mine ? (
      <>
        <ErrorNote error={log.error} />
        {rest ? <Rest until={rest} onChange={setRest} /> : null}
        <Button title="Завершить тренировку" onPress={() => setFinishing(true)} disabled={!done} />
      </>
    ) : null}>
      <Header title={mine ? w.title : w.athlete?.full_name} right={<Elapsed since={w.started_at} />} />
      <View accessible accessibilityLabel={`Сделано ${done} из ${sets.length} подходов`} style={{ gap: 6 }}>
        <View style={s.bar}><View style={[s.fill, { width: `${sets.length ? (done / sets.length) * 100 : 0}%` }]} /></View>
        <Text v="note">Сделано {done} из {plural(sets.length, 'подхода', 'подходов', 'подходов')}</Text>
      </View>
      <CoachNote w={w} />
      {w.exercises.map((e) => {
        const best = e.exercise_id ? bests.data?.[e.exercise_id] : undefined;
        return (
          <Card key={e.id} style={{ gap: 8 }}>
            <Row>
              <Fill><Text v="strong" style={{ fontSize: 16 }}>{e.name}</Text><Text v="note">{target(e)}{best ? ` · рекорд ${num(best)} кг` : ''}</Text></Fill>
              <IconButton icon={Lightbulb} tint={color.limeSoft} label={`Техника: ${e.name}`} onPress={() => setTech(e)} />
            </Row>
            <Row style={{ gap: 8, paddingHorizontal: 8 }}>
              <Text v="note" style={{ width: 22 }}>№</Text>
              <Text v="note" style={s.column}>кг</Text>
              <Text v="note" style={s.column}>{UNITS[e.unit].toLowerCase()}</Text>
              <View style={{ width: 44 }} />
            </Row>
            {e.sets.map((x, i) => (
              <SetRow key={x.id} set={x} n={i + 1} name={e.name} editable={mine}
                onLog={(v) => {
                  log.mutate({ id: x.id, ...v });
                  if (v.done && !x.done_at && done + 1 < sets.length) setRest(Date.now() + REST_SECONDS * 1000);
                }} />
            ))}
          </Card>
        );
      })}
      <TechSheet exercise={tech} onClose={() => setTech(undefined)} />
      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Завершить тренировку?">
        <Text>{done < sets.length ? `Не отмечено подходов: ${sets.length - done}. После завершения их уже не отметить.` : 'Все подходы сделаны. Отличная работа!'}</Text>
        <ErrorNote error={finish.error} />
        <Button kind="lime" title="Завершить" busy={finish.isPending || log.isPending} onPress={() => finish.mutate(w.id)} />
        <Button kind="soft" title="Продолжить" onPress={() => setFinishing(false)} />
      </Sheet>
    </Screen>
  );
}

function Elapsed({ since }: { since: string | null }) {
  const now = useNow();
  return <Text v="strong">{duration((now - new Date(since ?? now).getTime()) / 1000)}</Text>;
}

function Rest({ until, onChange }: { until: number; onChange: (until: number | null) => void }) {
  const left = Math.round((until - useNow()) / 1000);
  const over = left <= 0;
  return (
    <Card tint={color.lime} style={{ paddingVertical: 8, borderRadius: 30 }}>
      <Row style={{ gap: 8 }}>
        <Fill><Text v="strong">{over ? 'Отдых окончен' : `Отдых ${duration(left)}`}</Text></Fill>
        {over ? null : <Button small title="+30 с" onPress={() => onChange(until + 30_000)} />}
        <Button small kind="soft" title={over ? 'Скрыть' : 'Дальше'} onPress={() => onChange(null)} />
      </Row>
    </Card>
  );
}

function SetRow({ set, n, name, editable, onLog }: {
  set: WorkoutSet;
  n: number;
  name: string;
  editable: boolean;
  onLog: (v: { done: boolean; reps: number; weight: number }) => void;
}) {
  const saved = { weight: num(set.weight ?? set.target_weight), reps: num(set.reps ?? set.target_reps) };
  // Пока спортсмен печатает, показываем его ввод. У тренера ввода нет, он видит сохранённое.
  const [typed, setTyped] = useState<Partial<typeof saved>>({});
  const text = { ...saved, ...typed };
  const weight = parseNum(text.weight) ?? 0;
  const reps = parseNum(text.reps);
  const bad = { weight: !(weight >= 0 && weight <= 1000), reps: reps === null || !Number.isInteger(reps) || reps > 3600 };
  const valid = !bad.weight && !bad.reps;
  const on = Boolean(set.done_at);

  const commit = (done: boolean) => {
    if (valid) onLog({ done, reps: reps!, weight });
  };
  // Поправили уже отмеченный подход: сохраняем, когда вышли из поля.
  const onBlur = () => {
    if (on && valid && (weight !== set.weight || reps !== set.reps)) commit(true);
  };
  return (
    <Row style={[s.set, on && { backgroundColor: color.limeSoft }]}>
      <Text v="strong" style={{ width: 22, textAlign: 'center' }}>{n}</Text>
      {(['weight', 'reps'] as const).map((key) => (
        <TextInput
          key={key}
          accessibilityLabel={`${key === 'weight' ? 'Вес' : 'Повторы'}, подход ${n}, ${name}`}
          value={text[key]}
          onChangeText={(value) => setTyped((t) => ({ ...t, [key]: value }))}
          onBlur={onBlur}
          editable={editable}
          selectTextOnFocus
          keyboardType={key === 'weight' ? 'decimal-pad' : 'number-pad'}
          style={[s.input, on && { backgroundColor: color.card }, bad[key] && { borderColor: color.red }]}
        />
      ))}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on, disabled: !editable }}
        accessibilityLabel={`Подход ${n}, ${name}`}
        disabled={!editable || !valid}
        onPress={() => commit(!on)}
        style={[s.check, on && { backgroundColor: color.ink }, !valid && { opacity: 0.4 }]}>
        <Check size={20} color={on ? color.lime : color.mute} />
      </Pressable>
    </Row>
  );
}

// ---------- итоги ----------

function Summary({ w }: { w: Workout }) {
  const bests = useQuery(bestsQuery(w.id));
  const sets = allSets(w);
  const done = sets.filter((x) => x.done_at);
  // Секунды в объём не идут: это не поднятый вес.
  const volume = w.exercises.filter((e) => e.unit === 'reps').flatMap((e) => e.sets).reduce((sum, x) => sum + (x.done_at ? (x.weight ?? 0) * (x.reps ?? 0) : 0), 0);
  const seconds = (new Date(w.finished_at ?? 0).getTime() - new Date(w.started_at ?? 0).getTime()) / 1000;
  const top = w.exercises.flatMap((e) => {
    const made = e.sets.filter((x) => x.done_at && x.reps);
    if (!made.length) return [];
    const lead = made.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) || (b.weight === a.weight && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a));
    const before = e.exercise_id ? bests.data?.[e.exercise_id] : undefined;
    // Первый раз с упражнением рекордом не считаем: сравнивать не с чем.
    return [{ e, lead, before, record: before !== undefined && (lead.weight ?? 0) > before }];
  });
  const records = top.filter((t) => t.record);
  const facts = [
    ['Время', duration(seconds)], ['Объём', `${num(volume)} кг`],
    ['Подходы', `${done.length} из ${sets.length}`], ['Новые рекорды', String(records.length)],
  ];

  return (
    <Screen dark footer={<Button kind="lime" title="Готово" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      <View style={s.medal}><Check size={34} color={color.ink} /></View>
      <View>
        <Text v="title" tint="#ffffff">Тренировка завершена</Text>
        <Text v="note" tint="#b5b9ad">{[w.title, dayLabel(w.day)].join(' · ')}</Text>
      </View>
      {records.map(({ e, lead, before }) => (
        <Card key={e.id} tint="#c93a1c" style={{ gap: 2, paddingVertical: 22 }}>
          <Row style={{ gap: 8 }}><Trophy size={18} color="#ffffff" /><Text tint="#ffffff">Новый личный рекорд</Text></Row>
          <Text v="heading" tint="#ffffff">{e.name}</Text>
          <Text tint="#ffffff" style={{ fontFamily: font.bold, fontSize: 60, lineHeight: 68, letterSpacing: -2 }}>{num(lead.weight ?? 0)} кг</Text>
          <Row style={{ gap: 4 }}><ArrowUp size={16} color="#ffffff" /><Text tint="#ffffff">+{num((lead.weight ?? 0) - (before ?? 0))} кг к прошлому рекорду</Text></Row>
        </Card>
      ))}
      <View style={s.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={s.fact}><Text v="note" tint="#a4a89c">{label}</Text><Text v="title" tint="#ffffff" style={{ fontSize: 24, lineHeight: 30 }}>{value}</Text></View>
        ))}
      </View>
      {top.length ? <Text v="heading" tint="#ffffff" style={{ marginTop: 6 }}>Лучшие подходы</Text> : null}
      {top.map(({ e, lead, record }) => (
        <Row key={e.id} style={s.best}>
          <Fill><Text v="strong" tint="#ffffff">{e.name}</Text></Fill>
          <Text tint="#d2d5cb">{lead.weight ? `${num(lead.weight)} кг × ` : ''}{lead.reps}{e.unit === 'seconds' ? ' сек' : ''}</Text>
          {record ? <Tag tone="bad">Рекорд</Tag> : null}
        </Row>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  bar: { height: 10, borderRadius: 5, backgroundColor: color.line, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: '#8fb300' },
  column: { flex: 1, textAlign: 'center' },
  set: { gap: 8, borderRadius: 16, padding: 6, paddingLeft: 8 },
  input: { flex: 1, minWidth: 0, height: 44, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', backgroundColor: color.bg, textAlign: 'center', fontFamily: font.semibold, fontSize: 16, color: color.ink },
  check: { width: 44, height: 44, borderRadius: 14, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  medal: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.lime, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fact: { flexGrow: 1, flexBasis: '45%', backgroundColor: '#1f201e', borderRadius: 22, padding: 14 },
  best: { backgroundColor: '#1f201e', borderRadius: 18, padding: 14 },
});

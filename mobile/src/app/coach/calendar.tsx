import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, ChevronRight, Plus, Users } from 'lucide-react-native';
import { useState } from 'react';

import { athletesQuery, useAction } from '@/data/queries';
import { assignWorkouts, programsQuery, workoutsQuery } from '@/data/training';
import { addDays, dayLabel, monthDays, type Phase, phaseOf, PHASES, showTime, today } from '@/lib/calendar';
import { plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Badge, Button, Card, Chips, Empty, ErrorNote, Field, Item, Loaded, Screen, SearchField, Sheet, Tag, Text, Title } from '@/ui/kit';
import { MonthGrid } from '@/ui/MonthGrid';
import { color } from '@/ui/theme';

export default function Calendar() {
  const me = useMe();
  const { athlete = '' } = useLocalSearchParams<{ athlete?: string }>();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [day, setDay] = useState(today);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');

  const days = monthDays(month);
  const athletes = useQuery(athletesQuery(me.id));
  const workouts = useQuery(workoutsQuery({ role: 'coach', id: me.id }, days[0], days[days.length - 1]));
  const chosen = athletes.data?.find((a) => a.athlete_id === athlete);
  const shown = (workouts.data ?? []).filter((w) => !chosen || w.athlete_id === chosen.athlete_id);
  const list = shown.filter((w) => w.day === day);

  const phases: Record<string, Phase> = {};
  const counts: Record<string, number> = {};
  for (const w of shown) {
    phases[w.day] = phaseOf(w);
    counts[w.day] = (counts[w.day] ?? 0) + 1;
  }

  return (
    <Screen nav onRefresh={workouts.refetch} refreshing={workouts.isRefetching}>
      <Title>Календарь</Title>
      <Item
        left={chosen ? <Avatar name={chosen.name} /> : <Badge icon={Users} />}
        title={chosen?.name ?? 'Все ученики'}
        note={chosen ? 'Нажмите, чтобы выбрать другого' : `${plural(athletes.data?.length ?? 0, 'человек', 'человека', 'человек')} · нажмите, чтобы выбрать одного`}
        right={<ChevronDown size={20} color={color.mute} />}
        onPress={() => setPicking(true)}
      />
      <ErrorNote error={workouts.error ?? athletes.error} />
      <MonthGrid month={month} onMonth={setMonth} selected={day} onSelect={(d) => { setDay(d); setNotice(''); }}
        {...(chosen ? { phases } : { counts })} />
      <Text v="heading" style={{ marginTop: 6 }}>{dayLabel(day)}</Text>
      {notice ? <Card tint={color.limeSoft}><Text tint={color.limeInk}>{notice}</Text></Card> : null}
      {list.map((w) => {
        const phase = phaseOf(w);
        const note = [chosen ? null : w.title, w.arrival_time && phase === 'confirmed' ? `придёт в ${showTime(w.arrival_time)}` : null, phase === 'move_requested' ? w.move_note : null];
        return (
          <Item key={w.id} left={<Avatar name={w.athlete?.full_name ?? ''} />}
            title={chosen ? w.title : (w.athlete?.full_name ?? '')} note={note.filter(Boolean).join(' · ') || undefined}
            right={<Tag tone={PHASES[phase].tone}>{phase === 'pending' ? 'Ждём' : PHASES[phase].label}</Tag>}
            onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })} />
        );
      })}
      {workouts.data && !list.length ? <Empty>Тренировок нет</Empty> : null}
      {day >= today() && athletes.data?.length && !(chosen && list.length) ? (
        <Button kind="lime" icon={Plus} title="Добавить тренировку" onPress={() => setAdding(true)} />
      ) : null}

      <AthletePicker open={picking} onClose={() => setPicking(false)} all
        onPick={(id) => { router.setParams({ athlete: id }); setPicking(false); setNotice(''); }} />
      {adding ? (
        <Assign day={day} athlete={chosen?.athlete_id} onClose={() => setAdding(false)}
          onDone={(text) => { setAdding(false); setNotice(text); }} />
      ) : null}
    </Screen>
  );
}

function AthletePicker({ open, onClose, onPick, all }: { open: boolean; onClose: () => void; onPick: (id: string) => void; all?: boolean }) {
  return (
    <Sheet open={open} onClose={onClose} title="Выберите ученика">
      <AthleteList onPick={onPick} all={all} />
    </Sheet>
  );
}

function AthleteList({ onPick, all }: { onPick: (id: string) => void; all?: boolean }) {
  const athletes = useQuery(athletesQuery(useMe().id));
  const [q, setQ] = useState('');
  const list = (athletes.data ?? []).filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <SearchField value={q} onChangeText={setQ} placeholder="Имя ученика" />
      {all && !q ? <Item left={<Badge icon={Users} tint={color.lime} />} title="Все ученики" onPress={() => onPick('')} /> : null}
      {list.map((a) => (
        <Item key={a.id} left={<Avatar name={a.name} />} title={a.name} right={<ChevronRight size={20} color={color.mute} />} onPress={() => onPick(a.athlete_id)} />
      ))}
      {athletes.data && !list.length ? <Empty>Никого не нашли</Empty> : null}
    </>
  );
}

const REPEATS = [['1', 'Один раз'], ['4', '4 недели'], ['8', '8 недель'], ['12', '12 недель']] as const;

function Assign({ day, athlete, onClose, onDone }: { day: string; athlete?: string; onClose: () => void; onDone: (notice: string) => void }) {
  const me = useMe();
  const programs = useQuery(programsQuery(me.id));
  const athletes = useQuery(athletesQuery(me.id));
  const [who, setWho] = useState(athlete);
  const [program, setProgram] = useState<string>();
  const [weeks, setWeeks] = useState<(typeof REPEATS)[number][0]>('1');
  const [note, setNote] = useState('');
  const assign = useAction(assignWorkouts);
  const name = athletes.data?.find((a) => a.athlete_id === who)?.name;

  if (!who) return <Sheet open onClose={onClose} title="Кому назначить?" note={dayLabel(day)}><AthleteList onPick={setWho} /></Sheet>;

  const days = Array.from({ length: Number(weeks) }, (_, i) => addDays(day, i * 7));
  const submit = () => assign.mutate({ athlete: who, program: program!, days, note }, {
    onSuccess: (added) => {
      const n = Number(added);
      const skipped = days.length - n;
      const text = `Добавлено: ${plural(n, 'тренировка', 'тренировки', 'тренировок')}. Ждём подтверждения`;
      onDone(skipped ? `${n ? text : 'Ничего не добавлено'}. Пропущено занятых дней: ${skipped}` : text);
    },
  });
  return (
    <Sheet open onClose={onClose} title="Добавить тренировку" note={`${name ?? ''} · ${dayLabel(day)}`}>
      <Loaded query={programs}>
        {(list) => list.length ? (
          <>
            <Text v="note">Программа</Text>
            <Chips options={list.map((p) => [p.id, p.name] as const)} selected={program ? [program] : []} onToggle={setProgram} />
            <Text v="note">Повторять каждую неделю</Text>
            <Chips options={REPEATS} selected={[weeks]} onToggle={setWeeks} />
            <Field label="Комментарий спортсмену, по желанию" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Например, первые 2 подхода разминочные" />
            <ErrorNote error={assign.error} />
            <Button kind="lime" title="Назначить" onPress={submit} busy={assign.isPending} disabled={!program} />
          </>
        ) : (
          <>
            <Text>Сначала соберите программу: из неё берутся упражнения, подходы и веса.</Text>
            <Button title="Создать программу" onPress={() => { onClose(); router.push({ pathname: '/program/[id]', params: { id: 'new' } }); }} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

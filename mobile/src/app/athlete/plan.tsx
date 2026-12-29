import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';

import { workoutsQuery } from '@/data/training';
import { addDays, dayLabel, monthDays, type Phase, phaseOf, PHASES, showTime, today } from '@/lib/calendar';
import { plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import { ConfirmSheet, MoveRequestSheet } from '@/ui/ConfirmSheets';
import { Button, Card, Empty, ErrorNote, Item, Row, Screen, Tag, Text, Title } from '@/ui/kit';
import { MonthGrid } from '@/ui/MonthGrid';
import { color } from '@/ui/theme';

export default function Plan() {
  const me = useMe();
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const [day, setDay] = useState(now);
  const [confirming, setConfirming] = useState<string[]>([]);
  const [moving, setMoving] = useState<string>();
  const side = { role: 'athlete', id: me.id } as const;
  const days = monthDays(month);
  const workouts = useQuery(workoutsQuery(side, days[0], days[days.length - 1]));
  const ahead = useQuery(workoutsQuery(side, now, addDays(now, 120)));

  const phases: Record<string, Phase> = {};
  for (const w of workouts.data ?? []) phases[w.day] = phaseOf(w);
  const list = (workouts.data ?? []).filter((w) => w.day === day);
  const pending = (ahead.data ?? []).filter((w) => w.status === 'pending');
  const next = (ahead.data ?? []).filter((w) => w.day > now).slice(0, 5);
  const open = (id: string) => router.push({ pathname: '/workout/[id]', params: { id } });

  return (
    <Screen nav onRefresh={() => { workouts.refetch(); ahead.refetch(); }} refreshing={workouts.isRefetching}>
      <Title note="График составляет тренер, вы подтверждаете">План тренировок</Title>
      <ErrorNote error={workouts.error ?? ahead.error} />
      {pending.length ? (
        <Card tint={color.dark} style={{ gap: 14 }}>
          <Text v="strong" tint="#ffffff" style={{ fontSize: 17 }}>Ждут подтверждения: {plural(pending.length, 'тренировка', 'тренировки', 'тренировок')}</Text>
          <Button kind="lime" title={pending.length > 1 ? 'Подтвердить все' : 'Подтвердить'} onPress={() => setConfirming(pending.map((w) => w.id))} />
        </Card>
      ) : null}
      <MonthGrid month={month} onMonth={setMonth} selected={day} onSelect={setDay} phases={phases} />
      <Text v="heading" style={{ marginTop: 6 }}>{dayLabel(day)}</Text>
      {list.map((w) => {
        const phase = phaseOf(w);
        return (
          <Card key={w.id} style={{ gap: 12 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Tag tone={PHASES[phase].tone}>{PHASES[phase].label}</Tag>
              {w.arrival_time ? <Text v="note">Приду в {showTime(w.arrival_time)}</Text> : null}
            </Row>
            <Text v="heading" style={{ fontSize: 20 }}>{w.title}</Text>
            {phase === 'move_requested' ? <Text v="note">Запрос отправлен. Тренер выберет новый день.</Text> : null}
            <Button title={phase === 'in_progress' ? 'Продолжить тренировку' : 'Открыть'} onPress={() => open(w.id)} />
            {phase === 'pending' || phase === 'confirmed' ? (
              <Row style={{ gap: 8 }}>
                <Button small kind={phase === 'pending' ? 'lime' : 'soft'} title={phase === 'pending' ? 'Подтвердить' : 'Изменить время'} style={{ flex: 1 }} onPress={() => setConfirming([w.id])} />
                <Button small kind="soft" title="Перенести" style={{ flex: 1 }} onPress={() => setMoving(w.id)} />
              </Row>
            ) : null}
          </Card>
        );
      })}
      {workouts.data && !list.length ? <Empty>Тренировок нет, день отдыха</Empty> : null}
      {next.length ? <Text v="heading" style={{ marginTop: 6 }}>Ближайшие</Text> : null}
      {next.map((w) => (
        <Item key={w.id} title={w.title} note={[dayLabel(w.day), showTime(w.arrival_time)].filter(Boolean).join(' · ')}
          right={<Row style={{ gap: 6 }}><Tag tone={PHASES[w.status].tone}>{w.status === 'pending' ? 'Ждёт ответа' : PHASES[w.status].label}</Tag><ChevronRight size={20} color={color.mute} /></Row>}
          onPress={() => open(w.id)} />
      ))}
      {confirming.length ? <ConfirmSheet ids={confirming} onClose={() => setConfirming([])} /> : null}
      {moving ? <MoveRequestSheet id={moving} onClose={() => setMoving(undefined)} /> : null}
    </Screen>
  );
}

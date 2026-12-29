import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, ClipboardList, MessageCircle, UserPlus, Wallet } from 'lucide-react-native';
import { useState } from 'react';

import { athletesQuery, coachesQuery, incomingRequestsQuery } from '@/data/queries';
import { unreadQuery } from '@/data/chat';
import { moneyQuery, payInfo } from '@/data/money';
import { dayQuery, type DayWorkout, programsQuery } from '@/data/training';
import { duration, showTime, today } from '@/lib/calendar';
import { firstName, greeting, plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Badge, Button, Card, Chips, Empty, ErrorNote, IconButton, Item, Screen, Tag, Text, Title } from '@/ui/kit';
import { Ring } from '@/ui/Ring';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

export default function CoachHome() {
  const me = useMe();
  const athletes = useQuery(athletesQuery(me.id));
  const requests = useQuery(incomingRequestsQuery(me.id));
  const programs = useQuery(programsQuery(me.id));
  // Пока ученики тренируются, подходы появляются сами.
  const activity = useQuery({ ...dayQuery({ role: 'coach', id: me.id }, today()), refetchInterval: 15_000 });
  const [filter, setFilter] = useState<Filter>('all');
  const coaches = useQuery(coachesQuery);
  const card = coaches.data?.find((c) => c.id === me.id);
  const list = activity.data ?? [];
  const count = (f: Filter) => list.filter(FILTERS[f].match).length;
  const unread = Object.values(useQuery(unreadQuery(me.id)).data ?? {}).reduce((a, b) => a + b, 0);
  const money = useQuery(moneyQuery);
  const overdue = athletes.data && money.data
    ? money.data.filter((m) => payInfo(m).state === 'over' && athletes.data.some((a) => a.athlete_id === m.athlete_id)).length : 0;
  const waiting = requests.data?.length ?? 0;
  const openRequests = () => router.navigate({ pathname: '/coach/athletes', params: { tab: 'requests' } });
  const arrow = <ChevronRight size={20} color={color.mute} />;

  return (
    <Screen nav onRefresh={() => { athletes.refetch(); requests.refetch(); activity.refetch(); }} refreshing={athletes.isRefetching}>
      <TopBar>
        <IconButton icon={MessageCircle} label="Сообщения" count={unread} onPress={() => router.push('/chat')} />
        <IconButton icon={UserPlus} label="Заявки" count={waiting} onPress={openRequests} />
      </TopBar>
      <Title>{`${greeting()},\n${firstName(me.full_name)}`}</Title>
      <ErrorNote error={athletes.error ?? requests.error ?? coaches.error ?? activity.error} />
      <Card tint={color.lime} style={{ padding: 18, gap: 4 }}>
        <Text v="note" tint="#3c4a00">Сейчас в зале</Text>
        <Text v="big">{activity.data ? count('live') : '…'}</Text>
        <Text tint="#3c4a00">
          Сегодня завершили: {count('done')}, придут: {count('come')}. Всего учеников: {athletes.data?.length ?? '…'}
        </Text>
        {waiting ? (
          <Button small icon={UserPlus} title={plural(waiting, 'новая заявка', 'новые заявки', 'новых заявок')} onPress={openRequests} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
        ) : null}
      </Card>
      {overdue ? (
        <Item left={<Badge icon={Wallet} tint={color.redSoft} ink={color.red} />} title={`Не оплатили: ${overdue}`} note="Откройте оплаты, чтобы напомнить" right={arrow}
          onPress={() => router.navigate('/coach/payments')} />
      ) : null}
      {card && (!card.bio || !card.specialties.length || card.price_month === null) ? (
        <Item left={<Badge icon={ClipboardList} tint={color.lime} />} title="Заполните свою карточку" right={arrow}
          note="Описание, специализацию и цены видят спортсмены при выборе тренера" onPress={() => router.push('/profile')} />
      ) : null}
      {programs.data?.length === 0 ? (
        <Item left={<Badge icon={ClipboardList} tint={color.lime} />} title="Соберите первую программу" right={arrow}
          note="Её можно будет назначать ученикам в календаре" onPress={() => router.navigate('/coach/programs')} />
      ) : null}
      <Text v="heading" style={{ marginTop: 8 }}>Активность сегодня</Text>
      {list.length ? (
        <Chips scroll tint={color.card} selected={[filter]} onToggle={setFilter}
          options={(Object.keys(FILTERS) as Filter[]).map((f) => [f, `${FILTERS[f].label} · ${count(f)}`] as const)} />
      ) : null}
      {list.filter(FILTERS[filter].match).map((w) => <Activity key={w.id} w={w} at={activity.dataUpdatedAt} />)}
      {activity.data && !list.some(FILTERS[filter].match) ? <Empty>{list.length ? 'Сейчас тут никого' : 'На сегодня тренировок не назначено'}</Empty> : null}
    </Screen>
  );
}

type Filter = 'all' | 'live' | 'come' | 'done' | 'silent';
const FILTERS: Record<Filter, { label: string; match: (w: DayWorkout) => boolean }> = {
  all: { label: 'Все', match: () => true },
  live: { label: 'Тренируются', match: (w) => w.status === 'in_progress' },
  come: { label: 'Придут', match: (w) => w.status === 'confirmed' },
  done: { label: 'Завершили', match: (w) => w.status === 'done' },
  silent: { label: 'Не подтвердили', match: (w) => w.status === 'pending' || w.status === 'move_requested' },
};

/** at: когда данные получены, от него считаем время идущей тренировки. */
function Activity({ w, at }: { w: DayWorkout; at: number }) {
  const seconds = (to: string | null) => ((to ? new Date(to).getTime() : at) - (w.started_at ? new Date(w.started_at).getTime() : at)) / 1000;
  const note = {
    in_progress: `Тренируется ${Math.max(1, Math.round(seconds(null) / 60))} мин · ${w.done}/${w.total} подходов`,
    done: `Тренировка окончена · ${duration(seconds(w.finished_at))} · ${w.done}/${w.total} подходов`,
    confirmed: `Придёт в ${showTime(w.arrival_time)}`,
    move_requested: `Просит перенести${w.move_note ? `: ${w.move_note}` : ''}`,
    pending: 'Ещё не подтверждено',
    missed: 'Пропуск',
  }[w.status];
  const right = w.status === 'in_progress' || w.status === 'done' ? <Ring done={w.done} total={w.total} />
    : w.status === 'confirmed' ? <Tag>{showTime(w.arrival_time)}</Tag>
    : <Tag tone="wait">{w.status === 'move_requested' ? 'Перенос' : 'Ждём'}</Tag>;
  const name = w.athlete?.full_name ?? '';
  return (
    <Item left={<Avatar name={name} />} title={`${name} · ${w.title}`} note={note} right={right}
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })} />
  );
}

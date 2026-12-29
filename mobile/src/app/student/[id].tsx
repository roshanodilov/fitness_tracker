import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, ChevronRight, MessageCircle, Wallet } from 'lucide-react-native';
import { useState } from 'react';

import { moneyQuery, payInfo } from '@/data/money';
import { rosterQuery } from '@/data/queries';
import { workoutsQuery } from '@/data/training';
import { addDays, shortDate, today } from '@/lib/calendar';
import { age, plural, when } from '@/lib/format';
import { GOALS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Contacts } from '@/ui/Contacts';
import { FoodDay } from '@/ui/FoodDay';
import { Avatar, Badge, Button, Card, Empty, Fill, Header, Item, Loaded, Row, Screen, Segments, Tag, Text } from '@/ui/kit';
import { AchievementsPanel, BodyPanel, StrengthPanel, TargetsCard } from '@/ui/ProgressPanels';
import { color } from '@/ui/theme';

export default function Student() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(rosterQuery(useMe().id));
  const [tab, setTab] = useState<'card' | 'body' | 'goals' | 'food'>('card');
  return (
    <Screen>
      <Header title="Карточка ученика" />
      <Loaded query={query}>
        {(all) => {
          const a = all.find((x) => x.athlete_id === id);
          if (!a) return <Empty>Этот спортсмен у вас не занимался</Empty>;
          const gone = Boolean(a.ended_at);
          return (
            <>
              <Card style={{ gap: 14 }}>
                <Row>
                  <Avatar name={a.name} size={60} />
                  <Fill>
                    <Text v="heading">{a.name}</Text>
                    <Text v="note">{gone ? `Занятия завершены: ${shortDate(a.ended_at!)}` : `Начало занятий: ${when(a.started_at)}`}</Text>
                  </Fill>
                  {gone ? <Tag tone="mute">Не занимается</Tag> : a.is_trial ? <Tag tone="wait">Пробная</Tag> : null}
                </Row>
                <Contacts phone={a.contacts?.phone} telegram={a.contacts?.telegram} />
              </Card>
              {gone ? null : (
                <>
                  <Row style={{ gap: 8 }}>
                    <Button small icon={CalendarDays} title="Календарь" style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/coach/calendar', params: { athlete: id } })} />
                    <Button small icon={MessageCircle} title="Написать" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/chat/[id]', params: { id } })} />
                  </Row>
                  <Segments options={[['card', 'Анкета'], ['body', 'Тело'], ['goals', 'Цели'], ['food', 'Питание']] as const} value={tab} onChange={setTab} />
                </>
              )}
              {gone || tab === 'card' ? <Info a={a} /> : null}
              {!gone && tab === 'body' ? <><BodyPanel athlete={id} /><AchievementsPanel athlete={id} /></> : null}
              {!gone && tab === 'goals' ? <StrengthPanel athlete={id} canEdit /> : null}
              {!gone && tab === 'food' ? <><TargetsCard athlete={id} /><FoodDay athlete={id} /></> : null}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

type Athlete = Awaited<ReturnType<NonNullable<ReturnType<typeof rosterQuery>['queryFn']>>>[number];

function Info({ a }: { a: Athlete }) {
  const id = a.athlete_id;
  const me = useMe();
  const money = useQuery(moneyQuery);
  const now = today();
  const past = useQuery(workoutsQuery({ role: 'athlete', id }, addDays(now, -365), now));
  const done = (past.data ?? []).filter((w) => w.status === 'done').reverse();
  const bio = a.bio;
  const arrow = <ChevronRight size={20} color={color.mute} />;
  const facts = [
    ['Цель', bio?.goal ? GOALS[bio.goal] : null],
    ['Возраст', bio?.birth_date ? plural(age(bio.birth_date), 'год', 'года', 'лет') : null],
    ['Рост', bio?.height_cm ? `${bio.height_cm} см` : null],
    ['Опыт', bio?.experience || null],
    ['Травмы и ограничения', bio?.injuries || null],
  ] as const;
  return (
    <>
      <Item left={<Badge icon={Wallet} />} title="Оплата" right={arrow}
        note={a.ended_at ? 'История платежей' : payInfo(money.data?.find((m) => m.athlete_id === id && m.coach_id === me.id)).note}
        onPress={() => router.push({ pathname: '/payment/[id]', params: { id } })} />
      <Card style={{ gap: 12 }}>
        <Text v="heading">Анкета</Text>
        {facts.map(([label, value]) => (
          <Fill key={label}><Text v="note">{label}</Text><Text>{value ?? 'Не указано'}</Text></Fill>
        ))}
      </Card>
      <Text v="heading" style={{ marginTop: 6 }}>Тренировки за год: {done.length}</Text>
      {done.slice(0, 20).map((w) => (
        <Item key={w.id} title={w.title} note={shortDate(w.day)} right={arrow} onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })} />
      ))}
      {past.data && !done.length ? <Empty>Завершённых тренировок пока нет</Empty> : null}
    </>
  );
}

import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarPlus, UserPlus } from 'lucide-react-native';
import { useState } from 'react';

import { coachesQuery, myRequestsQuery, reviewsQuery, sendRequest, useAction } from '@/data/queries';
import type { Enums } from '@/lib/database.types';
import { num, plural, when } from '@/lib/format';
import { entries, GOALS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Button, Card, Chips, Empty, ErrorNote, Field, Fill, Header, Loaded, Row, Screen, Sheet, Text } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function Trainer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const coaches = useQuery(coachesQuery);
  const reviews = useQuery(reviewsQuery(id));
  const requests = useQuery(myRequestsQuery(me.id));
  const [kind, setKind] = useState<Enums<'request_kind'> | null>(null);
  const open = requests.data?.find((r) => r.coach_id === id && r.status === 'sent');

  return (
    <Screen>
      <Header title="Профиль тренера" />
      <Loaded query={coaches}>
        {(all) => {
          const c = all.find((x) => x.id === id);
          if (!c) return <Empty>Этот тренер сейчас недоступен</Empty>;
          const prices = [['Абонемент на месяц', c.price_month], ['Разовое занятие', c.price_session], ['Пробная сессия', c.price_trial]] as const;
          return (
            <>
              <Card tint={color.dark} style={{ gap: 18 }}>
                <Row>
                  <Avatar name={c.name} size={68} />
                  <Fill>
                    <Text v="title" tint="#ffffff" style={{ fontSize: 24, lineHeight: 28 }}>{c.name}</Text>
                    <Text v="note" tint="#b5b9ad">{c.specialties.join(' · ')}</Text>
                  </Fill>
                </Row>
                <Row>
                  <Fact label="Рейтинг" value={c.rating_avg === null ? 'Нет' : num(c.rating_avg)} />
                  <Fact label="Отзывы" value={String(c.rating_count)} />
                  <Fact label="Опыт" value={plural(c.years_experience, 'год', 'года', 'лет')} />
                </Row>
              </Card>
              {c.bio ? <Card style={{ gap: 6 }}><Text v="heading">О тренере</Text><Text>{c.bio}</Text></Card> : null}
              <Card style={{ gap: 10 }}>
                <Text v="heading">Стоимость</Text>
                {prices.map(([label, price]) => (
                  <Row key={label} style={{ justifyContent: 'space-between' }}>
                    <Text>{label}</Text>
                    <Text v="strong">{price === null ? 'По запросу' : price === 0 ? 'Бесплатно' : `${num(price)} сум`}</Text>
                  </Row>
                ))}
              </Card>
              {reviews.data?.length ? (
                <Card style={{ gap: 12 }}>
                  <Text v="heading">Отзывы</Text>
                  {reviews.data.map((r) => (
                    <Fill key={r.athlete_id}>
                      <Text v="note">{'★'.repeat(r.rating)} · {when(r.created_at)}</Text>
                      {r.body ? <Text>{r.body}</Text> : null}
                    </Fill>
                  ))}
                </Card>
              ) : null}
              {open ? (
                <Card tint={color.amberSoft}><Text tint={color.amber}>Заявка отправлена {when(open.created_at)}. Ждём ответа тренера.</Text></Card>
              ) : requests.data ? (
                <>
                  <Button kind="lime" icon={UserPlus} title="Отправить заявку" onPress={() => setKind('join')} />
                  <Button kind="soft" icon={CalendarPlus} title="Записаться на пробную" onPress={() => setKind('trial')} />
                </>
              ) : null}
              <RequestSheet key={kind ?? 'none'} kind={kind} coach={c} onClose={() => setKind(null)} />
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Fill style={{ backgroundColor: 'rgba(255,255,255,0.09)', borderRadius: 18, padding: 10 }}>
      <Text v="note" tint="#b5b9ad">{label}</Text>
      <Text v="strong" tint="#ffffff" style={{ fontSize: 17 }}>{value}</Text>
    </Fill>
  );
}

function RequestSheet({ kind, coach, onClose }: { kind: Enums<'request_kind'> | null; coach: { id: string; name: string }; onClose: () => void }) {
  const [goal, setGoal] = useState<Enums<'athlete_goal'>>('gain');
  const [message, setMessage] = useState('');
  const send = useAction(sendRequest);
  if (!kind) return null;
  const submit = () => send.mutate(
    { coach_id: coach.id, kind, goal, message: message.trim() },
    { onSuccess: () => { onClose(); router.dismissTo('/find/requests'); } },
  );
  return (
    <Sheet open onClose={onClose} title={kind === 'trial' ? 'Пробная сессия' : 'Заявка на подключение'} note={coach.name}>
      <Text v="note">Ваша цель</Text>
      <Chips options={entries(GOALS)} selected={[goal]} onToggle={setGoal} />
      <Field label="Сообщение тренеру" value={message} onChangeText={setMessage} multiline maxLength={500}
        placeholder={kind === 'trial' ? 'Когда удобно прийти на пробную?' : 'Расскажите о себе и опыте'} />
      <ErrorNote error={send.error} />
      <Button kind="lime" title="Отправить" onPress={submit} busy={send.isPending} />
    </Sheet>
  );
}

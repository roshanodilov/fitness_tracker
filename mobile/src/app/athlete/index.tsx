import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { CalendarCheck, ChevronRight, ClipboardList, Footprints, Target, Utensils, Wallet } from 'lucide-react-native';
import { Pressable } from 'react-native';

import { athleteProfileQuery, coachesQuery, contactsQuery } from '@/data/queries';
import { moneyQuery, PAY, payInfo } from '@/data/money';
import { activityQuery, mealsQuery, targetsQuery } from '@/data/progress';
import { dayQuery, workoutsQuery } from '@/data/training';
import { addDays, phaseOf, PHASES, showTime, today } from '@/lib/calendar';
import { firstName, greeting, num, plural } from '@/lib/format';
import { GOALS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Badge, Button, Card, ErrorNote, Fill, Item, Row, Screen, Tag, Text, Title } from '@/ui/kit';
import { Contacts } from '@/ui/Contacts';
import { Ring } from '@/ui/Ring';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

export default function AthleteHome() {
  const me = useMe();
  const bio = useQuery(athleteProfileQuery(me.id));
  const coaches = useQuery(coachesQuery);
  const contacts = useQuery(contactsQuery(me.coachId ?? me.id));
  const now = today();
  const side = { role: 'athlete', id: me.id } as const;
  const day = useQuery(dayQuery(side, now));
  const ahead = useQuery(workoutsQuery(side, now, addDays(now, 120)));
  const targets = useQuery(targetsQuery(me.id)).data;
  const steps = useQuery(activityQuery(me.id, now, now)).data?.[0]?.steps ?? 0;
  const kcal = (useQuery(mealsQuery(me.id, now)).data ?? []).reduce((n, m) => n + m.kcal, 0);
  const money = useQuery(moneyQuery).data?.find((m) => m.coach_id === me.coachId && m.athlete_id === me.id);
  const pay = money && payInfo(money);
  const pending = ahead.data?.filter((w) => w.status === 'pending').length ?? 0;
  const coach = coaches.data?.find((c) => c.id === me.coachId);
  const filled = bio.data && bio.data.birth_date && bio.data.height_cm;

  return (
    <Screen nav onRefresh={() => { bio.refetch(); coaches.refetch(); day.refetch(); ahead.refetch(); }} refreshing={bio.isRefetching}>
      <TopBar />
      <Title>{`${greeting()},\n${firstName(me.full_name)}`}</Title>
      <ErrorNote error={bio.error ?? coaches.error ?? contacts.error ?? day.error ?? ahead.error} />
      <Card tint={color.lime} style={{ gap: 14, padding: 18 }}>
        <Row>
          <Badge icon={Target} tint={color.ink} ink={color.lime} />
          <Fill>
            <Text v="note" tint="#3c4a00">Ваша цель</Text>
            <Text v="title" style={{ fontSize: 24, lineHeight: 28 }}>{bio.data?.goal ? GOALS[bio.data.goal] : 'Не выбрана'}</Text>
          </Fill>
        </Row>
      </Card>
      {day.data?.map((w) => {
        const phase = phaseOf(w);
        return (
          <Card key={w.id} style={{ gap: 14 }}>
            <Row>
              <Fill style={{ gap: 4 }}>
                <Text v="note">Сегодня{w.arrival_time ? `, приду в ${showTime(w.arrival_time)}` : ''}</Text>
                <Text v="heading" style={{ fontSize: 20 }}>{w.title}</Text>
                <Text v="note">{plural(w.exercises, 'упражнение', 'упражнения', 'упражнений')} · {plural(w.total, 'подход', 'подхода', 'подходов')}</Text>
              </Fill>
              {phase === 'in_progress' || phase === 'done' ? <Ring done={w.done} total={w.total} size={52} /> : <Tag tone={PHASES[phase].tone}>{phase === 'pending' ? 'Ждёт ответа' : PHASES[phase].label}</Tag>}
            </Row>
            <Button title={phase === 'in_progress' ? 'Продолжить тренировку' : phase === 'done' ? 'Посмотреть итоги' : 'Открыть тренировку'}
              onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })} />
          </Card>
        );
      })}
      <Row>
        {([
          [Footprints, 'Шаги сегодня', num(steps), `из ${num(targets?.steps ?? 10000)}`, '/athlete/progress'],
          [Utensils, 'Съедено', num(kcal), targets?.kcal ? `из ${num(targets.kcal)} ккал` : 'ккал', '/athlete/food'],
        ] as const).map(([icon, label, value, note, href]) => (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${value} ${note}`} onPress={() => router.navigate(href)} style={{ flex: 1 }}>
            <Card style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}><Text v="note" style={{ flex: 1 }}>{label}</Text><Badge icon={icon} size={36} /></Row>
              <Text v="title" style={{ fontSize: 26 }}>{value}</Text>
              <Text v="note">{note}</Text>
            </Card>
          </Pressable>
        ))}
      </Row>
      {pending ? (
        <Item left={<Badge icon={CalendarCheck} tint={color.lime} />} title={`Подтвердите: ${plural(pending, 'тренировка', 'тренировки', 'тренировок')}`}
          note="Посмотрите график и выберите время" right={<ChevronRight size={20} color={color.mute} />} onPress={() => router.navigate('/athlete/plan')} />
      ) : null}
      {coach ? (
        <Card style={{ gap: 14 }}>
          <Row>
            <Avatar name={coach.name} size={52} dark />
            <Fill>
              <Text v="note">Ваш тренер</Text>
              <Text v="strong" style={{ fontSize: 17 }}>{coach.name}</Text>
              {coach.specialties.length ? <Text v="note">{coach.specialties.join(' · ')}</Text> : null}
            </Fill>
          </Row>
          <Contacts phone={contacts.data?.phone} telegram={contacts.data?.telegram} />
        </Card>
      ) : null}
      {pay ? (
        <Item left={<Badge icon={Wallet} />} title="Оплата занятий" note={pay.note} right={<Tag tone={PAY[pay.state].tone}>{PAY[pay.state].label}</Tag>} onPress={() => router.push('/payments')} />
      ) : null}
      {bio.data && !filled ? (
        <Item
          left={<Badge icon={ClipboardList} tint={color.lime} />}
          title="Заполните анкету"
          note="Рост, возраст и травмы нужны тренеру для программы"
          right={<ChevronRight size={20} color={color.mute} />}
          onPress={() => router.push('/profile')}
        />
      ) : null}
    </Screen>
  );
}

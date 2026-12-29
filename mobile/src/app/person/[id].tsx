import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Lock, LockOpen, UserCog } from 'lucide-react-native';
import { useState } from 'react';

import { moneyQuery, personPaymentsQuery } from '@/data/money';
import { statsQuery } from '@/data/progress';
import { type PersonCard, personQuery, setAccess, setRole, useAction } from '@/data/queries';
import { workoutsQuery } from '@/data/training';
import { addDays, PHASES, phaseOf, shortDate, showTime, today } from '@/lib/calendar';
import { age, num, plural, when } from '@/lib/format';
import { entries, GOALS, ROLES } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Contacts } from '@/ui/Contacts';
import { Avatar, Button, Card, Empty, ErrorNote, Fill, Header, Item, Loaded, Row, Screen, Segments, Sheet, Tag, Text } from '@/ui/kit';
import { PayCard, PayHistory } from '@/ui/PaymentViews';
import { AchievementsPanel, BodyPanel, StrengthPanel } from '@/ui/ProgressPanels';

type Tab = 'about' | 'visits' | 'pay' | 'progress';

/** Карточка пользователя для администратора: только просмотр, роль и доступ. */
export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(personQuery(id));
  const [tab, setTab] = useState<Tab>('about');
  return (
    <Screen onRefresh={query.refetch} refreshing={query.isRefetching}>
      <Header title="Карточка пользователя" />
      <Loaded query={query}>
        {(p) => {
          if (!p) return <Empty>Пользователь не найден</Empty>;
          const coach = p.role === 'coach';
          const athlete = p.role === 'athlete' || p.trains;
          const tabs: [Tab, string][] = [['about', 'Обзор'], ['visits', coach ? 'Занятия' : 'Визиты'], ['pay', 'Оплаты']];
          if (athlete) tabs.push(['progress', 'Прогресс']);
          return (
            <>
              <Card style={{ gap: 14 }}>
                <Row>
                  <Avatar name={p.full_name} size={72} photo={p.profile_photos?.photo} />
                  <Fill style={{ gap: 4 }}>
                    <Text v="heading">{p.full_name}</Text>
                    <Text v="note">{p.is_owner ? 'Владелец' : p.role ? ROLES[p.role] : 'Новичок'}</Text>
                    <Text v="note">Регистрация: {when(p.created_at)}</Text>
                    {p.status === 'active' ? null : <Row><Tag tone={p.status === 'pending' ? 'wait' : 'bad'}>{STATUS[p.status]}</Tag></Row>}
                  </Fill>
                </Row>
                <Contacts phone={p.profile_private?.phone} telegram={p.profile_private?.telegram} />
              </Card>
              {coach || athlete ? <Segments options={tabs} value={tab} onChange={setTab} /> : null}
              {tab === 'about' ? <About p={p} /> : null}
              {tab === 'visits' ? <Visits p={p} /> : null}
              {tab === 'pay' ? <Payments p={p} /> : null}
              {tab === 'progress' ? <><BodyPanel athlete={id} /><AchievementsPanel athlete={id} /><StrengthPanel athlete={id} /></> : null}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

const STATUS = { pending: 'Ждёт роли', rejected: 'Отказ', disabled: 'Заблокирован' } as const;

function About({ p }: { p: PersonCard }) {
  const now = p.links.filter((l) => !l.ended_at);
  const bio = p.athlete_profiles;
  const card = p.role === 'coach' ? p.coach_profiles : null;
  const coach = now.find((l) => l.athlete_id === p.id);
  const facts: [string, string | null | undefined][] = [
    ['Telegram', p.profile_private?.telegram],
    ['Роль определена', p.profile_private?.reviewed_at && when(p.profile_private.reviewed_at)],
  ];
  if (card) {
    facts.push(
      ['Учеников сейчас', String(now.filter((l) => l.coach_id === p.id).length)],
      ['Рейтинг', card.rating_avg === null ? 'Отзывов нет' : `${num(card.rating_avg)} · ${plural(card.rating_count, 'отзыв', 'отзыва', 'отзывов')}`],
      ['Опыт', plural(card.years_experience, 'год', 'года', 'лет')],
      ['Абонемент на месяц', card.price_month === null ? null : `${num(card.price_month)} сум`],
      ['О себе', card.bio],
    );
  } else if (bio) {
    facts.push(
      ['Тренер', coach ? `${coach.name}, с ${shortDate(coach.started_at)}` : 'Пока без тренера'],
      ['Цель', bio.goal && GOALS[bio.goal]],
      ['Возраст', bio.birth_date && plural(age(bio.birth_date), 'год', 'года', 'лет')],
      ['Рост', bio.height_cm === null ? null : `${bio.height_cm} см`],
      ['Опыт', bio.experience],
      ['Травмы и ограничения', bio.injuries],
    );
  }
  return (
    <>
      <Card style={{ gap: 12 }}>
        {facts.map(([label, value]) => (value ? <Fill key={label}><Text v="note">{label}</Text><Text>{value}</Text></Fill> : null))}
        {facts.some(([, value]) => !value) ? <Text v="note">Остальное в анкете не заполнено</Text> : null}
      </Card>
      <Actions p={p} />
    </>
  );
}

function Actions({ p }: { p: PersonCard }) {
  const me = useMe();
  const [sheet, setSheet] = useState<'role' | 'block' | null>(null);
  const role = useAction(setRole);
  const access = useAction(setAccess);
  const blocked = p.status === 'disabled';
  // Администраторов назначает и снимает только владелец, его самого не меняет никто.
  const canRole = p.status === 'active' && !p.is_owner && (p.role !== 'admin' || me.is_owner);
  const canBlock = (p.status === 'active' || blocked) && p.role !== 'admin';
  const close = () => setSheet(null);
  return (
    <>
      <ErrorNote error={access.error} />
      {canRole ? <Button kind="soft" icon={UserCog} title="Сменить роль" onPress={() => setSheet('role')} /> : null}
      {canBlock && blocked ? (
        <Button kind="lime" icon={LockOpen} title="Разблокировать" busy={access.isPending} onPress={() => access.mutate({ id: p.id, enabled: true })} />
      ) : null}
      {canBlock && !blocked ? <Button kind="danger" icon={Lock} title="Заблокировать" onPress={() => setSheet('block')} /> : null}
      {blocked ? <Text v="note">Чтобы сменить роль, сначала разблокируйте пользователя.</Text> : null}
      {p.role === 'admin' && !p.is_owner && me.is_owner ? <Text v="note">Чтобы заблокировать администратора, сначала смените ему роль.</Text> : null}

      <Sheet open={sheet === 'role'} onClose={close} title="Сменить роль" note={p.full_name}>
        <ErrorNote error={role.error} />
        {entries(ROLES).filter(([r]) => r !== p.role && (r !== 'admin' || me.is_owner)).map(([r, label]) => (
          <Button key={r} kind="soft" title={`Сделать: ${label.toLowerCase()}`} disabled={role.isPending} busy={role.isPending && role.variables.role === r}
            onPress={() => role.mutate({ id: p.id, role: r }, { onSuccess: close })} />
        ))}
      </Sheet>
      <Sheet open={sheet === 'block'} onClose={close} title="Заблокировать пользователя?" note={p.full_name}>
        <Text>Войти в приложение не получится, пока вы не снимете блокировку. Тренировки, оплаты и прогресс сохранятся.</Text>
        <Button kind="danger" title="Заблокировать" busy={access.isPending} onPress={() => access.mutate({ id: p.id, enabled: false }, { onSettled: close })} />
        <Button kind="soft" title="Отмена" onPress={close} />
      </Sheet>
    </>
  );
}

function Visits({ p }: { p: PersonCard }) {
  const now = today();
  const coach = p.role === 'coach';
  const query = useQuery(workoutsQuery({ role: coach ? 'coach' : 'athlete', id: p.id }, addDays(now, -365), now));
  const stats = useQuery({ ...statsQuery(p.id), enabled: !coach });
  return (
    <Loaded query={query}>
      {(all) => {
        const list = [...all].reverse();
        const done = list.filter((w) => w.status === 'done');
        const missed = list.filter((w) => phaseOf(w) === 'missed').length;
        const total = done.length + missed;
        const cells: [string, string][] = [
          [coach ? 'Проведено' : 'Посещено', String(done.length)],
          ['Пропущено', String(missed)],
          ['Посещаемость', total ? `${Math.round((done.length / total) * 100)}%` : 'Нет данных'],
        ];
        if (stats.data) cells.push(['Лучшая серия', plural(stats.data.best_streak, 'занятие', 'занятия', 'занятий')]);
        return (
          <>
            <Card style={{ gap: 12 }}>
              <Text v="heading">За последний год</Text>
              {cells.map(([label, value]) => (
                <Row key={label} style={{ justifyContent: 'space-between' }}><Text>{label}</Text><Text v="strong">{value}</Text></Row>
              ))}
              <Text v="note">{done.length ? `${coach ? 'Последнее занятие' : 'Последний визит'}: ${shortDate(done[0].day)}` : 'Завершённых тренировок пока нет'}</Text>
            </Card>
            {list.length ? <Text v="heading">{list.length > 30 ? 'Последние 30' : 'История'}</Text> : <Empty>Тренировок ещё не было</Empty>}
            {list.slice(0, 30).map((w) => {
              const phase = PHASES[phaseOf(w)];
              return (
                <Item key={w.id} title={w.title} right={<Tag tone={phase.tone}>{phase.label}</Tag>}
                  note={[shortDate(w.day), showTime(w.arrival_time), coach ? w.athlete?.full_name : null].filter(Boolean).join(' · ')} />
              );
            })}
          </>
        );
      }}
    </Loaded>
  );
}

function Payments({ p }: { p: PersonCard }) {
  const coach = p.role === 'coach';
  const money = useQuery(moneyQuery);
  const history = useQuery(personPaymentsQuery(coach ? 'coach' : 'athlete', p.id));
  const link = p.links.find((l) => l.athlete_id === p.id && !l.ended_at);
  const terms = coach ? undefined : money.data?.find((m) => m.athlete_id === p.id && m.coach_id === link?.coach_id);
  const name = (id: string) => p.links.find((l) => (coach ? l.athlete_id : l.coach_id) === id)?.name;
  return (
    <>
      <ErrorNote error={money.error} />
      {terms ? <PayCard money={terms} /> : null}
      <Text v="heading">{coach ? 'Получено от учеников' : 'История оплат'}</Text>
      <Loaded query={history}>{(list) => <PayHistory list={list} who={(x) => name(coach ? x.athlete_id : x.coach_id)} />}</Loaded>
    </>
  );
}

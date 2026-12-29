import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Dumbbell, LogOut, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';

import { athleteProfileQuery, type Coach, coachesQuery, saveProfile, useAction } from '@/data/queries';
import type { Tables } from '@/lib/database.types';
import { parseDate, parseNum, showDate } from '@/lib/format';
import { entries, GOALS, ROLES, SPECIALTIES } from '@/lib/labels';
import { switchMode, useMe, useSession } from '@/lib/session';
import { Avatar, Button, Card, Chips, Empty, ErrorNote, Field, Fill, Header, Loaded, Row, Screen, Text } from '@/ui/kit';


export default function Profile() {
  const me = useMe();
  if (me.role === 'athlete') return <AthleteProfile />;
  if (me.role === 'coach') return <CoachProfile />;
  return <Form />;
}

function AthleteProfile() {
  const query = useQuery(athleteProfileQuery(useMe().id));
  if (query.data) return <Form athlete={query.data} />;
  return <Screen><Header title="Профиль" /><Loaded query={query}>{() => null}</Loaded></Screen>;
}

function CoachProfile() {
  const me = useMe();
  const query = useQuery(coachesQuery);
  const mine = query.data?.find((c) => c.id === me.id);
  if (mine) return <Form coach={mine} />;
  return <Screen><Header title="Профиль" /><Loaded query={query}>{() => <Empty>Карточка тренера не найдена</Empty>}</Loaded></Screen>;
}

const show = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
const within = (n: number | null, min: number, max: number) => n === null || (Number.isInteger(n) && n >= min && n <= max);

function Form({ athlete, coach }: { athlete?: Tables<'athlete_profiles'>; coach?: Coach }) {
  const me = useMe();
  const { signOut } = useSession();
  const [f, setF] = useState(() => ({
    name: me.full_name,
    phone: me.contacts.phone,
    telegram: me.contacts.telegram,
    birth: showDate(athlete?.birth_date ?? null),
    height: show(athlete?.height_cm),
    goal: athlete?.goal ?? null,
    experience: athlete?.experience ?? '',
    injuries: athlete?.injuries ?? '',
    bio: coach?.bio ?? '',
    specialties: coach?.specialties ?? [],
    years: show(coach?.years_experience ?? 0),
    month: show(coach?.price_month),
    session: show(coach?.price_session),
    trial: show(coach?.price_trial),
  }));
  const set = <K extends keyof typeof f>(key: K) => (value: (typeof f)[K]) => setF((x) => ({ ...x, [key]: value }));
  const save = useAction(saveProfile);

  const n = { height: parseNum(f.height), years: parseNum(f.years), month: parseNum(f.month), session: parseNum(f.session), trial: parseNum(f.trial) };
  const birth = parseDate(f.birth);
  const birthOk = !f.birth.trim() || (birth !== null && birth > '1900-01-01' && new Date(birth) < new Date());
  const price = (x: number | null) => (within(x, 0, 1_000_000_000) ? null : 'Целое число в сумах');
  const bad = {
    birth: birthOk ? null : 'Формат: 05.03.1998',
    height: within(n.height, 80, 250) ? null : 'От 80 до 250 см',
    years: within(n.years, 0, 70) ? null : 'От 0 до 70',
    month: price(n.month),
    session: price(n.session),
    trial: price(n.trial),
  };
  const ready = Boolean(f.name.trim()) && Object.values(bad).every((x) => !x);

  const submit = () => save.mutate({
    id: me.id,
    name: f.name.trim(),
    phone: f.phone.trim(),
    telegram: f.telegram.trim(),
    athlete: athlete && { birth_date: birth, height_cm: n.height, goal: f.goal, experience: f.experience.trim(), injuries: f.injuries.trim() },
    coach: coach && {
      bio: f.bio.trim(), specialties: f.specialties, years_experience: n.years ?? 0,
      price_month: n.month, price_session: n.session, price_trial: n.trial,
    },
  }, { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/')) });

  return (
    <Screen footer={<><ErrorNote error={save.error} /><Button title="Сохранить" onPress={submit} busy={save.isPending} disabled={!ready} /></>}>
      <Header title="Профиль" />
      <Row style={{ marginVertical: 4 }}>
        <Avatar name={f.name || me.full_name} size={60} dark={me.role !== 'athlete'} />
        <Fill><Text v="heading">{me.full_name}</Text><Text v="note">{me.is_owner && me.role === 'admin' ? 'Владелец' : me.role ? ROLES[me.role] : ''}</Text></Fill>
      </Row>
      {me.isAdmin ? <ModeCard /> : null}
      <Card style={{ gap: 14 }}>
        <Field label="Имя и фамилия" value={f.name} onChangeText={set('name')} maxLength={80} />
        <Field label="Телефон" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={30} />
        <Field label="Telegram" value={f.telegram} onChangeText={set('telegram')} autoCapitalize="none" autoCorrect={false} placeholder="@username" maxLength={40}
          hint={me.role === 'admin' ? undefined : me.role === 'coach' ? 'Контакты видят ваши ученики и администратор' : 'Контакты видят ваш тренер и администратор'} />
      </Card>
      {athlete ? (
        <Card style={{ gap: 14 }}>
          <Text v="heading">Анкета</Text>
          <Text v="note">Цель</Text>
          <Chips options={entries(GOALS)} selected={f.goal ? [f.goal] : []} onToggle={set('goal')} />
          <Row style={{ alignItems: 'flex-start' }}>
            <Fill><Field label="Дата рождения" value={f.birth} onChangeText={set('birth')} placeholder="ДД.ММ.ГГГГ" keyboardType="numbers-and-punctuation" error={bad.birth} /></Fill>
            <Fill><Field label="Рост, см" value={f.height} onChangeText={set('height')} keyboardType="number-pad" error={bad.height} /></Fill>
          </Row>
          <Field label="Опыт тренировок" value={f.experience} onChangeText={set('experience')} placeholder="Например, 1–3 года в зале" maxLength={200} />
          <Field label="Травмы и ограничения" value={f.injuries} onChangeText={set('injuries')} multiline maxLength={1000} placeholder="Если есть, тренер учтёт их в программе" />
        </Card>
      ) : null}
      {coach ? (
        <Card style={{ gap: 14 }}>
          <Text v="heading">Карточка для спортсменов</Text>
          <Field label="О себе" value={f.bio} onChangeText={set('bio')} multiline maxLength={1000} placeholder="Чем поможете и как работаете" />
          <Text v="note">Специализация</Text>
          <Chips options={SPECIALTIES.map((x) => [x, x] as const)} selected={f.specialties}
            onToggle={(x) => set('specialties')(f.specialties.includes(x) ? f.specialties.filter((y) => y !== x) : [...f.specialties, x])} />
          <Field label="Опыт, лет" value={f.years} onChangeText={set('years')} keyboardType="number-pad" error={bad.years} />
          <Field label="Абонемент на месяц, сум" value={f.month} onChangeText={set('month')} keyboardType="number-pad" error={bad.month} />
          <Field label="Разовое занятие, сум" value={f.session} onChangeText={set('session')} keyboardType="number-pad" error={bad.session} />
          <Field label="Пробная сессия, сум" value={f.trial} onChangeText={set('trial')} keyboardType="number-pad" error={bad.trial} hint="0 означает «бесплатно», пустое поле означает «по запросу»" />
        </Card>
      ) : null}
      <Button kind="soft" icon={LogOut} title="Выйти" onPress={signOut} />
    </Screen>
  );
}

/** Администратор тоже может тренироваться: разделы переключаются здесь. */
function ModeCard() {
  const me = useMe();
  const { refetch } = useSession();
  const training = me.role === 'athlete';
  const change = useAction(async () => {
    await switchMode(me, training ? 'admin' : 'athlete');
    await refetch();
    router.replace('/');
  });
  return (
    <Card style={{ gap: 12 }}>
      <Text v="heading">{training ? 'Вы в режиме спортсмена' : 'Тренируетесь сами?'}</Text>
      <Text v="note">{training
        ? 'Новички, роли и пользователи ждут в разделе управления.'
        : 'Откройте приложение как спортсмен: выберите тренера, ведите план, питание и прогресс. Ваши права сохранятся.'}</Text>
      <ErrorNote error={change.error} />
      <Button kind={training ? 'soft' : 'lime'} icon={training ? ShieldCheck : Dumbbell} busy={change.isPending} onPress={() => change.mutate()}
        title={training ? 'Вернуться в управление' : 'Перейти в режим спортсмена'} />
    </Card>
  );
}

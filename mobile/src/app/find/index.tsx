import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { type Coach, coachesQuery, myRequestsQuery } from '@/data/queries';
import { num, plural } from '@/lib/format';
import { REQUEST_STATUS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Chips, Empty, Fill, Loaded, Row, Screen, Segments, Tag, Text, Title } from '@/ui/kit';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

type Sort = 'rating' | 'price' | 'years';
const SORT: Record<Sort, (a: Coach, b: Coach) => number> = {
  rating: (a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0) || b.rating_count - a.rating_count,
  price: (a, b) => (a.price_month ?? Infinity) - (b.price_month ?? Infinity) || 0,
  years: (a, b) => b.years_experience - a.years_experience,
};

export default function FindCoach() {
  const me = useMe();
  const coaches = useQuery(coachesQuery);
  const requests = useQuery(myRequestsQuery(me.id));
  const [spec, setSpec] = useState('');
  const [sort, setSort] = useState<Sort>('rating');

  return (
    <Screen nav onRefresh={() => { coaches.refetch(); requests.refetch(); }} refreshing={coaches.isRefetching}>
      <TopBar />
      <Title note="Посмотрите профиль и отправьте заявку или запишитесь на пробную">Найдите своего тренера</Title>
      <Loaded query={coaches}>
        {(all) => {
          const specs = [...new Set(all.flatMap((c) => c.specialties))].sort();
          const list = all.filter((c) => !spec || c.specialties.includes(spec)).sort(SORT[sort]);
          return (
            <>
              {specs.length ? (
                <Chips scroll tint={color.card} options={[['', 'Все'] as const, ...specs.map((x) => [x, x] as const)]} selected={[spec]} onToggle={setSpec} />
              ) : null}
              {all.length > 1 ? (
                <Segments options={[['rating', 'Рейтинг'], ['price', 'Цена'], ['years', 'Опыт']] as const} value={sort} onChange={setSort} />
              ) : null}
              {list.map((c) => {
                const request = requests.data?.find((r) => r.coach_id === c.id && r.status !== 'cancelled');
                return <CoachCard key={c.id} coach={c} status={request?.status} />;
              })}
              {list.length ? null : <Empty>Тренеров пока нет. Загляните позже</Empty>}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

function CoachCard({ coach: c, status }: { coach: Coach; status?: keyof typeof REQUEST_STATUS }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/trainer/[id]', params: { id: c.id } })}
      style={({ pressed }) => ({ backgroundColor: color.card, borderRadius: 26, padding: 16, gap: 12, opacity: pressed ? 0.7 : 1 })}>
      <Row>
        <Avatar name={c.name} size={56} />
        <Fill style={{ gap: 3 }}>
          <Text v="strong" style={{ fontSize: 17 }}>{c.name}</Text>
          {c.specialties.length ? <Text v="note">{c.specialties.join(' · ')}</Text> : null}
          <Text v="note" tint={color.ink}>{ratingText(c)}</Text>
        </Fill>
      </Row>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Text v="strong">{c.price_month === null ? 'Цена по запросу' : `${num(c.price_month)} сум/мес`}</Text>
        {status ? <Tag tone={REQUEST_STATUS[status].tone}>{REQUEST_STATUS[status].label}</Tag>
          : c.years_experience ? <Text v="note">Опыт {plural(c.years_experience, 'год', 'года', 'лет')}</Text> : null}
      </Row>
    </Pressable>
  );
}

const ratingText = (c: Coach) =>
  c.rating_avg === null ? 'Новый тренер' : `★ ${num(c.rating_avg)} · ${plural(c.rating_count, 'отзыв', 'отзыва', 'отзывов')}`;

import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, ClipboardList, Dumbbell, UserPlus } from 'lucide-react-native';

import { athletesQuery, coachesQuery, exercisesQuery, incomingRequestsQuery } from '@/data/queries';
import { firstName, greeting, plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Badge, Button, Card, ErrorNote, IconButton, Item, Screen, Text, Title } from '@/ui/kit';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

export default function CoachHome() {
  const me = useMe();
  const athletes = useQuery(athletesQuery(me.id));
  const requests = useQuery(incomingRequestsQuery(me.id));
  const exercises = useQuery(exercisesQuery(me.id));
  const coaches = useQuery(coachesQuery);
  const card = coaches.data?.find((c) => c.id === me.id);
  const waiting = requests.data?.length ?? 0;
  const openRequests = () => router.navigate({ pathname: '/coach/athletes', params: { tab: 'requests' } });
  const arrow = <ChevronRight size={20} color={color.mute} />;

  return (
    <Screen nav onRefresh={() => { athletes.refetch(); requests.refetch(); }} refreshing={athletes.isRefetching}>
      <TopBar><IconButton icon={UserPlus} label="Заявки" count={waiting} onPress={openRequests} /></TopBar>
      <Title>{`${greeting()},\n${firstName(me.full_name)}`}</Title>
      <ErrorNote error={athletes.error ?? requests.error ?? coaches.error} />
      <Card tint={color.lime} style={{ padding: 18, gap: 4 }}>
        <Text v="note" tint="#3c4a00">Занимаются у вас</Text>
        <Text v="big">{athletes.data?.length ?? '…'}</Text>
        {waiting ? (
          <Button small icon={UserPlus} title={plural(waiting, 'новая заявка', 'новые заявки', 'новых заявок')} onPress={openRequests} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
        ) : null}
      </Card>
      {card && (!card.bio || !card.specialties.length || card.price_month === null) ? (
        <Item left={<Badge icon={ClipboardList} tint={color.lime} />} title="Заполните свою карточку" right={arrow}
          note="Описание, специализацию и цены видят спортсмены при выборе тренера" onPress={() => router.push('/profile')} />
      ) : null}
      <Item left={<Badge icon={Dumbbell} />} title="Библиотека упражнений" right={arrow}
        note={exercises.data ? plural(exercises.data.length, 'упражнение', 'упражнения', 'упражнений') : undefined}
        onPress={() => router.navigate('/coach/exercises')} />
    </Screen>
  );
}

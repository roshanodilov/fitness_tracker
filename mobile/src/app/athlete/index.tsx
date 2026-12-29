import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, ClipboardList, Target } from 'lucide-react-native';

import { athleteProfileQuery, coachesQuery, contactsQuery } from '@/data/queries';
import { firstName, greeting } from '@/lib/format';
import { GOALS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Badge, Card, ErrorNote, Fill, Item, Row, Screen, Text, Title } from '@/ui/kit';
import { Contacts } from '@/ui/Contacts';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

export default function AthleteHome() {
  const me = useMe();
  const bio = useQuery(athleteProfileQuery(me.id));
  const coaches = useQuery(coachesQuery);
  const contacts = useQuery(contactsQuery(me.coachId ?? me.id));
  const coach = coaches.data?.find((c) => c.id === me.coachId);
  const filled = bio.data && bio.data.birth_date && bio.data.height_cm;

  return (
    <Screen nav onRefresh={() => { bio.refetch(); coaches.refetch(); }} refreshing={bio.isRefetching}>
      <TopBar />
      <Title>{`${greeting()},\n${firstName(me.full_name)}`}</Title>
      <ErrorNote error={bio.error ?? coaches.error ?? contacts.error} />
      <Card tint={color.lime} style={{ gap: 14, padding: 18 }}>
        <Row>
          <Badge icon={Target} tint={color.ink} ink={color.lime} />
          <Fill>
            <Text v="note" tint="#3c4a00">Ваша цель</Text>
            <Text v="title" style={{ fontSize: 24, lineHeight: 28 }}>{bio.data?.goal ? GOALS[bio.data.goal] : 'Не выбрана'}</Text>
          </Fill>
        </Row>
      </Card>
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

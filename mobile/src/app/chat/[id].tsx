import { useQuery } from '@tanstack/react-query';
import { useIsFocused, useLocalSearchParams } from 'expo-router';

import { athletesQuery } from '@/data/queries';
import { useMe } from '@/lib/session';
import { ChatView } from '@/ui/ChatView';
import { Empty, Header, Loaded, Screen } from '@/ui/kit';

export default function CoachChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const focused = useIsFocused();
  const athletes = useQuery(athletesQuery(me.id));
  const athlete = athletes.data?.find((a) => a.athlete_id === id);
  if (!athlete) return <Screen><Header title="Сообщения" /><Loaded query={athletes}>{() => <Empty>Этот спортсмен у вас не занимается</Empty>}</Loaded></Screen>;
  return <ChatView focused={focused} pair={{ coachId: me.id, athleteId: id }} header={<Header title={athlete.name} />} />;
}

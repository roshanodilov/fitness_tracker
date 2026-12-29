import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { coachesQuery } from '@/data/queries';
import { useMe } from '@/lib/session';
import { ChatView } from '@/ui/ChatView';
import { Avatar, Fill, Row, Text } from '@/ui/kit';

export default function Chat() {
  const me = useMe();
  const focused = useIsFocused();
  const coach = useQuery(coachesQuery).data?.find((c) => c.id === me.coachId);
  if (!me.coachId) return null;
  return (
    <ChatView nav focused={focused} pair={{ coachId: me.coachId, athleteId: me.id }} header={
      <Row><Avatar name={coach?.name ?? ''} dark /><Fill><Text v="strong">{coach?.name}</Text><Text v="note">Ваш тренер</Text></Fill></Row>
    } />
  );
}

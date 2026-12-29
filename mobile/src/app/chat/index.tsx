import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { lastMessagesQuery, unreadQuery } from '@/data/chat';
import { athletesQuery } from '@/data/queries';
import { when } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Empty, Header, Item, Loaded, Screen, Tag, Text } from '@/ui/kit';

export default function Chats() {
  const me = useMe();
  const athletes = useQuery(athletesQuery(me.id));
  const last = useQuery(lastMessagesQuery(me.id));
  const unread = useQuery(unreadQuery(me.id));
  return (
    <Screen onRefresh={last.refetch} refreshing={last.isRefetching}>
      <Header title="Сообщения" />
      <Loaded query={last.data ? athletes : { data: undefined, error: last.error, refetch: last.refetch }}>
        {(list) => {
          if (!list.length) return <Empty>Переписка появится вместе с первым учеником</Empty>;
          const at = (id: string) => last.data?.[id]?.created_at ?? '';
          return [...list].sort((a, b) => at(b.athlete_id).localeCompare(at(a.athlete_id))).map((a) => {
            const m = last.data?.[a.athlete_id];
            const count = unread.data?.[a.athlete_id];
            const text = m ? `${m.sender_id === me.id ? 'Вы: ' : ''}${m.body.replace(/\s+/g, ' ')}` : 'Сообщений нет';
            return (
              <Item key={a.id} left={<Avatar name={a.name} size={48} />} title={a.name} note={text.length > 60 ? `${text.slice(0, 60)}…` : text}
                right={count ? <Tag tone="done">{String(count)}</Tag> : m ? <Text v="note" style={{ fontSize: 12 }}>{when(m.created_at)}</Text> : null}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: a.athlete_id } })} />
            );
          });
        }}
      </Loaded>
    </Screen>
  );
}

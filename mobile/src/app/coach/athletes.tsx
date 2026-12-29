import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';

import { decideRequest, incomingRequestsQuery, rosterQuery, useAction } from '@/data/queries';
import { when } from '@/lib/format';
import { GOALS, REQUEST_KIND } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Button, Card, Empty, ErrorNote, Fill, Item, Loaded, Row, Screen, SearchField, Segments, Tag, Text, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function Athletes() {
  const me = useMe();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const athletes = useQuery(rosterQuery(me.id));
  const requests = useQuery(incomingRequestsQuery(me.id));
  const current = tab === 'requests' || tab === 'all' ? tab : 'active';

  return (
    <Screen nav onRefresh={() => { athletes.refetch(); requests.refetch(); }} refreshing={athletes.isRefetching}>
      <Title>Ученики</Title>
      <Segments
        options={[['active', `Активные · ${athletes.data?.filter((a) => !a.ended_at).length ?? '…'}`], ['all', 'Все'], ['requests', `Заявки · ${requests.data?.length ?? '…'}`]] as const}
        value={current}
        onChange={(next) => router.setParams({ tab: next })}
      />
      {current === 'requests' ? <Requests query={requests} /> : <List query={athletes} all={current === 'all'} />}
    </Screen>
  );
}

function List({ query, all: everyone }: { all: boolean; query: ReturnType<typeof useQuery<Awaited<ReturnType<NonNullable<ReturnType<typeof rosterQuery>['queryFn']>>>>> }) {
  const [q, setQ] = useState('');
  return (
    <Loaded query={query}>
      {(roster) => {
        const all = everyone ? roster : roster.filter((a) => !a.ended_at);
        if (!all.length) return <Empty>Пока никого нет. Ученики появятся, когда вы примете их заявки</Empty>;
        const list = all.filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));
        return (
          <>
            <SearchField value={q} onChangeText={setQ} placeholder="Поиск по имени" />
            {list.map((a) => (
              <Item
                key={a.id}
                left={<Avatar name={a.name} size={48} />}
                title={a.name}
                note={a.bio?.goal ? GOALS[a.bio.goal] : undefined}
                right={a.ended_at ? <Tag tone="mute">Не занимается</Tag> : a.is_trial ? <Tag tone="wait">Пробная</Tag> : <ChevronRight size={20} color={color.mute} />}
                onPress={() => router.push({ pathname: '/student/[id]', params: { id: a.athlete_id } })}
              />
            ))}
            {list.length ? null : <Empty>Никого не нашли</Empty>}
          </>
        );
      }}
    </Loaded>
  );
}

function Requests({ query }: { query: ReturnType<typeof useQuery<Awaited<ReturnType<NonNullable<ReturnType<typeof incomingRequestsQuery>['queryFn']>>>>> }) {
  const decide = useAction(decideRequest);
  return (
    <>
      <ErrorNote error={decide.error} />
      <Loaded query={query}>
        {(list) => list.length ? list.map((r) => {
          const mine = decide.isPending && decide.variables.id === r.id;
          return (
            <Card key={r.id} style={{ gap: 12 }}>
              <Row>
                <Avatar name={r.athlete?.full_name ?? '?'} size={48} />
                <Fill>
                  <Text v="strong">{r.athlete?.full_name}</Text>
                  <Text v="note">{GOALS[r.goal]} · {when(r.created_at)}</Text>
                </Fill>
                <Tag tone={r.kind === 'trial' ? 'wait' : 'lime'}>{REQUEST_KIND[r.kind]}</Tag>
              </Row>
              {r.message ? <Card tint={color.bg} style={{ borderRadius: 18, padding: 12 }}><Text>{r.message}</Text></Card> : null}
              <Row style={{ gap: 8 }}>
                <Button small kind="lime" icon={Check} title="Принять" style={{ flex: 1 }} busy={mine && decide.variables.accept}
                  disabled={decide.isPending} onPress={() => decide.mutate({ id: r.id, accept: true })} />
                <Button small kind="soft" title="Отклонить" style={{ flex: 1 }} busy={mine && !decide.variables.accept}
                  disabled={decide.isPending} onPress={() => decide.mutate({ id: r.id, accept: false })} />
              </Row>
            </Card>
          );
        }) : <Empty>Новых заявок нет</Empty>}
      </Loaded>
    </>
  );
}

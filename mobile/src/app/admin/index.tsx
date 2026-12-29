import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Dumbbell } from 'lucide-react-native';
import { useState } from 'react';

import { registrationsQuery, reviewUser, useAction } from '@/data/queries';
import { when } from '@/lib/format';
import { Avatar, Button, Card, Empty, ErrorNote, Fill, Item, Loaded, Row, Screen, Sheet, Tag, Text, Title } from '@/ui/kit';
import { TopBar } from '@/ui/TopBar';
import { color } from '@/ui/theme';

export default function Registrations() {
  const query = useQuery({ ...registrationsQuery, refetchInterval: 60_000 });
  const review = useAction(reviewUser);
  const [rejecting, setRejecting] = useState<{ id: string; full_name: string } | null>(null);

  const grant = (id: string, wants: string | undefined) => (
    <Row style={{ gap: 8 }}>
      {([['athlete', 'Спортсмен', Dumbbell], ['coach', 'Тренер', ClipboardList]] as const).map(([role, title, icon]) => (
        <Button key={role} small icon={icon} title={title} kind={wants === 'coach' && role === 'coach' ? 'lime' : 'soft'} style={{ flex: 1 }}
          busy={review.isPending && review.variables.id === id && review.variables.role === role}
          disabled={review.isPending} onPress={() => review.mutate({ id, role })} />
      ))}
    </Row>
  );

  return (
    <Screen nav onRefresh={query.refetch} refreshing={query.isRefetching}>
      <TopBar />
      <Title note="Определите, кто тренер, а кто спортсмен">Новички</Title>
      <Loaded query={query}>
        {({ pending, rejected }) => (
          <>
            <Card tint={color.lime} style={{ padding: 18 }}>
              <Text v="note" tint="#3c4a00">Ждут роли</Text>
              <Text v="big">{pending.length}</Text>
            </Card>
            <ErrorNote error={review.error} />
            {pending.map((u) => {
              const info = u.profile_private;
              return (
                <Card key={u.id} style={{ gap: 12 }}>
                  <Row>
                    <Avatar name={u.full_name} size={46} photo={u.profile_photos?.photo} />
                    <Fill>
                      <Text v="strong">{u.full_name}</Text>
                      <Text v="note">{[info?.phone, info?.telegram, when(u.created_at)].filter(Boolean).join(' · ')}</Text>
                    </Fill>
                    <Tag tone={info?.wants_role === 'coach' ? 'wait' : 'lime'}>{info?.wants_role === 'coach' ? 'Хочет: тренер' : 'Новичок'}</Tag>
                  </Row>
                  {info?.signup_note ? <Card tint={color.bg} style={{ borderRadius: 18, padding: 12 }}><Text>{info.signup_note}</Text></Card> : null}
                  <Text v="note">Назначить роль</Text>
                  {grant(u.id, info?.wants_role)}
                  <Button small kind="danger" title="Отклонить" disabled={review.isPending} onPress={() => setRejecting(u)} />
                </Card>
              );
            })}
            {pending.length ? null : <Empty>Новичков пока нет</Empty>}
            {rejected.length ? <Text v="heading" style={{ marginTop: 10 }}>Отклонённые</Text> : null}
            {rejected.map((u) => (
              <Card key={u.id} style={{ gap: 12 }}>
                <Item left={<Avatar name={u.full_name} size={40} photo={u.profile_photos?.photo} />} title={u.full_name} note={u.profile_private?.phone} right={<Tag tone="bad">Отказ</Tag>} />
                <Text v="note">Передумали? Откройте доступ как</Text>
                {grant(u.id, u.profile_private?.wants_role)}
              </Card>
            ))}
          </>
        )}
      </Loaded>
      <Sheet open={Boolean(rejecting)} onClose={() => setRejecting(null)} title="Отклонить заявку?" note={rejecting?.full_name}>
        <Text>Пользователь увидит отказ. Доступ можно будет открыть позже.</Text>
        <Button kind="danger" title="Отклонить" busy={review.isPending}
          onPress={() => review.mutate({ id: rejecting!.id, role: null }, { onSettled: () => setRejecting(null) })} />
        <Button kind="soft" title="Отмена" onPress={() => setRejecting(null)} />
      </Sheet>
    </Screen>
  );
}

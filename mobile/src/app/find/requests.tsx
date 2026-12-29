import { useQuery } from '@tanstack/react-query';

import { cancelRequest, coachesQuery, myRequestsQuery, useAction } from '@/data/queries';
import { when } from '@/lib/format';
import { REQUEST_KIND, REQUEST_STATUS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Button, Card, Empty, ErrorNote, Fill, Loaded, Row, Screen, Tag, Text, Title } from '@/ui/kit';

export default function MyRequests() {
  const me = useMe();
  const requests = useQuery(myRequestsQuery(me.id));
  const coaches = useQuery(coachesQuery);
  const cancel = useAction(cancelRequest);

  return (
    <Screen nav onRefresh={requests.refetch} refreshing={requests.isRefetching}>
      <Title note="Когда тренер примет заявку, откроется ваш раздел">Мои заявки</Title>
      <ErrorNote error={cancel.error} />
      <Loaded query={requests}>
        {(list) => list.length ? list.map((r) => {
          const name = coaches.data?.find((c) => c.id === r.coach_id)?.name ?? 'Тренер';
          return (
            <Card key={r.id} style={{ gap: 12 }}>
              <Row>
                <Avatar name={name} />
                <Fill>
                  <Text v="strong">{name}</Text>
                  <Text v="note">{REQUEST_KIND[r.kind]} · {when(r.created_at)}</Text>
                </Fill>
                <Tag tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</Tag>
              </Row>
              {r.status === 'sent' ? (
                <Button small kind="soft" title="Отозвать заявку" onPress={() => cancel.mutate(r.id)} busy={cancel.isPending && cancel.variables === r.id} />
              ) : null}
            </Card>
          );
        }) : <Empty>Заявок пока нет. Выберите тренера на вкладке «Тренеры»</Empty>}
      </Loaded>
    </Screen>
  );
}

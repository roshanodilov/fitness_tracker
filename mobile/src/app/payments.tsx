import { useQuery } from '@tanstack/react-query';

import { moneyQuery, paymentsQuery } from '@/data/money';
import { useMe } from '@/lib/session';
import { Empty, Header, Loaded, Screen, Text } from '@/ui/kit';
import { PayCard, PayHistory } from '@/ui/PaymentViews';

export default function MyPayments() {
  const me = useMe();
  const money = useQuery(moneyQuery);
  const history = useQuery(paymentsQuery(me.coachId!, me.id));
  return (
    <Screen onRefresh={() => { money.refetch(); history.refetch(); }} refreshing={money.isRefetching}>
      <Header title="Оплаты" />
      <Loaded query={money}>
        {(all) => {
          const mine = all.find((m) => m.coach_id === me.coachId && m.athlete_id === me.id);
          return mine ? <PayCard money={mine} /> : <Empty>Тренер ещё не указал условия оплаты</Empty>;
        }}
      </Loaded>
      <Text v="note">Оплата проходит у тренера, он отмечает её в приложении.</Text>
      <Text v="heading">История</Text>
      <Loaded query={history}>{(list) => <PayHistory list={list} />}</Loaded>
    </Screen>
  );
}

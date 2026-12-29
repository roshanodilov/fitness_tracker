import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { moneyQuery, PAY, payInfo, type PayState } from '@/data/money';
import { rosterQuery } from '@/data/queries';
import { shortDate } from '@/lib/calendar';
import { num } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Card, Chips, Empty, Item, Loaded, Screen, SearchField, Tag, Text, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

const ORDER: PayState[] = ['over', 'soon', 'none', 'ok', 'gone'];

export default function Payments() {
  const me = useMe();
  const roster = useQuery(rosterQuery(me.id));
  const money = useQuery(moneyQuery);
  const [chosen, setChosen] = useState<PayState>();
  const [q, setQ] = useState('');

  return (
    <Screen nav onRefresh={() => { roster.refetch(); money.refetch(); }} refreshing={money.isRefetching}>
      <Title note="Ученики по статусу оплаты">Оплаты</Title>
      <Loaded query={roster.data ? money : { data: undefined, error: roster.error, refetch: roster.refetch }}>
        {(terms) => {
          const rows = (roster.data ?? []).map((a) => {
            const m = terms.find((t) => t.athlete_id === a.athlete_id);
            const info = payInfo(m);
            return a.ended_at
              ? { a, m, state: 'gone' as const, note: `с ${shortDate(a.ended_at)}${a.end_reason ? ` · ${a.end_reason}` : ''}` }
              : { a, m, ...info };
          });
          if (!rows.length) return <Empty>Оплаты появятся вместе с первым учеником</Empty>;
          const count = (st: PayState) => rows.filter((r) => r.state === st).length;
          const shown = chosen && count(chosen) ? chosen : (ORDER.find(count) ?? 'ok');
          // За занятия точную сумму не знаем: ученик сам решает, сколько занятий купить.
          const due = rows.reduce((n, r) => n + ((r.state === 'over' || r.state === 'soon') && r.m?.plan === 'monthly' ? r.m.price : 0), 0);
          const list = rows.filter((r) => r.state === shown && r.a.name.toLowerCase().includes(q.trim().toLowerCase()));
          return (
            <>
              <Card tint={color.dark} style={{ gap: 2 }}>
                <Text v="note" tint="#b5b9ad">Ожидается по абонементам</Text>
                <Text v="title" tint="#ffffff">{num(due)} сум</Text>
              </Card>
              <Chips scroll tint={color.card} options={ORDER.filter(count).map((st) => [st, `${PAY[st].label} · ${count(st)}`] as const)} selected={[shown]} onToggle={setChosen} />
              {rows.length > 8 ? <SearchField value={q} onChangeText={setQ} placeholder="Поиск по имени" /> : null}
              {list.map((r) => (
                <Item key={r.a.id} left={<Avatar name={r.a.name} />} title={r.a.name} note={r.note} right={<Tag tone={PAY[r.state].tone}>{PAY[r.state].label}</Tag>}
                  onPress={() => router.push({ pathname: '/payment/[id]', params: { id: r.a.athlete_id } })} />
              ))}
              {list.length ? null : <Empty>Никого не нашли</Empty>}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

import { Banknote, CreditCard, Smartphone, Trash2 } from 'lucide-react-native';

import { METHODS, type Money, PAY, payInfo, planLabel } from '@/data/money';
import { shortDate } from '@/lib/calendar';
import type { Tables } from '@/lib/database.types';
import { num, plural } from '@/lib/format';
import { Badge, Card, Empty, IconButton, Item, Row, Tag, Text } from './kit';
import { Meter } from './Meter';
import { color } from './theme';

export function PayCard({ money }: { money: Money }) {
  const info = payInfo(money);
  const period = money.plan === 'monthly'
    ? money.period_from && money.period_until ? `${shortDate(money.period_from)} – ${shortDate(money.period_until)}` : 'Период не оплачен'
    : money.sessions_total ? `Оплачено: ${plural(money.sessions_total, 'занятие', 'занятия', 'занятий')}` : 'Пакет не оплачен';
  return (
    <Card tint={color.dark} style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text v="note" tint="#b5b9ad" style={{ flex: 1 }}>{planLabel(money)}</Text>
        <Tag tone={PAY[info.state].tone}>{PAY[info.state].label}</Tag>
      </Row>
      <Text v="heading" tint="#ffffff" style={{ fontSize: 20 }}>{period}</Text>
      <Meter part={info.part} track="#2c2d2a" tint={info.state === 'over' ? '#ef6a4f' : info.state === 'soon' ? '#f3b04a' : color.lime} label="Использовано" />
      <Text v="note" tint="#d2d5cb">{info.note}</Text>
    </Card>
  );
}

const ICONS = { cash: Banknote, card: CreditCard, transfer: Smartphone };

export function PayHistory({ list, onDelete, who }: {
  list: Tables<'payments'>[];
  onDelete?: (p: Tables<'payments'>) => void;
  /** Чьё имя показать у платежа, когда в списке разные люди. */
  who?: (p: Tables<'payments'>) => string | undefined;
}) {
  if (!list.length) return <Empty>Платежей пока нет</Empty>;
  return (
    <>
      <Text v="note">Всего {num(list.reduce((n, p) => n + p.amount, 0))} сум</Text>
      {list.map((p) => (
        <Item key={p.id} left={<Badge icon={ICONS[p.method]} />}
          title={p.period_from && p.period_until ? `${shortDate(p.period_from)} – ${shortDate(p.period_until)}` : plural(p.sessions ?? 0, 'занятие', 'занятия', 'занятий')}
          note={[who?.(p), `${num(p.amount)} сум`, METHODS[p.method].toLowerCase(), shortDate(p.paid_at)].filter(Boolean).join(' · ')}
          right={onDelete ? <IconButton icon={Trash2} tint={color.card} ink={color.mute} label="Удалить платёж" onPress={() => onDelete(p)} /> : null} />
      ))}
    </>
  );
}

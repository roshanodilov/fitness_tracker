import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Bell, Check } from 'lucide-react-native';
import { useState } from 'react';

import { sendMessage } from '@/data/chat';
import {
  deletePayment, endCoaching, METHODS, type Money, moneyQuery, paymentsQuery, recordPayment, resumeCoaching, saveTerms,
} from '@/data/money';
import { coachesQuery, rosterQuery, useAction } from '@/data/queries';
import { shortDate } from '@/lib/calendar';
import type { Enums, Tables } from '@/lib/database.types';
import { num, parseNum, plural } from '@/lib/format';
import { entries } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Button, Card, Chips, Empty, ErrorNote, Field, Header, Loaded, Row, Screen, Sheet, Text } from '@/ui/kit';
import { PayCard, PayHistory } from '@/ui/PaymentViews';

export default function AthletePayment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const roster = useQuery(rosterQuery(me.id));
  const money = useQuery(moneyQuery);
  const history = useQuery(paymentsQuery(me.id, id));
  const [sheet, setSheet] = useState<'pay' | 'terms' | 'end' | null>(null);
  const [wrong, setWrong] = useState<Tables<'payments'>>();
  const remind = useAction(sendMessage);
  const resume = useAction(resumeCoaching);
  const remove = useAction(deletePayment);

  const athlete = roster.data?.find((a) => a.athlete_id === id);
  const terms = money.data?.find((m) => m.athlete_id === id);
  if (!athlete || !money.data) {
    return <Screen><Header title="Оплата" /><Loaded query={roster.data ? money : roster}>{() => <Empty>Ученик не найден</Empty>}</Loaded></Screen>;
  }
  const gone = Boolean(athlete.ended_at);
  const close = () => setSheet(null);

  return (
    <Screen>
      <Header title={athlete.name} />
      {gone ? (
        <Card style={{ gap: 6 }}>
          <Text v="heading">Не занимается с {shortDate(athlete.ended_at!)}</Text>
          {athlete.end_reason ? <Text>Причина: {athlete.end_reason}</Text> : null}
        </Card>
      ) : null}
      {terms ? <PayCard money={terms} /> : gone ? null : (
        <Card style={{ gap: 12 }}>
          <Text>Укажите, как платит ученик: абонемент на месяц или за каждое занятие.</Text>
          <Button kind="lime" title="Указать условия" onPress={() => setSheet('terms')} />
        </Card>
      )}
      <ErrorNote error={remind.error ?? resume.error} />
      {gone ? (
        <Button kind="lime" title="Вернуть в активные" busy={resume.isPending} onPress={() => resume.mutate(id)} />
      ) : terms ? (
        <>
          <Button kind="lime" icon={Check} title="Отметить оплату" onPress={() => setSheet('pay')} />
          <Row style={{ gap: 8 }}>
            <Button small kind="soft" icon={Bell} title={remind.isSuccess ? 'Отправлено' : 'Напомнить'} style={{ flex: 1 }} busy={remind.isPending} disabled={remind.isSuccess}
              onPress={() => remind.mutate({ coachId: me.id, athleteId: id, body: reminder(terms) })} />
            <Button small kind="soft" title="Условия" style={{ flex: 1 }} onPress={() => setSheet('terms')} />
          </Row>
        </>
      ) : null}
      <Text v="heading" style={{ marginTop: 6 }}>История платежей</Text>
      <Loaded query={history}>{(list) => <PayHistory list={list} onDelete={setWrong} />}</Loaded>
      {gone ? null : <Button kind="danger" title="Перестал заниматься" onPress={() => setSheet('end')} />}

      {sheet === 'pay' && terms ? <PaySheet athlete={id} money={terms} onClose={close} /> : null}
      {sheet === 'terms' ? <TermsSheet athlete={id} money={terms} onClose={close} /> : null}
      {sheet === 'end' ? <EndSheet athlete={id} name={athlete.name} onClose={close} /> : null}
      <Sheet open={Boolean(wrong)} onClose={() => setWrong(undefined)} title="Удалить платёж?" note={wrong ? `${num(wrong.amount)} сум, ${shortDate(wrong.paid_at)}` : undefined}>
        <Text>Удаляйте только ошибочную запись: срок оплаты пересчитается. Вернуть её будет нельзя.</Text>
        <ErrorNote error={remove.error} />
        <Button kind="danger" title="Удалить" busy={remove.isPending} onPress={() => remove.mutate(wrong!.id, { onSuccess: () => setWrong(undefined) })} />
        <Button kind="soft" title="Оставить" onPress={() => setWrong(undefined)} />
      </Sheet>
    </Screen>
  );
}

function reminder(m: Money) {
  if (m.plan === 'sessions') return `Напоминаю об оплате занятий. Цена одного занятия: ${num(m.price)} сум.`;
  return `Напоминаю об оплате абонемента: ${num(m.price)} сум${m.period_until ? `, срок ${shortDate(m.period_until)}` : ''}.`;
}

function PaySheet({ athlete, money, onClose }: { athlete: string; money: Money; onClose: () => void }) {
  const monthly = money.plan === 'monthly';
  const [quantity, setQuantity] = useState(monthly ? '1' : '8');
  const [method, setMethod] = useState<Enums<'payment_method'>>('cash');
  const pay = useAction(recordPayment);
  const n = parseNum(quantity);
  const max = monthly ? 24 : 100;
  const ok = n !== null && Number.isInteger(n) && n >= 1 && n <= max;
  const options = (monthly ? ['1', '3', '6', '12'] : ['1', '4', '8', '12']).map((x) =>
    [x, monthly ? plural(Number(x), 'месяц', 'месяца', 'месяцев') : plural(Number(x), 'занятие', 'занятия', 'занятий')] as const);
  return (
    <Sheet open onClose={onClose} title="Отметить оплату"
      note={monthly ? (money.period_until ? `Новый период начнётся с ${shortDate(money.period_until)}` : 'Период начнётся сегодня') : 'Занятия добавятся к остатку'}>
      <Chips options={options} selected={[quantity]} onToggle={setQuantity} />
      <Field label={monthly ? 'Месяцев' : 'Занятий'} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" error={ok ? null : `От 1 до ${max}`} />
      <Text v="note">Способ</Text>
      <Chips options={entries(METHODS)} selected={[method]} onToggle={setMethod} />
      <ErrorNote error={pay.error} />
      <Button kind="lime" title={ok ? `Оплачено: ${num(money.price * n)} сум` : 'Оплачено'} disabled={!ok} busy={pay.isPending}
        onPress={() => pay.mutate({ athlete, quantity: n!, method }, { onSuccess: onClose })} />
    </Sheet>
  );
}

function TermsSheet({ athlete, money, onClose }: { athlete: string; money?: Money; onClose: () => void }) {
  const me = useMe();
  const card = useQuery(coachesQuery).data?.find((c) => c.id === me.id);
  const [plan, setPlan] = useState<Enums<'payment_plan'>>(money?.plan ?? 'monthly');
  const [price, setPrice] = useState<string>();
  const save = useAction(saveTerms);
  // Подставляем прежнюю цену, а для нового ученика цену из карточки тренера.
  const known = money?.plan === plan ? money.price : plan === 'monthly' ? card?.price_month : card?.price_session;
  const text = price ?? (known === null || known === undefined ? '' : num(known));
  const n = parseNum(text);
  const ok = n !== null && Number.isInteger(n) && n >= 0 && n <= 1_000_000_000;
  return (
    <Sheet open onClose={onClose} title="Условия оплаты">
      <Chips options={[['monthly', 'Абонемент на месяц'], ['sessions', 'За занятия']] as const} selected={[plan]} onToggle={(p) => { setPlan(p); setPrice(undefined); }} />
      <Field label={plan === 'monthly' ? 'Цена за месяц, сум' : 'Цена занятия, сум'} value={text} onChangeText={setPrice} keyboardType="number-pad" error={text && !ok ? 'Целое число в сумах' : null} />
      <ErrorNote error={save.error} />
      <Button kind="lime" title="Сохранить" disabled={!ok} busy={save.isPending} onPress={() => save.mutate({ athlete_id: athlete, plan, price: n! }, { onSuccess: onClose })} />
    </Sheet>
  );
}

const REASONS = ['Пауза', 'Переезд', 'Травма', 'Другой тренер'].map((x) => [x, x] as const);

function EndSheet({ athlete, name, onClose }: { athlete: string; name: string; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const end = useAction(endCoaching);
  return (
    <Sheet open onClose={onClose} title="Завершить занятия?" note={name}>
      <Text>Будущие тренировки удалятся из календаря. История и платежи сохранятся, ученика можно вернуть.</Text>
      <Chips options={REASONS} selected={[reason]} onToggle={setReason} />
      <Field label="Причина" value={reason} onChangeText={setReason} maxLength={300} />
      <ErrorNote error={end.error} />
      <Button kind="danger" title="Завершить занятия" busy={end.isPending} onPress={() => end.mutate({ athlete, reason }, { onSuccess: onClose })} />
      <Button kind="soft" title="Отмена" onPress={onClose} />
    </Sheet>
  );
}

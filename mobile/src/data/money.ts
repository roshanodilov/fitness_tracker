import { queryOptions } from '@tanstack/react-query';

import { parse, shortDate, today } from '@/lib/calendar';
import type { Database, Enums } from '@/lib/database.types';
import { num, plural } from '@/lib/format';
import { supabase } from '@/lib/supabase';

/** Строка из payment_status. Пустые поля генератор типов не помечает, поэтому уточняем сами. */
type Raw = Database['public']['Functions']['payment_status']['Returns'][number];
export type Money = Pick<Raw, 'coach_id' | 'athlete_id' | 'plan' | 'price'> &
  { [K in 'period_from' | 'period_until']: string | null } & { [K in 'sessions_total' | 'sessions_left']: number | null };

export const moneyQuery = queryOptions({
  // Занятия списываются завершёнными тренировками, поэтому ключ начинается с workouts.
  queryKey: ['workouts', 'money'],
  queryFn: async () => (await supabase.rpc('payment_status').throwOnError()).data as Money[],
});

export const paymentsQuery = (coach: string, athlete: string) =>
  queryOptions({
    queryKey: ['payments', coach, athlete],
    queryFn: async () =>
      (await supabase.from('payments').select('*').eq('coach_id', coach).eq('athlete_id', athlete)
        .order('paid_at', { ascending: false }).order('created_at', { ascending: false }).throwOnError()).data,
  });

/** Все платежи человека: спортсмена или тренера. */
export const personPaymentsQuery = (side: 'coach' | 'athlete', id: string) =>
  queryOptions({
    queryKey: ['payments', side, id],
    queryFn: async () =>
      (await supabase.from('payments').select('*').eq(side === 'coach' ? 'coach_id' : 'athlete_id', id)
        .order('paid_at', { ascending: false }).order('created_at', { ascending: false }).throwOnError()).data,
  });

export const saveTerms = async (v: { athlete_id: string; plan: Enums<'payment_plan'>; price: number }) => {
  // Обновление и вставка раздельно: upsert потребовал бы права менять и ключи.
  const { data } = await supabase.from('payment_terms').update({ plan: v.plan, price: v.price }).eq('athlete_id', v.athlete_id).select('plan').throwOnError();
  if (!data.length) await supabase.from('payment_terms').insert(v).throwOnError();
};
export const recordPayment = async (v: { athlete: string; quantity: number; method: Enums<'payment_method'> }) =>
  supabase.rpc('record_payment', { athlete: v.athlete, quantity: v.quantity, pay_method: v.method, start_day: today() }).throwOnError();
export const deletePayment = async (id: string) => supabase.from('payments').delete().eq('id', id).throwOnError();
export const endCoaching = async (v: { athlete: string; reason: string }) => supabase.rpc('end_coaching', v).throwOnError();
export const resumeCoaching = async (athlete: string) => supabase.rpc('resume_coaching', { athlete }).throwOnError();

export const METHODS: Record<Enums<'payment_method'>, string> = { cash: 'Наличные', card: 'Карта', transfer: 'Перевод' };

export type PayState = 'over' | 'soon' | 'ok' | 'none' | 'gone';
export const PAY: Record<PayState, { label: string; tone: 'bad' | 'wait' | 'lime' | 'mute' }> = {
  over: { label: 'Просрочено', tone: 'bad' },
  soon: { label: 'Скоро', tone: 'wait' },
  ok: { label: 'Оплачено', tone: 'lime' },
  none: { label: 'Без условий', tone: 'mute' },
  gone: { label: 'Не занимается', tone: 'mute' },
};

const inDays = (day: string) => Math.round((parse(day).getTime() - parse(today()).getTime()) / 864e5);

/** Статус оплаты, пояснение и доля пройденного периода. */
export function payInfo(m: Money | undefined): { state: PayState; note: string; part: number } {
  if (!m) return { state: 'none', note: 'Укажите абонемент и цену', part: 0 };
  if (m.plan === 'sessions') {
    if (m.sessions_total === null || m.sessions_left === null) return { state: 'over', note: 'Занятия ещё не оплачены', part: 0 };
    const left = m.sessions_left;
    if (left < 0) return { state: 'over', note: `Проведено сверх оплаченных: ${-left}`, part: 1 };
    return {
      state: left === 0 ? 'over' : left <= 2 ? 'soon' : 'ok',
      note: left ? `Осталось ${left} из ${plural(m.sessions_total, 'занятия', 'занятий', 'занятий')}` : 'Занятия закончились',
      part: 1 - left / m.sessions_total,
    };
  }
  if (!m.period_from || !m.period_until) return { state: 'over', note: 'Ещё не оплачено', part: 0 };
  const days = inDays(m.period_until);
  const total = Math.max(1, days - inDays(m.period_from));
  const part = Math.min(1, Math.max(0, (total - days) / total));
  if (days < 0) return { state: 'over', note: `Просрочено на ${plural(-days, 'день', 'дня', 'дней')}`, part: 1 };
  if (days === 0) return { state: 'soon', note: 'Оплата сегодня', part: 1 };
  return { state: days <= 5 ? 'soon' : 'ok', note: `Срок ${shortDate(m.period_until)}, через ${plural(days, 'день', 'дня', 'дней')}`, part };
}

export const planLabel = (m: Money) => (m.plan === 'monthly' ? `Абонемент · ${num(m.price)} сум/мес` : `За занятия · ${num(m.price)} сум`);

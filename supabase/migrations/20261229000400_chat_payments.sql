-- Чат тренера со спортсменом и учёт оплат.

create type public.payment_plan as enum ('monthly', 'sessions');
create type public.payment_method as enum ('cash', 'card', 'transfer');

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null references public.athlete_profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id in (coach_id, athlete_id))
);
create index messages_pair_idx on public.messages (coach_id, athlete_id, created_at desc);
create index messages_athlete_idx on public.messages (athlete_id);
create index messages_sender_idx on public.messages (sender_id);

-- Условия оплаты по каждой паре. Суммы в сумах.
create table public.payment_terms (
  coach_id uuid not null default auth.uid() references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null references public.athlete_profiles (id) on delete cascade,
  plan public.payment_plan not null default 'monthly',
  -- За месяц или за одно занятие, смотря по plan.
  price int not null check (price >= 0),
  primary key (coach_id, athlete_id)
);
create index payment_terms_athlete_idx on public.payment_terms (athlete_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null references public.athlete_profiles (id) on delete cascade,
  plan public.payment_plan not null,
  amount int not null check (amount >= 0),
  method public.payment_method not null,
  -- Помесячно: оплаченный период, конец не входит. За занятия: их число.
  period_from date,
  period_until date,
  sessions int check (sessions between 1 and 1000),
  paid_at date not null default current_date,
  created_at timestamptz not null default now(),
  check (
    (plan = 'monthly' and period_from is not null and period_until is not null
      and period_until > period_from and sessions is null)
    or (plan = 'sessions' and sessions is not null and period_from is null and period_until is null)
  )
);
create index payments_pair_idx on public.payments (coach_id, athlete_id, paid_at desc);
create index payments_athlete_idx on public.payments (athlete_id);

alter table public.messages enable row level security;
alter table public.payment_terms enable row level security;
alter table public.payments enable row level security;

grant select, insert (coach_id, athlete_id, body), update (read_at) on public.messages to authenticated;
grant select, insert (athlete_id, plan, price), update (plan, price) on public.payment_terms to authenticated;
grant select, insert (athlete_id, plan, amount, method, period_from, period_until, sessions, paid_at), delete
  on public.payments to authenticated;

-- Переписку видят только двое участников. Администратор её не читает.
create policy "читать свою переписку" on public.messages for select to authenticated using (
  (select private.is_active()) and (select auth.uid()) in (coach_id, athlete_id)
);
create policy "писать своему тренеру или ученику" on public.messages for insert to authenticated with check (
  sender_id = (select auth.uid())
  and ((athlete_id = (select auth.uid()) and private.is_my_coach(coach_id))
    or (coach_id = (select auth.uid()) and private.coaches(athlete_id)))
);
create policy "отмечать входящие прочитанными" on public.messages for update to authenticated
using (
  (select private.is_active()) and (select auth.uid()) in (coach_id, athlete_id) and sender_id <> (select auth.uid())
) with check (true);

create policy "читать условия оплаты" on public.payment_terms for select to authenticated using (
  ((select private.is_active()) and (select auth.uid()) in (coach_id, athlete_id)) or (select private.has_role('admin'))
);
create policy "тренер задаёт условия" on public.payment_terms for insert to authenticated
with check (coach_id = (select auth.uid()) and private.coaches(athlete_id));
create policy "тренер меняет условия" on public.payment_terms for update to authenticated
using (coach_id = (select auth.uid()) and private.coaches(athlete_id))
with check (coach_id = (select auth.uid()));

create policy "читать оплаты" on public.payments for select to authenticated using (
  ((select private.is_active()) and (select auth.uid()) in (coach_id, athlete_id)) or (select private.has_role('admin'))
);
create policy "тренер записывает оплату" on public.payments for insert to authenticated
with check (coach_id = (select auth.uid()) and private.ever_coached(athlete_id));
create policy "тренер удаляет ошибочную запись" on public.payments for delete to authenticated
using (coach_id = (select auth.uid()) and (select private.has_role('coach')));

-- Новые сообщения приходят в открытое приложение без обновления.
alter publication supabase_realtime add table public.messages;

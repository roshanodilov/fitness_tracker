-- Прогресс, питание, напоминания и цели. Данные принадлежат спортсмену,
-- тренер видит их, пока ведёт этого спортсмена.

create type public.meal_kind as enum ('breakfast', 'lunch', 'snack', 'dinner');
create type public.reminder_kind as enum ('meal', 'supplement');
create type public.goal_metric as enum ('body_weight', 'exercise_weight', 'daily_steps');

create table public.body_weights (
  athlete_id uuid not null default auth.uid() references public.athlete_profiles (id) on delete cascade,
  day date not null,
  kg numeric(5, 2) not null check (kg between 20 and 400),
  primary key (athlete_id, day)
);

create table public.daily_activity (
  athlete_id uuid not null default auth.uid() references public.athlete_profiles (id) on delete cascade,
  day date not null,
  steps int not null default 0 check (steps between 0 and 200000),
  active_kcal int not null default 0 check (active_kcal between 0 and 20000),
  water_ml int not null default 0 check (water_ml between 0 and 20000),
  primary key (athlete_id, day)
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null default auth.uid() references public.athlete_profiles (id) on delete cascade,
  day date not null,
  kind public.meal_kind not null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  kcal int not null check (kcal between 0 and 10000),
  protein numeric(6, 1) not null default 0 check (protein between 0 and 1000),
  fat numeric(6, 1) not null default 0 check (fat between 0 and 1000),
  carbs numeric(6, 1) not null default 0 check (carbs between 0 and 1000),
  created_at timestamptz not null default now()
);
create index meals_athlete_day_idx on public.meals (athlete_id, day);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null default auth.uid() references public.athlete_profiles (id) on delete cascade,
  kind public.reminder_kind not null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  at_time time not null,
  enabled boolean not null default true,
  unique (id, athlete_id)
);
create index reminders_athlete_idx on public.reminders (athlete_id, at_time);

-- Отметка «принял» за конкретный день.
create table public.reminder_logs (
  reminder_id uuid not null,
  athlete_id uuid not null default auth.uid(),
  day date not null,
  primary key (reminder_id, day),
  foreign key (reminder_id, athlete_id) references public.reminders (id, athlete_id) on delete cascade
);
create index reminder_logs_athlete_idx on public.reminder_logs (athlete_id, day);

-- Дневные нормы и цели ставит тренер.
create table public.daily_targets (
  athlete_id uuid primary key references public.athlete_profiles (id) on delete cascade,
  steps int not null default 10000 check (steps between 0 and 100000),
  water_ml int not null default 2500 check (water_ml between 0 and 20000),
  kcal int check (kcal between 500 and 10000),
  protein int check (protein between 0 and 1000),
  fat int check (fat between 0 and 1000),
  carbs int check (carbs between 0 and 2000)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athlete_profiles (id) on delete cascade,
  coach_id uuid default auth.uid() references public.coach_profiles (id) on delete set null,
  metric public.goal_metric not null,
  exercise_id uuid references public.exercises (id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  start_value numeric(8, 2) not null,
  target_value numeric(8, 2) not null,
  deadline date,
  created_at timestamptz not null default now(),
  check (target_value <> start_value),
  check (exercise_id is null or metric = 'exercise_weight')
);
create index goals_athlete_idx on public.goals (athlete_id);
create index goals_coach_idx on public.goals (coach_id);
create index goals_exercise_idx on public.goals (exercise_id);

create function private.can_read_athlete(athlete uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (athlete = auth.uid() and private.is_active()) or private.coaches(athlete) or private.has_role('admin')
$$;
grant execute on function private.can_read_athlete to authenticated;

alter table public.daily_targets enable row level security;
alter table public.goals enable row level security;
grant select on public.daily_targets, public.goals to authenticated;
grant insert, update on public.daily_targets to authenticated;
grant insert (athlete_id, metric, exercise_id, name, start_value, target_value, deadline),
  update (name, start_value, target_value, deadline), delete on public.goals to authenticated;

create policy "читать нормы" on public.daily_targets for select to authenticated
using (private.can_read_athlete(athlete_id));
create policy "тренер задаёт нормы" on public.daily_targets for insert to authenticated
with check (private.coaches(athlete_id));
create policy "тренер меняет нормы" on public.daily_targets for update to authenticated
using (private.coaches(athlete_id)) with check (private.coaches(athlete_id));

create policy "читать цели" on public.goals for select to authenticated using (private.can_read_athlete(athlete_id));
create policy "тренер ставит цели" on public.goals for insert to authenticated with check (
  private.coaches(athlete_id)
  and (exercise_id is null or exists (
    select 1 from public.exercises e where e.id = exercise_id and e.coach_id = (select auth.uid())
  ))
);
create policy "тренер меняет цели" on public.goals for update to authenticated
using (private.coaches(athlete_id)) with check (private.coaches(athlete_id));
create policy "тренер удаляет цели" on public.goals for delete to authenticated using (private.coaches(athlete_id));

-- Пять таблиц с одинаковыми правами: пишет сам спортсмен, читают он, его тренер и администратор.
do $$
declare
  t text;
begin
  foreach t in array array['body_weights', 'daily_activity', 'meals', 'reminders', 'reminder_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "читать" on public.%I for select to authenticated
      using (private.can_read_athlete(athlete_id))', t);
    execute format('create policy "добавлять своё" on public.%I for insert to authenticated
      with check (athlete_id = (select auth.uid()) and (select private.has_role(''athlete'')))', t);
    execute format('create policy "менять своё" on public.%I for update to authenticated
      using (athlete_id = (select auth.uid()) and (select private.has_role(''athlete'')))
      with check (athlete_id = (select auth.uid()))', t);
    execute format('create policy "удалять своё" on public.%I for delete to authenticated
      using (athlete_id = (select auth.uid()) and (select private.has_role(''athlete'')))', t);
  end loop;
end $$;

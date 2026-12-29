-- Установка базы «Подход» в новый проект Supabase. Собрано из supabase/migrations, вручную не править.
-- SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

-- ===== 20261229000100_access.sql =====

-- Доступ и роли: регистрация, проверка администратором, заявки тренеру.
--
-- Правила:
--   * роль и статус пользователь сам себе поменять не может, это делает администратор;
--   * отключённый или непроверенный пользователь видит только собственный профиль;
--   * контакты и анкету спортсмена видят он сам, его тренер и администратор.

-- Схема private не публикуется через API: здесь живут проверки прав.
create schema private;
grant usage on schema private to authenticated;

-- По умолчанию ничего не открываем: каждая таблица ниже выдаёт права явно.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

create type public.app_role as enum ('athlete', 'coach', 'admin');
create type public.access_status as enum ('pending', 'active', 'rejected', 'disabled');
create type public.request_kind as enum ('join', 'trial');
create type public.request_status as enum ('sent', 'accepted', 'declined', 'cancelled');
create type public.athlete_goal as enum ('gain', 'lose', 'strength', 'relief', 'health');

-- ---------- таблицы ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  -- Роль выдаёт администратор. Пока её нет, пользователь ждёт проверки.
  role public.app_role,
  status public.access_status not null default 'pending',
  created_at timestamptz not null default now(),
  check (status <> 'active' or role is not null)
);
create index profiles_status_idx on public.profiles (status, created_at);

-- То, что нельзя показывать всем: контакты и заявка на роль.
create table public.profile_private (
  id uuid primary key references public.profiles (id) on delete cascade,
  phone text not null default '' check (char_length(phone) <= 30),
  telegram text not null default '' check (char_length(telegram) <= 40),
  wants_role public.app_role not null default 'athlete' check (wants_role <> 'admin'),
  signup_note text not null default '' check (char_length(signup_note) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);
create index profile_private_reviewed_by_idx on public.profile_private (reviewed_by);

create table public.coach_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  bio text not null default '' check (char_length(bio) <= 1000),
  specialties text[] not null default '{}' check (cardinality(specialties) <= 10),
  years_experience int not null default 0 check (years_experience between 0 and 70),
  -- Цены в сумах. NULL означает «не указана».
  price_month int check (price_month >= 0),
  price_session int check (price_session >= 0),
  price_trial int check (price_trial >= 0),
  -- Пересчитываются триггером по отзывам.
  rating_avg numeric(3, 2),
  rating_count int not null default 0
);

create table public.athlete_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date check (birth_date > '1900-01-01'),
  height_cm int check (height_cm between 80 and 250),
  goal public.athlete_goal,
  experience text not null default '' check (char_length(experience) <= 200),
  injuries text not null default '' check (char_length(injuries) <= 1000)
);

create table public.coach_requests (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  coach_id uuid not null references public.coach_profiles (id) on delete cascade,
  kind public.request_kind not null,
  goal public.athlete_goal not null,
  message text not null default '' check (char_length(message) <= 500),
  status public.request_status not null default 'sent',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (athlete_id <> coach_id)
);
create unique index coach_requests_one_open on public.coach_requests (athlete_id, coach_id) where status = 'sent';
create index coach_requests_coach_idx on public.coach_requests (coach_id, status, created_at desc);

-- Связь «тренер – спортсмен». Завершённые связи остаются ради истории.
create table public.coach_athletes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  is_trial boolean not null default false,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.profiles (id) on delete set null,
  end_reason text check (char_length(end_reason) <= 300)
);
-- У спортсмена один действующий тренер.
create unique index coach_athletes_one_active on public.coach_athletes (athlete_id) where ended_at is null;
create index coach_athletes_coach_idx on public.coach_athletes (coach_id, athlete_id);
create index coach_athletes_ended_by_idx on public.coach_athletes (ended_by);

create table public.coach_reviews (
  coach_id uuid not null references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  primary key (coach_id, athlete_id)
);
create index coach_reviews_athlete_idx on public.coach_reviews (athlete_id);

-- ---------- проверки прав ----------
-- security definer, чтобы политики не зацикливались на самих себе.

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;

create function private.has_role(wanted public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and status = 'active' and role = wanted
  )
$$;

-- Текущий пользователь сейчас тренирует этого спортсмена.
create function private.coaches(athlete uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('coach') and exists (
    select 1 from public.coach_athletes
    where coach_id = auth.uid() and athlete_id = athlete and ended_at is null
  )
$$;

-- Тренирует сейчас или тренировал раньше.
create function private.ever_coached(athlete uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('coach') and exists (
    select 1 from public.coach_athletes where coach_id = auth.uid() and athlete_id = athlete
  )
$$;

-- Этот тренер сейчас ведёт текущего пользователя.
create function private.is_my_coach(coach uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('athlete') and exists (
    select 1 from public.coach_athletes
    where athlete_id = auth.uid() and coach_id = coach and ended_at is null
  )
$$;

-- Спортсмен отправлял текущему тренеру заявку, на которую ещё нет ответа.
create function private.asked_me(athlete uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('coach') and exists (
    select 1 from public.coach_requests
    where coach_id = auth.uid() and athlete_id = athlete and status = 'sent'
  )
$$;

create function private.is_active_coach(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = who and role = 'coach' and status = 'active')
$$;

-- ---------- триггеры ----------

-- Новый пользователь всегда ждёт проверки. Желаемая роль остаётся пожеланием.
create function private.on_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(left(trim(meta ->> 'full_name'), 80), ''), 'Без имени'));

  insert into public.profile_private (id, phone, telegram, wants_role, signup_note)
  values (
    new.id,
    left(coalesce(meta ->> 'phone', ''), 30),
    left(coalesce(meta ->> 'telegram', ''), 40),
    case when meta ->> 'wants_role' = 'coach' then 'coach' else 'athlete' end::public.app_role,
    left(coalesce(meta ->> 'signup_note', ''), 500)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function private.on_user_created();

create function private.refresh_coach_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.coach_id else new.coach_id end;
begin
  update public.coach_profiles set
    rating_avg = (select round(avg(rating), 2) from public.coach_reviews where coach_id = target),
    rating_count = (select count(*) from public.coach_reviews where coach_id = target)
  where id = target;
  return null;
end $$;

create trigger coach_reviews_rating after insert or update or delete on public.coach_reviews
for each row execute function private.refresh_coach_rating();

-- ---------- политики ----------

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.coach_profiles enable row level security;
alter table public.athlete_profiles enable row level security;
alter table public.coach_requests enable row level security;
alter table public.coach_athletes enable row level security;
alter table public.coach_reviews enable row level security;

grant select on public.profiles, public.profile_private, public.coach_profiles, public.athlete_profiles,
  public.coach_requests, public.coach_athletes, public.coach_reviews to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant update (phone, telegram) on public.profile_private to authenticated;
grant update (bio, specialties, years_experience, price_month, price_session, price_trial)
  on public.coach_profiles to authenticated;
grant update (birth_date, height_cm, goal, experience, injuries) on public.athlete_profiles to authenticated;
grant insert (coach_id, kind, goal, message) on public.coach_requests to authenticated;
grant insert (coach_id, rating, body), update (rating, body), delete on public.coach_reviews to authenticated;

create policy "читать: себя, свои связи, тренеров, администратор всех" on public.profiles
for select to authenticated using (
  id = (select auth.uid())
  or (select private.has_role('admin'))
  or ((select private.is_active()) and role = 'coach' and status = 'active')
  or private.is_my_coach(id)
  or private.ever_coached(id)
  or private.asked_me(id)
);
create policy "менять своё имя" on public.profiles
for update to authenticated using (id = (select auth.uid()) and (select private.is_active()))
with check (id = (select auth.uid()));

create policy "читать контакты" on public.profile_private
for select to authenticated using (
  id = (select auth.uid())
  or (select private.has_role('admin'))
  or private.is_my_coach(id)
  or private.ever_coached(id)
);
create policy "менять свои контакты" on public.profile_private
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "каталог тренеров" on public.coach_profiles
for select to authenticated using (
  id = (select auth.uid())
  or (select private.has_role('admin'))
  or ((select private.is_active()) and private.is_active_coach(id))
);
create policy "тренер правит свою карточку" on public.coach_profiles
for update to authenticated using (id = (select auth.uid()) and (select private.has_role('coach')))
with check (id = (select auth.uid()));

create policy "читать анкету" on public.athlete_profiles
for select to authenticated using (
  id = (select auth.uid())
  or (select private.has_role('admin'))
  or private.ever_coached(id)
);
create policy "спортсмен правит свою анкету" on public.athlete_profiles
for update to authenticated using (id = (select auth.uid()) and (select private.has_role('athlete')))
with check (id = (select auth.uid()));

create policy "читать свои заявки" on public.coach_requests
for select to authenticated using (
  (select private.is_active())
  and (athlete_id = (select auth.uid()) or coach_id = (select auth.uid()) or (select private.has_role('admin')))
);
create policy "спортсмен отправляет заявку" on public.coach_requests
for insert to authenticated with check (
  athlete_id = (select auth.uid())
  and (select private.has_role('athlete'))
  and private.is_active_coach(coach_id)
  and not private.is_my_coach(coach_id)
);

create policy "читать свои связи" on public.coach_athletes
for select to authenticated using (
  (select private.is_active())
  and (athlete_id = (select auth.uid()) or coach_id = (select auth.uid()) or (select private.has_role('admin')))
);

create policy "отзывы видны всем проверенным" on public.coach_reviews
for select to authenticated using ((select private.is_active()));
create policy "отзыв пишет ученик тренера" on public.coach_reviews
for insert to authenticated with check (
  athlete_id = (select auth.uid())
  and (select private.has_role('athlete'))
  and exists (
    select 1 from public.coach_athletes l
    where l.coach_id = coach_reviews.coach_id and l.athlete_id = (select auth.uid())
  )
);
create policy "править свой отзыв" on public.coach_reviews
for update to authenticated using (athlete_id = (select auth.uid()) and (select private.is_active()))
with check (athlete_id = (select auth.uid()));
create policy "удалить свой отзыв" on public.coach_reviews
for delete to authenticated using (
  (athlete_id = (select auth.uid()) and (select private.is_active())) or (select private.has_role('admin'))
);

-- ---------- действия ----------
-- Всё, что меняет роль, доступ или связь, идёт через эти функции.

-- Решение по регистрации. new_role = NULL означает отказ.
create function public.review_user(user_id uuid, new_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then
    raise exception 'Доступно только администратору' using errcode = '42501';
  end if;
  if new_role = 'admin' then
    raise exception 'Администратора так назначить нельзя' using errcode = '22023';
  end if;

  update public.profiles
  set role = new_role, status = case when new_role is null then 'rejected' else 'active' end::public.access_status
  where id = user_id and status in ('pending', 'rejected');
  if not found then
    raise exception 'Заявка уже обработана' using errcode = 'P0002';
  end if;

  update public.profile_private set reviewed_at = now(), reviewed_by = auth.uid() where id = user_id;
  if new_role = 'coach' then
    insert into public.coach_profiles (id) values (user_id) on conflict do nothing;
  elsif new_role = 'athlete' then
    insert into public.athlete_profiles (id) values (user_id) on conflict do nothing;
  end if;
end $$;

-- Включить или отключить доступ уже проверенному пользователю.
create function public.set_user_access(user_id uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then
    raise exception 'Доступно только администратору' using errcode = '42501';
  end if;
  update public.profiles
  set status = case when enabled then 'active' else 'disabled' end::public.access_status
  where id = user_id and role in ('athlete', 'coach') and status in ('active', 'disabled');
  if not found then
    raise exception 'Пользователь не найден' using errcode = 'P0002';
  end if;
end $$;

-- Тренер принимает или отклоняет заявку.
create function public.decide_request(request_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  req public.coach_requests;
begin
  if not private.has_role('coach') then
    raise exception 'Доступно только тренеру' using errcode = '42501';
  end if;
  select * into req from public.coach_requests
  where id = request_id and coach_id = auth.uid() and status = 'sent' for update;
  if not found then
    raise exception 'Заявка уже обработана' using errcode = 'P0002';
  end if;

  update public.coach_requests
  set status = case when accept then 'accepted' else 'declined' end::public.request_status, decided_at = now()
  where id = request_id;
  if not accept then
    return;
  end if;

  if not exists (select 1 from public.profiles where id = req.athlete_id and role = 'athlete' and status = 'active') then
    raise exception 'У спортсмена сейчас нет доступа' using errcode = 'P0001';
  end if;
  begin
    insert into public.coach_athletes (coach_id, athlete_id, is_trial)
    values (req.coach_id, req.athlete_id, req.kind = 'trial');
  exception when unique_violation then
    raise exception 'Спортсмен уже занимается с тренером' using errcode = 'P0001';
  end;

  update public.athlete_profiles set goal = coalesce(goal, req.goal) where id = req.athlete_id;
  -- Тренер найден, остальные открытые заявки больше не нужны.
  update public.coach_requests set status = 'cancelled', decided_at = now()
  where athlete_id = req.athlete_id and status = 'sent';
end $$;

-- Спортсмен отзывает свою заявку.
create function public.cancel_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.coach_requests set status = 'cancelled', decided_at = now()
  where id = request_id and athlete_id = auth.uid() and status = 'sent' and private.is_active();
  if not found then
    raise exception 'Заявка уже обработана' using errcode = 'P0002';
  end if;
end $$;

grant execute on all functions in schema private to authenticated;
revoke execute on function private.on_user_created(), private.refresh_coach_rating() from authenticated;
grant execute on function public.review_user, public.set_user_access, public.decide_request, public.cancel_request
  to authenticated;

-- Первый администратор назначается вручную из SQL-редактора Supabase:
--   select private.make_admin('почта@пример.com');
create function private.make_admin(admin_email text) returns void
language plpgsql set search_path = '' as $$
begin
  update public.profiles set role = 'admin', status = 'active'
  where id = (select id from auth.users where email = lower(admin_email));
  if not found then
    raise exception 'Сначала зарегистрируйтесь в приложении с почтой %', admin_email;
  end if;
end $$;
revoke execute on function private.make_admin from public, anon, authenticated;

-- ===== 20261229000200_training.sql =====

-- Тренировки: библиотека упражнений тренера, программы, календарь и подходы.

create type public.exercise_unit as enum ('reps', 'seconds');
create type public.muscle_group as enum ('chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio');
create type public.workout_status as enum
  ('pending', 'confirmed', 'move_requested', 'in_progress', 'done', 'missed');

-- ---------- упражнения ----------

-- Базовый набор. При выдаче роли копируется тренеру, дальше тот правит свою копию.
create table private.exercise_catalog (
  position int primary key,
  name text not null,
  muscle_group public.muscle_group not null,
  muscles text not null,
  unit public.exercise_unit not null,
  default_sets int not null,
  default_reps int not null,
  default_weight numeric(6, 2) not null,
  technique text[] not null,
  mistakes text[] not null,
  breathing text not null
);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.coach_profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  muscle_group public.muscle_group not null,
  muscles text not null default '' check (char_length(muscles) <= 200),
  unit public.exercise_unit not null default 'reps',
  default_sets int not null default 3 check (default_sets between 1 and 20),
  -- Повторы или секунды, смотря по unit.
  default_reps int not null default 10 check (default_reps between 1 and 3600),
  default_weight numeric(6, 2) not null default 0 check (default_weight between 0 and 1000),
  technique text[] not null default '{}',
  mistakes text[] not null default '{}',
  breathing text not null default '' check (char_length(breathing) <= 300),
  video_url text not null default '' check (video_url = '' or video_url ~* '^https?://'),
  is_custom boolean not null default true,
  created_at timestamptz not null default now(),
  -- Цель для составных ключей: чужое упражнение в программу не попадёт.
  unique (id, coach_id)
);
create index exercises_coach_idx on public.exercises (coach_id, name);

-- ---------- программы (шаблоны) ----------

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.coach_profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (id, coach_id)
);
create index programs_coach_idx on public.programs (coach_id);

create table public.program_exercises (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null,
  exercise_id uuid not null,
  coach_id uuid not null default auth.uid(),
  position int not null check (position >= 0),
  sets int not null check (sets between 1 and 20),
  reps int not null check (reps between 1 and 3600),
  weight numeric(6, 2) not null default 0 check (weight between 0 and 1000),
  foreign key (program_id, coach_id) references public.programs (id, coach_id) on delete cascade,
  -- Упражнение, которое стоит в программе, удалить нельзя. Проверка отложена до
  -- конца транзакции, чтобы удаление самого тренера не упиралось в порядок каскадов.
  foreign key (exercise_id, coach_id) references public.exercises (id, coach_id)
    deferrable initially deferred
);
create index program_exercises_program_idx on public.program_exercises (program_id, position);
create index program_exercises_exercise_idx on public.program_exercises (exercise_id);

-- ---------- тренировки в календаре ----------

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coach_profiles (id) on delete cascade,
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  -- Из какого шаблона собрана. Состав копируется, поэтому правка дня не трогает шаблон.
  program_id uuid references public.programs (id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  day date not null,
  status public.workout_status not null default 'pending',
  arrival_time time,
  coach_note text not null default '' check (char_length(coach_note) <= 1000),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index workouts_athlete_day_idx on public.workouts (athlete_id, day);
create index workouts_coach_day_idx on public.workouts (coach_id, day);
create index workouts_program_idx on public.workouts (program_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  position int not null check (position >= 0),
  -- Копия на момент назначения: история не меняется вместе с библиотекой.
  name text not null,
  unit public.exercise_unit not null,
  technique text[] not null default '{}',
  mistakes text[] not null default '{}',
  breathing text not null default '',
  video_url text not null default ''
);
create index workout_exercises_workout_idx on public.workout_exercises (workout_id, position);
create index workout_exercises_exercise_idx on public.workout_exercises (exercise_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  position int not null check (position >= 0),
  target_reps int not null check (target_reps between 1 and 3600),
  target_weight numeric(6, 2) not null default 0 check (target_weight between 0 and 1000),
  -- Что сделано на самом деле.
  reps int check (reps between 0 and 3600),
  weight numeric(6, 2) check (weight between 0 and 1000),
  done_at timestamptz,
  unique (workout_exercise_id, position)
);

-- ---------- политики ----------

create function private.can_read_workout(wid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and exists (
    select 1 from public.workouts w
    where w.id = wid and (w.athlete_id = auth.uid() or w.coach_id = auth.uid() or private.has_role('admin'))
  )
$$;

create function private.workout_of_exercise(weid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select workout_id from public.workout_exercises where id = weid
$$;

grant execute on function private.can_read_workout, private.workout_of_exercise to authenticated;

alter table private.exercise_catalog enable row level security;
alter table public.exercises enable row level security;
alter table public.programs enable row level security;
alter table public.program_exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

grant select, delete on public.exercises, public.programs, public.program_exercises to authenticated;
grant insert (name, muscle_group, muscles, unit, default_sets, default_reps, default_weight, technique, mistakes,
  breathing, video_url), update (name, muscle_group, muscles, unit, default_sets, default_reps, default_weight,
  technique, mistakes, breathing, video_url) on public.exercises to authenticated;
grant insert (name), update (name) on public.programs to authenticated;
grant insert (program_id, exercise_id, position, sets, reps, weight), update (position, sets, reps, weight)
  on public.program_exercises to authenticated;
-- Тренировки пока только читаются. Назначение, подтверждение и отметка подходов
-- появятся вместе с экранами календаря как функции с проверкой переходов статуса.
grant select on public.workouts, public.workout_exercises, public.workout_sets to authenticated;

create policy "тренер владеет упражнениями" on public.exercises for all to authenticated
using (coach_id = (select auth.uid()) and (select private.has_role('coach')))
with check (coach_id = (select auth.uid()) and (select private.has_role('coach')));
create policy "тренер владеет программами" on public.programs for all to authenticated
using (coach_id = (select auth.uid()) and (select private.has_role('coach')))
with check (coach_id = (select auth.uid()) and (select private.has_role('coach')));
create policy "тренер владеет составом программ" on public.program_exercises for all to authenticated
using (coach_id = (select auth.uid()) and (select private.has_role('coach')))
with check (coach_id = (select auth.uid()) and (select private.has_role('coach')));

create policy "читать свои тренировки" on public.workouts for select to authenticated using (
  (select private.is_active())
  and (athlete_id = (select auth.uid()) or coach_id = (select auth.uid()) or (select private.has_role('admin')))
);
create policy "читать состав своих тренировок" on public.workout_exercises for select to authenticated
using (private.can_read_workout(workout_id));
create policy "читать подходы своих тренировок" on public.workout_sets for select to authenticated
using (private.can_read_workout(private.workout_of_exercise(workout_exercise_id)));

-- ---------- стартовая библиотека тренера ----------

create function private.on_coach_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.exercises (coach_id, name, muscle_group, muscles, unit, default_sets, default_reps,
    default_weight, technique, mistakes, breathing, is_custom)
  select new.id, name, muscle_group, muscles, unit, default_sets, default_reps,
    default_weight, technique, mistakes, breathing, false
  from private.exercise_catalog order by position;
  return new;
end $$;
revoke execute on function private.on_coach_created from public, anon, authenticated;

create trigger on_coach_created after insert on public.coach_profiles
for each row execute function private.on_coach_created();

insert into private.exercise_catalog values
(1, 'Жим штанги лёжа', 'chest', 'Грудь · Трицепс', 'reps', 4, 8, 60,
  array['Сведи и опусти лопатки, сохрани небольшой прогиб в груди', 'Хват чуть шире плеч, запястья над локтями', 'Опускай гриф на низ груди, локти под 45° к корпусу', 'Выжимай вверх и чуть к голове, стопы давят в пол'],
  array['Отбив штанги от груди', 'Локти разведены под 90°', 'Таз отрывается от скамьи'], 'Вдох при опускании, выдох на подъёме'),
(2, 'Жим гантелей на наклонной', 'chest', 'Верх груди · Плечи', 'reps', 3, 12, 20,
  array['Угол скамьи 30–45°', 'Опускай гантели до уровня груди, локти чуть ниже плеч', 'Наверху не стукай гантелями друг о друга'],
  array['Слишком крутой угол уводит нагрузку в плечи', 'Рывок из нижней точки'], 'Вдох вниз, выдох вверх'),
(3, 'Сведение в кроссовере', 'chest', 'Грудь', 'reps', 3, 12, 20,
  array['Шаг вперёд, корпус слегка наклонён', 'Руки чуть согнуты, угол в локтях не меняется', 'Своди руки по дуге и задержись на секунду'],
  array['Сгибание рук превращает движение в жим', 'Рывки большим весом'], 'Выдох при сведении'),
(4, 'Отжимания на брусьях', 'chest', 'Грудь · Трицепс', 'reps', 3, 10, 0,
  array['Корпус слегка наклонён вперёд', 'Опускайся до угла 90° в локтях', 'Плечи опущены, не тяни их к ушам'],
  array['Слишком глубокое опускание', 'Раскачка ногами'], 'Вдох вниз, выдох вверх'),
(5, 'Разгибания на блоке', 'arms', 'Трицепс', 'reps', 3, 12, 20,
  array['Локти прижаты к корпусу и неподвижны', 'Разгибай до полного выпрямления', 'Возвращай рукоять медленно'],
  array['Локти уходят вперёд', 'Помощь корпусом'], 'Выдох при разгибании'),
(6, 'Жим штанги стоя', 'shoulders', 'Плечи · Трицепс', 'reps', 3, 12, 20,
  array['Хват на ширине плеч, гриф лежит на ладонях', 'Напряги пресс и ягодицы', 'Жми вертикально, пропуская гриф мимо лица'],
  array['Прогиб в пояснице', 'Подброс ногами'], 'Вдох перед жимом, выдох наверху'),
(7, 'Махи гантелями в стороны', 'shoulders', 'Средняя дельта', 'reps', 3, 12, 20,
  array['Лёгкий наклон вперёд, локти чуть согнуты', 'Поднимай до уровня плеч', 'Мизинец чуть выше большого пальца'],
  array['Раскачка корпусом', 'Подъём плеч к ушам'], 'Выдох при подъёме'),
(8, 'Приседания со штангой', 'legs', 'Квадрицепс · Ягодицы', 'reps', 4, 8, 60,
  array['Стопы на ширине плеч, носки чуть развёрнуты', 'Таз назад и вниз, колени по линии носков', 'Спина нейтральная, взгляд вперёд', 'Опускайся до параллели или чуть ниже'],
  array['Колени заваливаются внутрь', 'Отрыв пяток от пола', 'Округление поясницы внизу'], 'Вдох и задержка внизу, выдох после сложной точки'),
(9, 'Румынская тяга', 'legs', 'Бицепс бедра · Ягодицы', 'reps', 3, 12, 20,
  array['Ноги слегка согнуты, угол в коленях не меняется', 'Отводи таз назад, гриф скользит по бёдрам', 'Опускай до растяжения задней поверхности'],
  array['Круглая спина', 'Штанга далеко от ног'], 'Вдох вниз, выдох вверх'),
(10, 'Жим ногами', 'legs', 'Квадрицепс · Ягодицы', 'reps', 3, 12, 20,
  array['Поясница прижата к спинке', 'Стопы по центру платформы на ширине плеч', 'Не выпрямляй колени до замка'],
  array['Отрыв таза внизу', 'Колени сводятся внутрь'], 'Выдох при выжиме'),
(11, 'Выпады с гантелями', 'legs', 'Ноги · Ягодицы', 'reps', 3, 12, 20,
  array['Широкий шаг, корпус вертикально', 'Колено задней ноги почти касается пола', 'Толкайся пяткой передней ноги'],
  array['Колено далеко за носком', 'Узкая постановка, теряется баланс'], 'Выдох при подъёме'),
(12, 'Подъёмы на носки', 'legs', 'Икры', 'reps', 3, 12, 20,
  array['Полная амплитуда с растяжением внизу', 'Пауза наверху на секунду'],
  array['Короткие пружинящие повторы'], 'Дыши ровно'),
(13, 'Становая тяга', 'back', 'Спина · Ноги', 'reps', 4, 5, 80,
  array['Гриф над серединой стопы', 'Спина прямая, плечи чуть впереди грифа', 'Встаёшь ногами и тазом одновременно, гриф идёт по ногам', 'Наверху не отклоняйся назад'],
  array['Круглая спина', 'Рывок руками', 'Гриф уходит от ног'], 'Вдох и напряжение пресса перед подъёмом'),
(14, 'Подтягивания', 'back', 'Широчайшие · Бицепс', 'reps', 4, 8, 0,
  array['Начни движение с опускания лопаток', 'Тянись грудью к перекладине', 'Опускайся под контролем до прямых рук'],
  array['Раскачка', 'Неполная амплитуда'], 'Выдох при подтягивании'),
(15, 'Тяга штанги в наклоне', 'back', 'Спина', 'reps', 3, 12, 20,
  array['Наклон около 45°, спина прямая', 'Тяни гриф к низу живота', 'Своди лопатки в верхней точке'],
  array['Рывки корпусом', 'Округлённая спина'], 'Выдох при тяге'),
(16, 'Тяга верхнего блока', 'back', 'Широчайшие', 'reps', 3, 12, 20,
  array['Грудь вперёд, лёгкий отклон назад', 'Тяни к верху груди, локти вниз'],
  array['Тяга за голову', 'Сильный отклон корпусом'], 'Выдох при тяге'),
(17, 'Подъём штанги на бицепс', 'arms', 'Бицепс', 'reps', 3, 12, 20,
  array['Локти прижаты к корпусу', 'Поднимай без раскачки', 'Опускай медленно, 2–3 секунды'],
  array['Читинг корпусом', 'Локти уходят вперёд'], 'Выдох при подъёме'),
(18, 'Планка', 'core', 'Пресс · Кор', 'seconds', 3, 45, 0,
  array['Тело в одну линию от головы до пяток', 'Пресс и ягодицы напряжены', 'Локти под плечами'],
  array['Провисание поясницы', 'Таз задран вверх'], 'Дыши ровно, не задерживай дыхание');

-- ===== 20261229000300_tracking.sql =====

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

-- ===== 20261229000400_chat_payments.sql =====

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

-- ===== 20261229000500_workout_flow.sql =====

-- Программы, назначение тренировок и отметка подходов.
-- Статус тренировки меняют только эти функции, поэтому порядок шагов нельзя обойти через API.

alter table public.workouts add column move_note text not null default '' check (char_length(move_note) <= 300);
-- Один тренер ставит спортсмену не больше одной тренировки в день.
create unique index workouts_one_per_day on public.workouts (athlete_id, coach_id, day);

-- ---------- тренер ----------

-- Сохраняет шаблон целиком. items: [{exercise_id, sets, reps, weight}], порядок важен.
-- Права проверяют политики таблиц, поэтому security invoker.
create function public.save_program(program_id uuid, program_name text, items jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  pid uuid := program_id;
begin
  if pid is null then
    insert into public.programs (name) values (trim(program_name)) returning id into pid;
  else
    update public.programs set name = trim(program_name) where id = pid;
    if not found then
      raise exception 'Программа не найдена' using errcode = 'P0002';
    end if;
    delete from public.program_exercises pe where pe.program_id = pid;
  end if;
  insert into public.program_exercises (program_id, exercise_id, position, sets, reps, weight)
  select pid, (i.item ->> 'exercise_id')::uuid, i.n - 1,
    (i.item ->> 'sets')::int, (i.item ->> 'reps')::int, coalesce((i.item ->> 'weight')::numeric, 0)
  from jsonb_array_elements(items) with ordinality as i (item, n);
  return pid;
end $$;

-- Записывает состав тренировки копией из библиотеки. Только для вызова из функций ниже.
create function private.fill_workout(wid uuid, coach uuid, items jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  it record;
  ex public.exercises;
  weid uuid;
begin
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 40 then
    raise exception 'Добавьте в тренировку хотя бы одно упражнение' using errcode = 'P0001';
  end if;
  delete from public.workout_exercises where workout_id = wid;
  for it in select i.item, i.n from jsonb_array_elements(items) with ordinality as i (item, n) loop
    select * into ex from public.exercises where id = (it.item ->> 'exercise_id')::uuid and coach_id = coach;
    if not found then
      raise exception 'Упражнение не найдено в библиотеке' using errcode = 'P0002';
    end if;
    if (it.item ->> 'sets')::int is null or (it.item ->> 'sets')::int not between 1 and 20 then
      raise exception 'Подходов может быть от 1 до 20' using errcode = 'P0001';
    end if;
    insert into public.workout_exercises
      (workout_id, exercise_id, position, name, unit, technique, mistakes, breathing, video_url)
    values (wid, ex.id, it.n - 1, ex.name, ex.unit, ex.technique, ex.mistakes, ex.breathing, ex.video_url)
    returning id into weid;
    insert into public.workout_sets (workout_exercise_id, position, target_reps, target_weight)
    select weid, s - 1, (it.item ->> 'reps')::int, coalesce((it.item ->> 'weight')::numeric, 0)
    from generate_series(1, (it.item ->> 'sets')::int) s;
  end loop;
end $$;

-- Ставит программу на выбранные дни. Занятые дни пропускает, возвращает число добавленных.
create function public.assign_workouts(athlete uuid, program uuid, days date[], note text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare
  p public.programs;
  items jsonb;
  d date;
  wid uuid;
  added int := 0;
begin
  if not private.coaches(athlete) then
    raise exception 'Этот спортсмен у вас не занимается' using errcode = '42501';
  end if;
  select * into p from public.programs where id = program and coach_id = auth.uid();
  if not found then
    raise exception 'Программа не найдена' using errcode = 'P0002';
  end if;
  if days is null or cardinality(days) not between 1 and 60 then
    raise exception 'Выберите от 1 до 60 дней' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object('exercise_id', exercise_id, 'sets', sets, 'reps', reps, 'weight', weight)
    order by position) into items
  from public.program_exercises where program_id = p.id;

  foreach d in array days loop
    -- День запаса: у спортсмена и сервера разные часовые пояса.
    if d is null or d < current_date - 1 then
      raise exception 'Нельзя назначить тренировку на прошедший день' using errcode = 'P0001';
    end if;
    insert into public.workouts (coach_id, athlete_id, program_id, title, day, coach_note)
    values (auth.uid(), athlete, p.id, p.name, d, trim(coalesce(note, '')))
    on conflict do nothing returning id into wid;
    if wid is not null then
      perform private.fill_workout(wid, auth.uid(), items);
      added := added + 1;
    end if;
    wid := null;
  end loop;
  return added;
end $$;

-- Находит тренировку текущего тренера, которую ещё можно менять, и блокирует строку.
create function private.editable_workout(wid uuid) returns public.workouts
language plpgsql set search_path = '' as $$
declare
  w public.workouts;
begin
  select * into w from public.workouts where id = wid and coach_id = auth.uid() for update;
  if not found or not private.coaches(w.athlete_id) then
    raise exception 'Тренировка не найдена' using errcode = 'P0002';
  end if;
  if w.status not in ('pending', 'confirmed', 'move_requested') then
    raise exception 'Тренировка уже началась, изменить её нельзя' using errcode = 'P0001';
  end if;
  return w;
end $$;

-- Правка программы на конкретный день. Шаблон не меняется.
create function public.edit_workout(workout uuid, new_title text, note text, items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.editable_workout(workout);
  update public.workouts set title = trim(new_title), coach_note = trim(coalesce(note, '')) where id = workout;
  perform private.fill_workout(workout, auth.uid(), items);
end $$;

-- Перенос на другой день: спортсмен подтверждает заново.
create function public.move_workout(workout uuid, new_day date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.editable_workout(workout);
  if new_day is null or new_day < current_date - 1 then
    raise exception 'Нельзя перенести на прошедший день' using errcode = 'P0001';
  end if;
  update public.workouts set day = new_day, status = 'pending', arrival_time = null, move_note = '' where id = workout;
exception when unique_violation then
  raise exception 'На этот день уже есть тренировка' using errcode = 'P0001';
end $$;

create function public.delete_workout(workout uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.editable_workout(workout);
  delete from public.workouts where id = workout;
end $$;

-- ---------- спортсмен ----------

create function private.my_workout(wid uuid, allowed public.workout_status[]) returns public.workouts
language plpgsql set search_path = '' as $$
declare
  w public.workouts;
begin
  select * into w from public.workouts where id = wid and athlete_id = auth.uid() for update;
  if not found or not private.has_role('athlete') then
    raise exception 'Тренировка не найдена' using errcode = 'P0002';
  end if;
  if not w.status = any (allowed) then
    raise exception 'Сейчас это действие недоступно, обновите экран' using errcode = 'P0001';
  end if;
  return w;
end $$;

create function public.confirm_workout(workout uuid, arrival time) returns void
language plpgsql security definer set search_path = '' as $$
declare
  w public.workouts := private.my_workout(workout, '{pending,confirmed,move_requested}');
begin
  if arrival is null then
    raise exception 'Выберите время прихода' using errcode = 'P0001';
  end if;
  if w.day < current_date - 1 then
    raise exception 'Этот день уже прошёл' using errcode = 'P0001';
  end if;
  update public.workouts set status = 'confirmed', arrival_time = arrival, move_note = '' where id = workout;
end $$;

create function public.request_move(workout uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.my_workout(workout, '{pending,confirmed,move_requested}');
  update public.workouts
  set status = 'move_requested', arrival_time = null, move_note = trim(coalesce(reason, '')) where id = workout;
end $$;

create function public.start_workout(workout uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  w public.workouts := private.my_workout(workout, '{pending,confirmed,move_requested}');
begin
  if w.day not between current_date - 1 and current_date + 1 then
    raise exception 'Начать можно только в день тренировки' using errcode = 'P0001';
  end if;
  update public.workouts set status = 'in_progress', started_at = now() where id = workout;
end $$;

create function public.log_set(set_id uuid, done boolean, actual_reps int, actual_weight numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  wid uuid;
begin
  select we.workout_id into wid from public.workout_sets s
  join public.workout_exercises we on we.id = s.workout_exercise_id where s.id = set_id;
  perform private.my_workout(wid, '{in_progress}');
  if done and (actual_reps is null or actual_weight is null) then
    raise exception 'Укажите повторы и вес' using errcode = 'P0001';
  end if;
  update public.workout_sets set
    reps = case when done then actual_reps end,
    weight = case when done then actual_weight end,
    done_at = case when done then coalesce(done_at, now()) end
  where id = set_id;
end $$;

create function public.finish_workout(workout uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.my_workout(workout, '{in_progress}');
  if not exists (
    select 1 from public.workout_sets s join public.workout_exercises we on we.id = s.workout_exercise_id
    where we.workout_id = workout and s.done_at is not null
  ) then
    raise exception 'Отметьте хотя бы один подход' using errcode = 'P0001';
  end if;
  update public.workouts set status = 'done', finished_at = now() where id = workout;
end $$;

-- Лучший вес по каждому упражнению тренировки в более ранних завершённых тренировках.
-- Видимость ограничивают политики: invoker.
create function public.previous_bests(workout uuid) returns table (exercise_id uuid, best numeric)
language sql stable set search_path = '' as $$
  select we.exercise_id, max(s.weight)
  from public.workouts cur
  join public.workouts w on w.athlete_id = cur.athlete_id and w.id <> cur.id and w.status = 'done'
    and w.finished_at < coalesce(cur.finished_at, now())
  join public.workout_exercises we on we.workout_id = w.id
  join public.workout_sets s on s.workout_exercise_id = we.id and s.done_at is not null and s.reps > 0
  where cur.id = workout
    and we.exercise_id in (select x.exercise_id from public.workout_exercises x where x.workout_id = workout)
  group by we.exercise_id
$$;

revoke execute on function private.fill_workout, private.editable_workout, private.my_workout from public, authenticated;
grant execute on function public.save_program, public.assign_workouts, public.edit_workout, public.move_workout,
  public.delete_workout, public.confirm_workout, public.request_move, public.start_workout, public.log_set,
  public.finish_workout, public.previous_bests to authenticated;

-- ===== 20261229000600_progress_payments.sql =====

-- Оплаты по периодам, окончание занятий, рекорды и статистика спортсмена.

-- ---------- статистика ----------
-- Все функции ниже security invoker: чужие тренировки не попадут из-за политик.

-- Рекорд и история лучшего веса по каждому упражнению, от старых тренировок к новым.
create function public.personal_records(athlete uuid)
returns table (exercise_id uuid, name text, best numeric, history numeric[])
language sql stable set search_path = '' as $$
  with per_workout as (
    select we.exercise_id, w.finished_at, max(we.name) as name, max(s.weight) as top
    from public.workouts w
    join public.workout_exercises we on we.workout_id = w.id
    join public.workout_sets s on s.workout_exercise_id = we.id
    where w.athlete_id = athlete and w.status = 'done' and we.exercise_id is not null
      and s.done_at is not null and s.reps > 0
    group by we.exercise_id, w.id, w.finished_at
  )
  select p.exercise_id, (array_agg(p.name order by p.finished_at desc))[1], max(p.top),
    array_agg(p.top order by p.finished_at)
  from per_workout p group by p.exercise_id having max(p.top) > 0 order by 2
$$;

-- today передаёт приложение: день у спортсмена и у сервера может отличаться.
create function public.athlete_stats(athlete uuid, today date)
returns table (done int, missed int, streak int, best_streak int, best_volume numeric, best_steps int, protein_days int, best_water int)
language sql stable set search_path = '' as $$
  with past as (
    select id, day, status,
      case when status = 'done' then 1 when status <> 'in_progress' and day < today then 0 end as ok
    from public.workouts where athlete_id = athlete and day <= today
  ),
  -- Между двумя пропусками номер серии один и тот же.
  runs as (
    select ok, count(*) filter (where ok = 0) over (order by day, id) as run from past where ok is not null
  ),
  volumes as (
    select sum(s.weight * s.reps) as v
    from past p
    join public.workout_exercises we on we.workout_id = p.id and we.unit = 'reps'
    join public.workout_sets s on s.workout_exercise_id = we.id and s.done_at is not null
    where p.status = 'done' group by p.id
  ),
  protein as (
    select m.day from public.meals m join public.daily_targets t on t.athlete_id = m.athlete_id
    where m.athlete_id = athlete and t.protein > 0
    group by m.day, t.protein having sum(m.protein) >= t.protein
  )
  select
    (select count(*) from past where ok = 1)::int,
    (select count(*) from past where ok = 0)::int,
    (select count(*) from past where ok = 1 and day > coalesce((select max(day) from past where ok = 0), '-infinity'))::int,
    coalesce((select max(n) from (select count(*) as n from runs where ok = 1 group by run) r), 0)::int,
    coalesce((select max(v) from volumes), 0),
    coalesce((select max(steps) from public.daily_activity where athlete_id = athlete), 0),
    (select count(*) from protein)::int,
    coalesce((select max(water_ml) from public.daily_activity where athlete_id = athlete), 0)
$$;

-- ---------- оплаты ----------

-- Состояние оплаты по каждой паре, которую видит текущий пользователь.
-- Занятия списываются по завершённым тренировкам, начиная с первого оплаченного пакета.
create function public.payment_status()
returns table (coach_id uuid, athlete_id uuid, plan public.payment_plan, price int,
  period_from date, period_until date, sessions_total int, sessions_left int)
language sql stable set search_path = '' as $$
  select t.coach_id, t.athlete_id, t.plan, t.price, m.period_from, m.period_until,
    s.total::int, (s.total - (
      select count(*) from public.workouts w
      where w.coach_id = t.coach_id and w.athlete_id = t.athlete_id and w.status = 'done' and w.day >= s.since
    ))::int
  from public.payment_terms t
  left join lateral (
    select p.period_from, p.period_until from public.payments p
    where p.coach_id = t.coach_id and p.athlete_id = t.athlete_id and p.plan = 'monthly'
    order by p.period_until desc limit 1
  ) m on true
  left join lateral (
    select sum(p.sessions) as total, min(p.paid_at) as since from public.payments p
    where p.coach_id = t.coach_id and p.athlete_id = t.athlete_id and p.plan = 'sessions'
  ) s on true
$$;

-- Отметить оплату. Месячные периоды идут подряд от прежнего срока; первый начинается с start_day.
create function public.record_payment(athlete uuid, quantity int, pay_method public.payment_method, start_day date)
returns void language plpgsql set search_path = '' as $$
declare
  t public.payment_terms;
  since date;
begin
  -- Блокировка строки условий: двойное нажатие не создаст два одинаковых периода.
  select * into t from public.payment_terms
  where coach_id = auth.uid() and athlete_id = athlete for update;
  if not found then
    raise exception 'Сначала укажите условия оплаты' using errcode = 'P0001';
  end if;
  if quantity is null or quantity not between 1 and 100 then
    raise exception 'Проверьте количество' using errcode = 'P0001';
  end if;
  if t.plan = 'monthly' then
    if quantity > 24 then
      raise exception 'Не больше 24 месяцев' using errcode = 'P0001';
    end if;
    select max(period_until) into since from public.payments
    where coach_id = auth.uid() and athlete_id = athlete and plan = 'monthly';
    since := coalesce(since, start_day);
    insert into public.payments (athlete_id, plan, amount, method, period_from, period_until, paid_at)
    values (athlete, 'monthly', t.price * quantity, pay_method, since, (since + make_interval(months => quantity))::date, start_day);
  else
    insert into public.payments (athlete_id, plan, amount, method, sessions, paid_at)
    values (athlete, 'sessions', t.price * quantity, pay_method, quantity, start_day);
  end if;
end $$;

-- ---------- окончание занятий ----------

create function public.end_coaching(athlete uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('coach') then
    raise exception 'Доступно только тренеру' using errcode = '42501';
  end if;
  update public.coach_athletes set ended_at = now(), ended_by = auth.uid(), end_reason = trim(coalesce(reason, ''))
  where coach_id = auth.uid() and athlete_id = athlete and ended_at is null;
  if not found then
    raise exception 'Этот спортсмен у вас не занимается' using errcode = 'P0002';
  end if;
  -- Будущие тренировки снимаются, история остаётся.
  delete from public.workouts
  where coach_id = auth.uid() and athlete_id = athlete and day >= current_date
    and status in ('pending', 'confirmed', 'move_requested');
end $$;

-- Вернуть ученика может тот тренер, который сам завершил занятия.
create function public.resume_coaching(athlete uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  last public.coach_athletes;
begin
  if not private.has_role('coach') then
    raise exception 'Доступно только тренеру' using errcode = '42501';
  end if;
  select * into last from public.coach_athletes
  where coach_id = auth.uid() and athlete_id = athlete order by started_at desc limit 1;
  if not found or last.ended_by is distinct from auth.uid() then
    raise exception 'Спортсмен должен сам отправить заявку' using errcode = 'P0001';
  end if;
  begin
    insert into public.coach_athletes (coach_id, athlete_id) values (auth.uid(), athlete);
  exception when unique_violation then
    raise exception 'Спортсмен уже занимается с тренером' using errcode = 'P0001';
  end;
end $$;

grant execute on function public.personal_records, public.athlete_stats, public.payment_status, public.record_payment,
  public.end_coaching, public.resume_coaching to authenticated;

-- ===== 20261229000700_telegram.sql =====

-- Вход через Telegram и роль владельца.
--
-- Правила:
--   * человек делится контактом с ботом и попадает в приложение новичком (status = 'pending');
--   * роль новичку, тренер или спортсмен, даёт администратор через review_user;
--   * повторный контакт обновляет телефон, но не возвращает закрытый доступ;
--   * владелец один: он назначает администраторов, и его роль никто не меняет через приложение.

alter table public.profiles add column is_owner boolean not null default false,
  add constraint profiles_owner_is_admin check (not is_owner or (role = 'admin' and status = 'active'));
create unique index profiles_one_owner on public.profiles (is_owner) where is_owner;

-- Кто из Telegram какой пользователь. Телефон здесь подтверждён Telegram, правка профиля его не меняет.
create table private.telegram_accounts (
  telegram_id bigint primary key,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  phone text not null,
  created_at timestamptz not null default now()
);
alter table private.telegram_accounts enable row level security;

-- Две функции ниже вызывает только сервер бота с секретным ключом.
create function public.telegram_user(tg_id bigint) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from private.telegram_accounts where telegram_id = tg_id
$$;

-- Сохраняет контакт. new_user нужен при первом входе; если связь уже есть, вернётся прежний пользователь.
create function public.telegram_save(tg_id bigint, tg_phone text, tg_username text, new_user uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  if new_user is not null then
    insert into private.telegram_accounts (telegram_id, user_id, phone) values (tg_id, new_user, tg_phone)
    on conflict (telegram_id) do nothing;
  end if;

  update private.telegram_accounts set phone = tg_phone where telegram_id = tg_id returning user_id into who;
  update public.profile_private
  set phone = left(tg_phone, 30), telegram = coalesce('@' || nullif(tg_username, ''), telegram)
  where id = who;
  return who;
end $$;
grant execute on function public.telegram_user, public.telegram_save to service_role;

-- Сменить роль действующему пользователю. Администраторов назначает и снимает только владелец.
create function public.set_user_role(user_id uuid, new_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not private.has_role('admin') then
    raise exception 'Доступно только администратору' using errcode = '42501';
  end if;
  select * into target from public.profiles where id = user_id and status = 'active' for update;
  if not found then
    raise exception 'Сначала откройте пользователю доступ' using errcode = 'P0002';
  end if;
  if target.is_owner then
    raise exception 'Роль владельца изменить нельзя' using errcode = '42501';
  end if;
  if new_role is null then
    raise exception 'Не указана роль' using errcode = '22023';
  end if;
  if 'admin' in (target.role, new_role)
    and not exists (select 1 from public.profiles where id = auth.uid() and is_owner) then
    raise exception 'Администраторов назначает только владелец' using errcode = '42501';
  end if;
  if target.role = new_role then
    return;
  end if;
  if exists (select 1 from public.coach_athletes l
    where l.ended_at is null and set_user_role.user_id in (l.coach_id, l.athlete_id)) then
    raise exception 'Сначала тренер должен завершить занятия с этим пользователем или его учениками' using errcode = 'P0001';
  end if;

  update public.coach_requests r set status = 'cancelled', decided_at = now()
  where r.status = 'sent' and set_user_role.user_id in (r.coach_id, r.athlete_id);
  update public.profiles set role = new_role where id = user_id;
  if new_role = 'coach' then
    insert into public.coach_profiles (id) values (user_id) on conflict do nothing;
  elsif new_role = 'athlete' then
    insert into public.athlete_profiles (id) values (user_id) on conflict do nothing;
  end if;
end $$;
grant execute on function public.set_user_role to authenticated;

-- Владелец назначается вручную из SQL-редактора после того, как поделился контактом с ботом:
--   select private.make_owner('+998901234567');
create function private.make_owner(owner_phone text) returns text
language plpgsql set search_path = '' as $$
declare
  who uuid;
begin
  select user_id into who from private.telegram_accounts
  where regexp_replace(phone, '\D', '', 'g') = regexp_replace(owner_phone, '\D', '', 'g');
  if who is null then
    raise exception 'Номер % не найден. Сначала откройте бота и поделитесь контактом', owner_phone;
  end if;
  update public.profiles set is_owner = false where is_owner and id <> who;
  update public.profiles set role = 'admin', status = 'active', is_owner = true where id = who;
  return 'Готово, владелец: ' || (select full_name from public.profiles where id = who);
end $$;
revoke execute on function private.make_owner from public, anon, authenticated;

-- ===== 20261229000800_bot_messages.sql =====

-- Сообщения от бота: база складывает их в очередь и будит функцию telegram, та забирает и отправляет.
-- Будильник ничего не раскрывает и не требует секрета: функция отправит только то, что уже лежит в очереди.

create extension if not exists pg_net;

-- Адрес функции у каждого проекта свой: insert into private.settings values ('bot_url', 'https://….supabase.co/functions/v1/telegram');
create table private.settings (key text primary key, value text not null);
alter table private.settings enable row level security;

create table private.bot_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('role')),
  created_at timestamptz not null default now(),
  attempts int not null default 0,
  taken_at timestamptz,
  sent_at timestamptz,
  error text
);
alter table private.bot_messages enable row level security;
create index bot_messages_waiting on private.bot_messages (id) where sent_at is null;
create index bot_messages_user_idx on private.bot_messages (user_id);

-- Человеку дали роль: поздравим, если он пришёл из Telegram.
create function private.on_role_given() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  -- Сбой уведомления не должен мешать назначению роли.
  begin
    if not exists (select 1 from private.telegram_accounts where user_id = new.id) then
      return null;
    end if;
    insert into private.bot_messages (user_id, kind) values (new.id, 'role');
    select value into url from private.settings where key = 'bot_url';
    if url is not null then
      perform net.http_post(url := url, body := '{"flush": true}'::jsonb);
    end if;
  exception when others then
    raise warning 'Уведомление о роли не поставлено в очередь: %', sqlerrm;
  end;
  return null;
end $$;
revoke execute on function private.on_role_given from public, anon, authenticated;

create trigger profiles_role_given after update on public.profiles
for each row when (new.status = 'active' and new.role is distinct from old.role)
execute function private.on_role_given();

-- Забрать сообщения на отправку. Две одновременные отправки не возьмут одно и то же; неудачные повторяются до трёх раз.
create function public.bot_take_messages()
returns table (id bigint, kind text, telegram_id bigint, full_name text, role public.app_role, is_owner boolean)
language sql security definer set search_path = '' as $$
  with taken as (
    update private.bot_messages m set attempts = m.attempts + 1, taken_at = now()
    where m.id in (
      select w.id from private.bot_messages w
      where w.sent_at is null and w.attempts < 3 and w.created_at > now() - interval '1 day'
        and (w.taken_at is null or w.taken_at < now() - interval '1 minute')
      order by w.id limit 20 for update skip locked
    )
    returning m.id, m.kind, m.user_id
  )
  select t.id, t.kind, a.telegram_id, p.full_name, p.role, p.is_owner
  from taken t
  join private.telegram_accounts a on a.user_id = t.user_id
  join public.profiles p on p.id = t.user_id and p.status = 'active'
$$;

create function public.bot_message_done(message_id bigint, failure text default null) returns void
language sql security definer set search_path = '' as $$
  update private.bot_messages
  set sent_at = case when failure is null then now() end, error = left(failure, 300)
  where id = message_id
$$;
grant execute on function public.bot_take_messages, public.bot_message_done to service_role;

-- ===== 20261229000900_admin_trains.sql =====

-- Администратор и владелец могут тренироваться сами, не теряя своих прав.
-- Роль остаётся прежней, к ней добавляется trains. Какой раздел открыт, управление или спортсмен, решает приложение.

alter table public.profiles add column trains boolean not null default false,
  add constraint profiles_trains_is_admin check (not trains or role = 'admin');

-- Все правила «это спортсмен» проверяют has_role('athlete'), поэтому достаточно поправить её.
create or replace function private.has_role(wanted public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active' and (role = wanted or (trains and wanted = 'athlete'))
  )
$$;

-- Первый переход администратора в раздел спортсмена.
create function public.start_training() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_role('admin') then
    raise exception 'Доступно только администратору' using errcode = '42501';
  end if;
  update public.profiles set trains = true where id = auth.uid();
  insert into public.athlete_profiles (id) values (auth.uid()) on conflict do nothing;
end $$;
revoke execute on function public.start_training from public, anon;
grant execute on function public.start_training to authenticated;

-- Прежняя функция, но заявку администратора, который тренируется, тоже можно принять.
create or replace function public.decide_request(request_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  req public.coach_requests;
begin
  if not private.has_role('coach') then
    raise exception 'Доступно только тренеру' using errcode = '42501';
  end if;
  select * into req from public.coach_requests
  where id = request_id and coach_id = auth.uid() and status = 'sent' for update;
  if not found then
    raise exception 'Заявка уже обработана' using errcode = 'P0002';
  end if;

  update public.coach_requests
  set status = case when accept then 'accepted' else 'declined' end::public.request_status, decided_at = now()
  where id = request_id;
  if not accept then
    return;
  end if;

  if not exists (select 1 from public.profiles where id = req.athlete_id and (role = 'athlete' or trains) and status = 'active') then
    raise exception 'У спортсмена сейчас нет доступа' using errcode = 'P0001';
  end if;
  begin
    insert into public.coach_athletes (coach_id, athlete_id, is_trial)
    values (req.coach_id, req.athlete_id, req.kind = 'trial');
  exception when unique_violation then
    raise exception 'Спортсмен уже занимается с тренером' using errcode = 'P0001';
  end;

  update public.athlete_profiles set goal = coalesce(goal, req.goal) where id = req.athlete_id;
  -- Тренер найден, остальные открытые заявки больше не нужны.
  update public.coach_requests set status = 'cancelled', decided_at = now()
  where athlete_id = req.athlete_id and status = 'sent';
end $$;

-- Прежняя функция, но вместе с ролью администратора снимается и trains.
create or replace function public.set_user_role(user_id uuid, new_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not private.has_role('admin') then
    raise exception 'Доступно только администратору' using errcode = '42501';
  end if;
  select * into target from public.profiles where id = user_id and status = 'active' for update;
  if not found then
    raise exception 'Сначала откройте пользователю доступ' using errcode = 'P0002';
  end if;
  if target.is_owner then
    raise exception 'Роль владельца изменить нельзя' using errcode = '42501';
  end if;
  if new_role is null then
    raise exception 'Не указана роль' using errcode = '22023';
  end if;
  if 'admin' in (target.role, new_role)
    and not exists (select 1 from public.profiles where id = auth.uid() and is_owner) then
    raise exception 'Администраторов назначает только владелец' using errcode = '42501';
  end if;
  if target.role = new_role then
    return;
  end if;
  if exists (select 1 from public.coach_athletes l
    where l.ended_at is null and set_user_role.user_id in (l.coach_id, l.athlete_id)) then
    raise exception 'Сначала тренер должен завершить занятия с этим пользователем или его учениками' using errcode = 'P0001';
  end if;

  update public.coach_requests r set status = 'cancelled', decided_at = now()
  where r.status = 'sent' and set_user_role.user_id in (r.coach_id, r.athlete_id);
  update public.profiles set role = new_role, trains = false where id = user_id;
  if new_role = 'coach' then
    insert into public.coach_profiles (id) values (user_id) on conflict do nothing;
  elsif new_role = 'athlete' then
    insert into public.athlete_profiles (id) values (user_id) on conflict do nothing;
  end if;
end $$;

-- ===== 20261229001000_photos.sql =====

-- Фото из Telegram. Маленькая картинка (160 точек, около 10 КБ) лежит прямо в таблице, отдельное хранилище не нужно.

create table public.profile_photos (
  id uuid primary key references public.profiles (id) on delete cascade,
  photo text not null check (photo like 'data:image/%' and char_length(photo) <= 200000),
  updated_at timestamptz not null default now()
);
alter table public.profile_photos enable row level security;
grant select on public.profile_photos to authenticated;

-- Видят те же, кто видит контакты. Пишет только сервер бота.
create policy "читать фото" on public.profile_photos for select to authenticated using (
  id = (select auth.uid())
  or (select private.has_role('admin'))
  or private.is_my_coach(id)
  or private.ever_coached(id)
);

alter table private.telegram_accounts add column photo_due_at timestamptz not null default now();
create index telegram_accounts_photo_idx on private.telegram_accounts (photo_due_at);

-- У кого пора обновить фото: сразу после знакомства, потом раз в неделю.
-- Взятые откладываются на час: если Telegram не ответил, попробуем ещё раз.
create function public.bot_photos_due() returns table (user_id uuid, telegram_id bigint)
language sql security definer set search_path = '' as $$
  update private.telegram_accounts a set photo_due_at = now() + interval '1 hour'
  where a.telegram_id in (
    select d.telegram_id from private.telegram_accounts d where d.photo_due_at <= now()
    order by d.photo_due_at limit 20 for update skip locked
  )
  returning a.user_id, a.telegram_id
$$;

-- new_photo = NULL: у человека нет фото или он его скрыл.
create function public.bot_photo_done(person uuid, new_photo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if new_photo is null then
    delete from public.profile_photos where id = person;
  else
    insert into public.profile_photos (id, photo) values (person, new_photo)
    on conflict (id) do update set photo = excluded.photo, updated_at = now();
  end if;
  update private.telegram_accounts set photo_due_at = now() + interval '7 days' where user_id = person;
end $$;
revoke execute on function public.bot_photos_due, public.bot_photo_done from public, anon, authenticated;
grant execute on function public.bot_photos_due, public.bot_photo_done to service_role;

-- ===== Отметка для Supabase CLI, что эти миграции уже применены =====

create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261229000100', 'access'),
  ('20261229000200', 'training'),
  ('20261229000300', 'tracking'),
  ('20261229000400', 'chat_payments'),
  ('20261229000500', 'workout_flow'),
  ('20261229000600', 'progress_payments'),
  ('20261229000700', 'telegram'),
  ('20261229000800', 'bot_messages'),
  ('20261229000900', 'admin_trains'),
  ('20261229001000', 'photos');

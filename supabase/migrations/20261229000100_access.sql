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

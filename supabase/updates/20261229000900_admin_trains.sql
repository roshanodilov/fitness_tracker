-- Обновление базы «Подход». SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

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

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261229000900', 'admin_trains');

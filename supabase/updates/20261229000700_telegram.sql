-- Обновление базы «Подход». SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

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

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261229000700', 'telegram');

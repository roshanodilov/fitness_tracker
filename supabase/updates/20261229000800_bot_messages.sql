-- Обновление базы «Подход». SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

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

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261229000800', 'bot_messages');

-- Обновление базы «Подход». SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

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

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261229001000', 'photos');

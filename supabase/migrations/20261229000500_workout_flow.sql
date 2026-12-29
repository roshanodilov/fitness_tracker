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

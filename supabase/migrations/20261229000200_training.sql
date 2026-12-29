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

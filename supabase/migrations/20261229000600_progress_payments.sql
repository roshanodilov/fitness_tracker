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

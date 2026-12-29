// Проверяет права доступа через настоящий API локального Supabase.
// Запуск: `npx supabase start` в корне репозитория, затем `npm run test:backend`.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { before, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321';
// Стандартные ключи локального Supabase, одинаковые у всех. К облачному проекту не подходят.
const KEY = process.env.TEST_SUPABASE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const DB = process.env.TEST_DB_CONTAINER ?? 'supabase_db_fitness_tracker';

const run = Date.now().toString(36);
const today = new Date().toISOString().slice(0, 10);
const sql = (q) => execFileSync('docker', ['exec', '-i', DB, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', q]).toString().trim();

async function signUp(name, meta = {}) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const email = `${name}-${run}@example.com`;
  const { data, error } = await c.auth.signUp({ email, password: 'secret-123', options: { data: { full_name: name, ...meta } } });
  assert.ifError(error);
  return Object.assign(c, { uid: data.user.id, email });
}
const ok = async (q) => { const r = await q; assert.equal(r.error, null, r.error?.message); return r.data; };
const fails = async (q, code) => { const r = await q; assert.ok(r.error, 'ожидался отказ'); if (code) assert.equal(r.error.code, code, r.error.message); };
const empty = async (q) => assert.deepEqual(await ok(q), []);

let admin, coach, rival, athlete, other, pending;

before(async () => {
  [admin, coach, rival, athlete, other, pending] = await Promise.all([
    signUp('admin'),
    signUp('coach', { wants_role: 'coach', phone: '+998901112233' }),
    signUp('rival', { wants_role: 'coach' }),
    signUp('athlete', { phone: '+998904445566' }),
    signUp('other'),
    signUp('pending', { wants_role: 'admin', role: 'admin', status: 'active' }),
  ]);
  sql(`select private.make_admin('${admin.email}')`);
  for (const [u, r] of [[coach, 'coach'], [rival, 'coach'], [athlete, 'athlete'], [other, 'athlete']])
    await ok(admin.rpc('review_user', { user_id: u.uid, new_role: r }));
});

test('новый пользователь ждёт проверки и ничего не видит', async () => {
  const me = await ok(pending.from('profiles').select('role,status').eq('id', pending.uid).single());
  assert.deepEqual(me, { role: null, status: 'pending' });
  const priv = await ok(pending.from('profile_private').select('wants_role').single());
  assert.equal(priv.wants_role, 'athlete');
  await empty(pending.from('coach_profiles').select());
  await empty(pending.from('profiles').select().neq('id', pending.uid));
  await fails(pending.from('coach_requests').insert({ coach_id: coach.uid, kind: 'join', goal: 'gain' }), '42501');
});

test('роль и статус нельзя выдать себе', async () => {
  await fails(pending.from('profiles').update({ role: 'admin', status: 'active' }).eq('id', pending.uid), '42501');
  await fails(pending.rpc('review_user', { user_id: pending.uid, new_role: 'coach' }), '42501');
  await fails(athlete.rpc('set_user_access', { user_id: pending.uid, enabled: true }), '42501');
  await fails(admin.rpc('review_user', { user_id: pending.uid, new_role: 'admin' }));
  await fails(coach.from('coach_profiles').update({ rating_avg: 5 }).eq('id', coach.uid), '42501');
});

test('без входа закрыто всё', async () => {
  const anon = createClient(URL, KEY, { auth: { persistSession: false } });
  for (const t of ['profiles', 'profile_private', 'coach_profiles', 'exercises', 'workouts', 'messages', 'payments'])
    await fails(anon.from(t).select(), '42501');
  await fails(anon.rpc('review_user', { user_id: pending.uid, new_role: 'coach' }), '42501');
});

test('служебные функции не видны через API', async () => {
  await fails(athlete.rpc('make_admin', { admin_email: athlete.email }));
  await fails(athlete.schema('private').rpc('make_admin', { admin_email: athlete.email }));
});

test('тренер получает свою библиотеку из 18 упражнений, чужую не видит', async () => {
  const mine = await ok(coach.from('exercises').select('id,coach_id'));
  assert.equal(mine.length, 18);
  assert.ok(mine.every((e) => e.coach_id === coach.uid));
  await empty(athlete.from('exercises').select());
  await fails(athlete.from('exercises').insert({ name: 'x', muscle_group: 'legs' }), '42501');
  await fails(coach.from('exercises').insert({ name: 'x', muscle_group: 'legs', video_url: 'javascript:alert(1)' }), '23514');

  const program = await ok(coach.from('programs').insert({ name: 'Ноги' }).select().single());
  const foreign = await ok(rival.from('exercises').select('id').limit(1).single());
  const row = { program_id: program.id, position: 0, sets: 3, reps: 10 };
  await fails(coach.from('program_exercises').insert({ ...row, exercise_id: foreign.id }), '23503');
  await ok(coach.from('program_exercises').insert({ ...row, exercise_id: mine[0].id }));
  await fails(coach.from('exercises').delete().eq('id', mine[0].id), '23503');
  await empty(rival.from('programs').select());
});

test('заявка: отправка, приём, доступ тренера к анкете', async () => {
  await empty(coach.from('profiles').select().eq('id', athlete.uid));
  await empty(athlete.from('profile_private').select().eq('id', coach.uid));

  const insert = (to, extra) => athlete.from('coach_requests').insert({ coach_id: to, kind: 'join', goal: 'gain', ...extra }).select().single();
  const req = await ok(insert(coach.uid));
  await fails(insert(coach.uid), '23505');
  await fails(insert(other.uid));
  await fails(insert(rival.uid, { status: 'accepted' }), '42501');
  const spare = await ok(insert(rival.uid, { kind: 'trial' }));

  // Имя заявителя тренер видит, контакты ещё нет.
  assert.equal((await ok(coach.from('profiles').select().eq('id', athlete.uid))).length, 1);
  await empty(coach.from('profile_private').select().eq('id', athlete.uid));

  await fails(rival.rpc('decide_request', { request_id: req.id, accept: true }), 'P0002');
  await fails(athlete.rpc('decide_request', { request_id: req.id, accept: true }), '42501');
  await ok(coach.rpc('decide_request', { request_id: req.id, accept: true }));
  await fails(coach.rpc('decide_request', { request_id: req.id, accept: true }), 'P0002');

  assert.equal((await ok(athlete.from('coach_requests').select().eq('id', spare.id).single())).status, 'cancelled');
  assert.equal((await ok(coach.from('profile_private').select().eq('id', athlete.uid).single())).phone, '+998904445566');
  assert.equal((await ok(athlete.from('profile_private').select().eq('id', coach.uid).single())).phone, '+998901112233');
  await empty(rival.from('profile_private').select().eq('id', athlete.uid));
  await empty(rival.from('athlete_profiles').select().eq('id', athlete.uid));
});

test('прогресс, цели и чат видит только своя пара', async () => {
  await ok(athlete.from('body_weights').insert({ day: today, kg: 77.2 }));
  assert.equal((await ok(coach.from('body_weights').select())).length, 1);
  await empty(rival.from('body_weights').select());
  await empty(other.from('body_weights').select());
  await fails(coach.from('body_weights').insert({ athlete_id: athlete.uid, day: '2026-01-01', kg: 70 }), '42501');

  const goal = { athlete_id: athlete.uid, metric: 'body_weight', name: 'Масса', start_value: 74, target_value: 80 };
  await ok(coach.from('goals').insert(goal));
  await fails(rival.from('goals').insert(goal), '42501');
  await fails(athlete.from('goals').insert(goal), '42501');

  const pair = { coach_id: coach.uid, athlete_id: athlete.uid };
  await ok(athlete.from('messages').insert({ ...pair, body: 'Привет' }));
  await fails(other.from('messages').insert({ ...pair, body: 'Привет' }), '42501');
  await fails(rival.from('messages').insert({ coach_id: rival.uid, athlete_id: athlete.uid, body: 'Привет' }), '42501');
  assert.equal((await ok(coach.from('messages').select())).length, 1);
  await empty(admin.from('messages').select());
});

test('оплаты и отзывы', async () => {
  const pay = { athlete_id: athlete.uid, plan: 'monthly', amount: 600000, method: 'cash', period_from: '2026-12-01', period_until: '2027-01-01' };
  await ok(coach.from('payments').insert(pay));
  await fails(rival.from('payments').insert(pay), '42501');
  await fails(coach.from('payments').insert({ ...pay, sessions: 3 }), '23514');
  assert.equal((await ok(athlete.from('payments').select())).length, 1);

  await ok(athlete.from('coach_reviews').insert({ coach_id: coach.uid, rating: 4 }));
  await fails(other.from('coach_reviews').insert({ coach_id: coach.uid, rating: 1 }), '42501');
  const card = await ok(other.from('coach_profiles').select('rating_avg,rating_count').eq('id', coach.uid).single());
  assert.deepEqual(card, { rating_avg: 4, rating_count: 1 });
});

test('тренировка: назначение, правка дня, подтверждение, подходы, рекорд', async () => {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const lib = await ok(coach.from('exercises').select('id,name').order('name'));
  const items = [{ exercise_id: lib[0].id, sets: 2, reps: 8, weight: 60 }, { exercise_id: lib[1].id, sets: 1, reps: 10, weight: 0 }];
  const program = await ok(coach.rpc('save_program', { program_id: null, program_name: 'Верх', items }));
  await ok(coach.rpc('save_program', { program_id: program, program_name: 'Верх тела', items }));
  await fails(rival.rpc('save_program', { program_id: program, program_name: 'Чужая', items: [] }), 'P0002');
  const mine = await ok(rival.from('exercises').select('id').limit(1).single());
  await fails(coach.rpc('save_program', { program_id: program, program_name: 'x', items: [{ ...items[0], exercise_id: mine.id }] }), '23503');
  assert.equal((await ok(coach.from('program_exercises').select().eq('program_id', program))).length, 2);

  const assign = (who, athleteId, days) => who.rpc('assign_workouts', { athlete: athleteId, program, days });
  await fails(assign(rival, athlete.uid, [today]), '42501');
  await fails(assign(coach, other.uid, [today]), '42501');
  await fails(assign(athlete, athlete.uid, [today]), '42501');
  await fails(assign(coach, athlete.uid, ['2020-01-01']), 'P0001');
  assert.equal(await ok(assign(coach, athlete.uid, [today, day(7)])), 2);
  assert.equal(await ok(assign(coach, athlete.uid, [today, day(14)])), 1);

  const list = await ok(athlete.from('workouts').select().order('day'));
  assert.equal(list.length, 3);
  const [first, second, third] = list;
  await empty(rival.from('workouts').select());
  await empty(rival.from('workout_sets').select());
  await fails(athlete.from('workouts').update({ status: 'done' }).eq('id', first.id), '42501');

  // Правка дня не трогает шаблон и соседние дни.
  const edit = (who) => who.rpc('edit_workout', { workout: second.id, new_title: 'Лёгкая', note: 'Без рывков', items: [items[1]] });
  await fails(edit(rival), 'P0002');
  await fails(edit(athlete), 'P0002');
  await ok(edit(coach));
  assert.equal((await ok(coach.from('program_exercises').select().eq('program_id', program))).length, 2);
  assert.equal((await ok(athlete.from('workout_exercises').select().eq('workout_id', second.id))).length, 1);
  assert.equal((await ok(athlete.from('workout_exercises').select().eq('workout_id', first.id))).length, 2);
  await fails(coach.rpc('edit_workout', { workout: second.id, new_title: 'x', note: '', items: [] }), 'P0001');

  // Перенос.
  await fails(other.rpc('request_move', { workout: second.id, reason: '' }), 'P0002');
  await ok(athlete.rpc('request_move', { workout: second.id, reason: 'Командировка' }));
  await fails(coach.rpc('move_workout', { workout: second.id, new_day: day(14) }), 'P0001');
  await ok(coach.rpc('move_workout', { workout: second.id, new_day: day(8) }));
  const moved = await ok(athlete.from('workouts').select().eq('id', second.id).single());
  assert.deepEqual([moved.day, moved.status, moved.move_note], [day(8), 'pending', '']);
  await fails(athlete.rpc('start_workout', { workout: second.id }), 'P0001');

  // Подтверждение и подходы.
  await fails(coach.rpc('confirm_workout', { workout: first.id, arrival: '18:30' }), 'P0002');
  await ok(athlete.rpc('confirm_workout', { workout: first.id, arrival: '18:30' }));
  const setsOf = (id) => ok(athlete.from('workout_sets').select('id, target_weight, exercise:workout_exercises!inner(workout_id, position)')
    .eq('exercise.workout_id', id).gt('target_weight', 0));
  const [set] = await setsOf(first.id);
  const log = (who, id, weight) => who.rpc('log_set', { set_id: id, done: true, actual_reps: 8, actual_weight: weight });
  await fails(log(athlete, set.id, 60), 'P0001');
  await ok(athlete.rpc('start_workout', { workout: first.id }));
  await fails(athlete.rpc('start_workout', { workout: first.id }), 'P0001');
  await fails(athlete.rpc('finish_workout', { workout: first.id }), 'P0001');
  await fails(log(coach, set.id, 60), 'P0002');
  await fails(log(athlete, set.id, -5), '23514');
  await ok(log(athlete, set.id, 62.5));
  await fails(coach.rpc('delete_workout', { workout: first.id }), 'P0001');
  await fails(edit(coach).then(() => coach.rpc('edit_workout', { workout: first.id, new_title: 'x', note: '', items })), 'P0001');
  await ok(athlete.rpc('finish_workout', { workout: first.id }));
  await fails(log(athlete, set.id, 100), 'P0001');

  assert.deepEqual(await ok(athlete.rpc('previous_bests', { workout: first.id })), []);
  const bests = [{ exercise_id: lib[0].id, best: 62.5 }];
  assert.deepEqual(await ok(athlete.rpc('previous_bests', { workout: third.id })), bests);
  await empty(rival.rpc('previous_bests', { workout: third.id }));
  await ok(coach.rpc('delete_workout', { workout: third.id }));
  await fails(coach.rpc('fill_workout', { wid: first.id, coach: coach.uid, items }));
});

test('рекорды и статистика видны только своей паре', async () => {
  const [rec] = await ok(coach.rpc('personal_records', { athlete: athlete.uid }));
  assert.deepEqual([rec.best, rec.history], [62.5, [62.5]]);
  await empty(rival.rpc('personal_records', { athlete: athlete.uid }));
  const [st] = await ok(athlete.rpc('athlete_stats', { athlete: athlete.uid, today }));
  assert.deepEqual([st.done, st.missed, st.streak, st.best_streak, st.best_volume], [1, 0, 1, 1, 500]);
  const [hidden] = await ok(rival.rpc('athlete_stats', { athlete: athlete.uid, today }));
  assert.equal(hidden.done, 0);
});

test('оплаты: периоды подряд, пакеты занятий, чужим закрыто', async () => {
  const pay = (who, quantity, start_day) => who.rpc('record_payment', { athlete: athlete.uid, quantity, pay_method: 'card', start_day });
  await fails(pay(coach, 1, today), 'P0001');
  await ok(coach.from('payment_terms').insert({ athlete_id: athlete.uid, plan: 'monthly', price: 500000 }));
  await fails(rival.from('payment_terms').insert({ athlete_id: athlete.uid, plan: 'monthly', price: 1 }), '42501');
  await fails(pay(rival, 1, today), 'P0001');
  await fails(pay(athlete, 1, today));
  // Прежний период в тесте выше закончился 2027-01-01.
  await ok(pay(coach, 2, today));
  const [row] = await ok(athlete.rpc('payment_status'));
  assert.deepEqual([row.period_from, row.period_until], ['2027-01-01', '2027-03-01']);
  await empty(rival.rpc('payment_status'));
  await ok(coach.from('payment_terms').update({ plan: 'sessions', price: 90000 }).eq('athlete_id', athlete.uid));
  await ok(pay(coach, 8, today));
  const [pack] = await ok(coach.rpc('payment_status'));
  assert.deepEqual([pack.sessions_total, pack.sessions_left], [8, 7]);
  assert.equal((await ok(athlete.from('payments').select('amount').eq('plan', 'sessions').single())).amount, 720000);
});

test('ученик ушёл и вернулся', async () => {
  await fails(rival.rpc('end_coaching', { athlete: athlete.uid, reason: '' }), 'P0002');
  await fails(athlete.rpc('end_coaching', { athlete: athlete.uid, reason: '' }), '42501');
  await ok(coach.rpc('end_coaching', { athlete: athlete.uid, reason: 'Переезд' }));
  assert.deepEqual((await ok(coach.from('workouts').select('status'))).map((w) => w.status), ['done']);
  await empty(coach.from('body_weights').select());
  assert.equal((await ok(coach.from('profile_private').select().eq('id', athlete.uid))).length, 1);
  await fails(coach.from('messages').insert({ coach_id: coach.uid, athlete_id: athlete.uid, body: 'x' }), '42501');
  await fails(rival.rpc('resume_coaching', { athlete: athlete.uid }), 'P0001');
  await ok(coach.rpc('resume_coaching', { athlete: athlete.uid }));
  await fails(coach.rpc('resume_coaching', { athlete: athlete.uid }), 'P0001');
  assert.equal((await ok(coach.from('body_weights').select())).length, 1);
});

test('отключённый пользователь сразу теряет доступ', async () => {
  await ok(admin.rpc('set_user_access', { user_id: coach.uid, enabled: false }));
  await empty(coach.from('body_weights').select());
  await empty(coach.from('exercises').select());
  await empty(coach.from('profile_private').select().eq('id', athlete.uid));
  await empty(other.from('coach_profiles').select().eq('id', coach.uid));
  await ok(admin.rpc('set_user_access', { user_id: coach.uid, enabled: true }));
  assert.equal((await ok(coach.from('exercises').select())).length, 18);
});

test('аккаунт тренера удаляется целиком', () => {
  sql(`delete from auth.users where id = '${rival.uid}'`);
  sql(`delete from auth.users where id = '${coach.uid}'`);
  assert.equal(sql(`select count(*) from public.exercises where coach_id in ('${coach.uid}', '${rival.uid}')`), '0');
});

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

test('тренировки пока нельзя менять напрямую', async () => {
  sql(`insert into public.workouts (coach_id, athlete_id, title, day) values ('${coach.uid}', '${athlete.uid}', 'Ноги', current_date)`);
  assert.equal((await ok(athlete.from('workouts').select())).length, 1);
  await empty(rival.from('workouts').select());
  await fails(athlete.from('workouts').update({ status: 'done' }).eq('athlete_id', athlete.uid), '42501');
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

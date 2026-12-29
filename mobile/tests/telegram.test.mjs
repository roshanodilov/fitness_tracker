// Бот и вход через Telegram: настоящая функция и база, вместо Telegram заглушка.
// Запуск: `npx supabase start` в корне репозитория, затем `npm run test:backend`.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { createHmac, randomInt } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const API = 'http://127.0.0.1:54321';
const KEY = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const DB = process.env.TEST_DB_CONTAINER ?? 'supabase_db_fitness_tracker';
const TOKEN = '1:test';
const sql = (q) => execFileSync('docker', ['exec', '-i', DB, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', q], { stdio: 'pipe' }).toString().trim();

// Служебный ключ локального Supabase: подписан стандартным секретом, одинаковым у всех.
const part = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const head = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ iss: 'supabase-demo', role: 'service_role', exp: 1983812996 })}`;
const SERVICE = `${head}.${createHmac('sha256', 'super-secret-jwt-token-with-at-least-32-characters-long').update(head).digest('base64url')}`;

let handler;
globalThis.Deno = {
  env: { get: (k) => ({ TELEGRAM_BOT_TOKEN: TOKEN, SUPABASE_URL: API, SUPABASE_SERVICE_ROLE_KEY: SERVICE })[k] },
  serve: (fn) => { handler = fn; },
};
const sent = [];
let blocked = 0;
const photos = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.telegram.org/')) return realFetch(url, init);
  if (String(url).includes('/file/')) return new Response(String(url).split('/').at(-1));
  if (String(url).endsWith('/getUserProfilePhotos')) {
    const has = photos.get(JSON.parse(init.body).user_id);
    return Response.json({ ok: true, result: { photos: has ? [[{ file_id: has }, { file_id: 'big' }]] : [] } });
  }
  if (String(url).endsWith('/getFile')) return Response.json({ ok: true, result: { file_path: `photos/${JSON.parse(init.body).file_id}` } });
  if (JSON.parse(init.body).chat_id === blocked) return Response.json({ ok: false, description: 'Forbidden: bot was blocked by the user' });
  sent.push({ method: String(url).split('/').at(-1), ...JSON.parse(init.body) });
  return Response.json({ ok: true, result: { username: 'test_bot' } });
};
await import('../../supabase/functions/telegram/index.ts');

const URL_ = `${API}/functions/v1/telegram`;
const SECRET = createHmac('sha256', TOKEN).update('podhod-webhook').digest('hex');
const post = (body, headers = {}) => handler(new Request(URL_, { method: 'POST', body: JSON.stringify(body), headers }));
const chat = (from, more = {}, secret = SECRET) =>
  post({ message: { chat: { id: from.id, type: 'private' }, from, ...more } }, { 'x-telegram-bot-api-secret-token': secret });
const share = (from, phone) => chat(from, { contact: { phone_number: phone, user_id: from.id } });
function initData(id, { token = TOKEN, at = Date.now() / 1000 } = {}) {
  const f = { auth_date: String(Math.floor(at)), query_id: 'q', signature: 's', user: JSON.stringify({ id, first_name: 'Имя + я' }) };
  const text = Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join('\n');
  const hash = createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest()).update(text).digest('hex');
  return new URLSearchParams({ ...f, hash }).toString();
}
async function login(id) {
  const reply = await (await post({ initData: initData(id) })).json();
  if (!reply.token_hash) return reply;
  const c = createClient(API, KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.verifyOtp({ token_hash: reply.token_hash, type: 'email' });
  assert.ifError(error);
  return Object.assign(c, { uid: data.user.id });
}
const ok = async (q) => { const r = await q; assert.equal(r.error, null, r.error?.message); return r.data; };
const empty = async (q) => assert.deepEqual(await ok(q), []);
const fails = async (q) => assert.ok((await q).error, 'ожидался отказ');
const person = (first_name, extra) => ({ id: randomInt(1e9, 9e9), first_name, ...extra });
const phone = () => `9989${randomInt(1e7, 9e7)}`;

test('подключение ставит вебхук и кнопку меню', async () => {
  const res = await handler(new Request(URL_));
  assert.equal(res.status, 200);
  const hook = sent.find((x) => x.method === 'setWebhook');
  assert.deepEqual([hook.url, hook.secret_token], [URL_, SECRET]);
  assert.ok(sent.some((x) => x.method === 'setChatMenuButton'));
});

test('контакт заводит новичка и впускает без пароля', async () => {
  const p = person('Алексей', { last_name: 'Смирнов', username: 'alex' });
  const number = phone();
  await chat(p, { text: '/start' });
  assert.equal(sent.at(-1).reply_markup.keyboard[0][0].request_contact, true);
  assert.deepEqual(await login(p.id), { need: 'contact' });

  await share(p, number);
  assert.ok(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url.startsWith('https://'));
  const c = await login(p.id);
  const me = await ok(c.from('profiles').select('full_name,role,status,is_owner,profile_private!profile_private_id_fkey(phone,telegram)').eq('id', c.uid).single());
  assert.deepEqual(me, { full_name: 'Алексей Смирнов', role: null, status: 'pending', is_owner: false, profile_private: { phone: `+${number}`, telegram: '@alex' } });

  // Повторный контакт обновляет телефон той же записи.
  const next = phone();
  await share(p, `+${next}`);
  const again = await login(p.id);
  assert.equal(again.uid, c.uid);
  assert.equal((await ok(again.from('profile_private').select('phone').single())).phone, `+${next}`);
});

test('два контакта одновременно не создают двух пользователей', async () => {
  const p = person('Двойной');
  const number = phone();
  await Promise.all([share(p, number), share(p, number), share(p, number)]);
  assert.equal(sql(`select count(*) from auth.users where raw_app_meta_data->>'telegram_id' = '${p.id}'`), '1');
});

test('чужой контакт и подделки не проходят', async () => {
  const p = person('Чужой');
  await chat(p, { contact: { phone_number: phone(), user_id: 5 } });
  await chat(p, { contact: { phone_number: phone() } });
  assert.deepEqual(await login(p.id), { need: 'contact' });
  assert.equal((await chat(p, { contact: { phone_number: phone(), user_id: p.id } }, 'x')).status, 401);
  assert.deepEqual(await login(p.id), { need: 'contact' });
  await share(p, phone());
  for (const bad of [initData(p.id, { token: '2:other' }), initData(p.id, { at: Date.now() / 1000 - 90_000 }), initData(p.id).replace(String(p.id), String(p.id + 1)), '', 'hash='])
    assert.equal((await post({ initData: bad })).status, 401);
});

test('владелец и роли', async () => {
  const [o, a, b] = [person('Владелец'), person('Помощник'), person('Тренер')];
  const number = phone();
  assert.throws(() => sql(`select private.make_owner('${number}')`), /не найден/);
  await share(o, number);
  await share(a, phone());
  await share(b, phone());
  const helper = await login(a.id);
  const coach = await login(b.id);
  await fails(helper.rpc('review_user', { user_id: helper.uid, new_role: 'coach' }));
  await empty(helper.from('coach_profiles').select());
  await fails(helper.rpc('set_user_role', { user_id: helper.uid, new_role: 'admin' }));
  await fails(helper.rpc('telegram_user', { tg_id: o.id }));
  await fails(helper.rpc('telegram_save', { tg_id: a.id, tg_phone: number, tg_username: '' }));
  await fails(helper.from('profiles').update({ is_owner: true }).eq('id', helper.uid));
  // Чужой номер в профиле не помогает стать владельцем: сверяем с подтверждённым.
  await ok(helper.from('profile_private').update({ phone: `+${number}` }).eq('id', helper.uid));
  assert.match(sql(`select private.make_owner('+${number.slice(0, 3)} ${number.slice(3)}')`), /Владелец/);

  const owner = await login(o.id);
  // Новичка до выдачи роли администратором не сделать, сначала роль.
  await fails(owner.rpc('set_user_role', { user_id: helper.uid, new_role: 'admin' }));
  await ok(owner.rpc('review_user', { user_id: helper.uid, new_role: 'athlete' }));
  await ok(owner.rpc('set_user_role', { user_id: helper.uid, new_role: 'admin' }));
  // Назначенный администратор определяет новичка в тренеры.
  await ok(helper.rpc('review_user', { user_id: coach.uid, new_role: 'coach' }));
  assert.equal((await ok(coach.from('coach_profiles').select('id').eq('id', coach.uid))).length, 1);
  await fails(helper.rpc('set_user_role', { user_id: coach.uid, new_role: 'admin' }));
  await fails(helper.rpc('set_user_role', { user_id: owner.uid, new_role: 'athlete' }));
  await fails(helper.rpc('set_user_access', { user_id: owner.uid, enabled: false }));
  await fails(owner.rpc('set_user_role', { user_id: owner.uid, new_role: 'athlete' }));

  await ok(helper.rpc('set_user_role', { user_id: coach.uid, new_role: 'athlete' }));
  await ok(helper.rpc('set_user_role', { user_id: coach.uid, new_role: 'coach' }));

  // Тренер с учеником сначала завершает занятия.
  const s = person('Ученик');
  await share(s, phone());
  const student = await login(s.id);
  await ok(helper.rpc('review_user', { user_id: student.uid, new_role: 'athlete' }));
  const req = await ok(student.from('coach_requests').insert({ coach_id: coach.uid, kind: 'join', goal: 'gain' }).select().single());
  await ok(coach.rpc('decide_request', { request_id: req.id, accept: true }));
  await fails(owner.rpc('set_user_role', { user_id: coach.uid, new_role: 'athlete' }));
  await fails(owner.rpc('set_user_role', { user_id: student.uid, new_role: 'coach' }));

  // Закрытый доступ не открывается повторным контактом.
  await ok(owner.rpc('set_user_access', { user_id: student.uid, enabled: false }));
  await share(s, phone());
  assert.equal((await ok((await login(s.id)).from('profiles').select('status').eq('id', student.uid).single())).status, 'disabled');
});

test('владелец тренируется сам и остаётся владельцем', async () => {
  const [o, c, x] = [person('Хозяин'), person('Наставник'), person('Прохожий')];
  const number = phone();
  for (const [p, n] of [[o, number], [c, phone()], [x, phone()]]) await share(p, n);
  sql(`select private.make_owner('${number}')`);
  const [owner, coach, other] = [await login(o.id), await login(c.id), await login(x.id)];
  await ok(owner.rpc('review_user', { user_id: coach.uid, new_role: 'coach' }));
  await ok(owner.rpc('review_user', { user_id: other.uid, new_role: 'athlete' }));

  const ask = () => owner.from('coach_requests').insert({ coach_id: coach.uid, kind: 'join', goal: 'gain' }).select().single();
  await fails(ask());
  await fails(other.rpc('start_training'));
  await fails(owner.from('profiles').update({ trains: true }).eq('id', owner.uid));
  await ok(owner.rpc('start_training'));
  await ok(owner.rpc('start_training'));

  const req = await ok(ask());
  await ok(coach.rpc('decide_request', { request_id: req.id, accept: true }));
  await ok(owner.from('body_weights').insert({ day: '2026-12-29', kg: 80 }));
  assert.equal((await ok(coach.from('body_weights').select().eq('athlete_id', owner.uid))).length, 1);
  await ok(owner.from('messages').insert({ coach_id: coach.uid, athlete_id: owner.uid, body: 'Привет' }));

  // Права управления на месте, а чужие тренировки и записи писать по-прежнему нельзя.
  await ok(owner.rpc('set_user_role', { user_id: other.uid, new_role: 'admin' }));
  await fails(owner.from('body_weights').insert({ athlete_id: coach.uid, day: '2026-12-29', kg: 80 }));
  // Снятый администратор теряет и вторую возможность.
  await ok(other.rpc('start_training'));
  await ok(owner.rpc('set_user_role', { user_id: other.uid, new_role: 'coach' }));
  assert.equal((await ok(other.from('profiles').select('trains').eq('id', other.uid).single())).trains, false);
});

test('бот поздравляет с каждой новой ролью один раз', async () => {
  const [o, a, b] = [person('Старший'), person('Мария', { last_name: 'Ковалёва' }), person('Молчун')];
  const number = phone();
  for (const [p, n] of [[o, number], [a, phone()], [b, phone()]]) await share(p, n);
  const uid = async (p) => (await login(p.id)).uid;
  const got = (p) => sent.filter((x) => x.method === 'sendMessage' && x.chat_id === p.id && x.text.includes('Поздравляем'));
  const flush = () => post({ flush: true });
  sql(`select private.make_owner('${number}')`);
  const owner = await login(o.id);
  const maria = await uid(a);

  await flush();
  assert.match(got(o)[0].text, /владелец/);
  assert.equal(got(a).length, 0);
  await ok(owner.rpc('review_user', { user_id: maria, new_role: 'athlete' }));
  await Promise.all([flush(), flush(), flush()]);
  assert.equal(got(a).length, 1);
  assert.match(got(a)[0].text, /Поздравляем, Мария![^]*спортсмен/);
  assert.ok(got(a)[0].reply_markup.inline_keyboard[0][0].web_app.url);

  // Закрыть и открыть доступ: роль прежняя, поздравлять не с чем.
  await ok(owner.rpc('set_user_access', { user_id: maria, enabled: false }));
  await ok(owner.rpc('set_user_access', { user_id: maria, enabled: true }));
  await flush();
  assert.equal(got(a).length, 1);
  await ok(owner.rpc('set_user_role', { user_id: maria, new_role: 'coach' }));
  await flush();
  assert.match(got(a)[1].text, /тренер/);

  // Бот остановлен: роль всё равно назначена, ошибка записана.
  blocked = b.id;
  const silent = await uid(b);
  await ok(owner.rpc('review_user', { user_id: silent, new_role: 'athlete' }));
  assert.equal((await flush()).status, 200);
  assert.match(sql(`select error from private.bot_messages where user_id = '${silent}' and sent_at is null`), /blocked/);
  await fails(owner.rpc('bot_take_messages'));
  await fails(owner.rpc('bot_message_done', { message_id: 1 }));
});

test('фото из Telegram видят администратор и сам человек', async () => {
  const [o, a, b] = [person('Глава'), person('Фотогеничный'), person('Любопытный')];
  photos.set(a.id, 'small');
  const number = phone();
  for (const [p, n] of [[o, number], [a, phone()], [b, phone()]]) await share(p, n);
  sql(`select private.make_owner('${number}')`);
  const [owner, own, other] = [await login(o.id), await login(a.id), await login(b.id)];
  await ok(owner.rpc('review_user', { user_id: other.uid, new_role: 'athlete' }));
  const read = async (c) => (await ok(c.from('profile_photos').select('photo').eq('id', own.uid)))[0]?.photo;
  assert.equal(await read(owner), `data:image/jpeg;base64,${Buffer.from('small').toString('base64')}`);
  assert.ok(await read(own));
  assert.equal(await read(other), undefined);
  await fails(owner.from('profile_photos').insert({ id: other.uid, photo: 'data:image/png;base64,' }));
  await fails(owner.rpc('bot_photos_due'));
  await fails(owner.rpc('bot_photo_done', { person: own.uid, new_photo: null }));

  // Неделю фото не трогаем, потом замечаем, что его убрали.
  photos.delete(a.id);
  await post({ flush: true });
  assert.ok(await read(owner));
  sql(`update private.telegram_accounts set photo_due_at = now() where user_id = '${own.uid}'`);
  await post({ flush: true });
  assert.equal(await read(owner), undefined);
});

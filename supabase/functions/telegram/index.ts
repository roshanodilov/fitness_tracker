// Бот «Подход»: принимает контакт в чате и впускает в приложение, открытое из Telegram.
//
// Один файл без зависимостей: его можно вставить в редактор функций на сайте Supabase.
// Имя функции: telegram. Проверка JWT выключена: Telegram её не проходит, подлинность проверяем сами.
// Секрет: TELEGRAM_BOT_TOKEN. По желанию APP_URL, адрес приложения.
//
// GET         подключает бота к этой функции, достаточно открыть адрес в браузере;
// POST        от Telegram: сообщения боту, подпись в заголовке;
// POST {flush}     от базы и панели администратора: отправляет сообщения из очереди и обновляет фото;
// POST {initData}  от приложения: проверяет подпись Telegram и выдаёт одноразовый ключ входа.

const env = (name: string) => Deno.env.get(name) ?? '';
const TOKEN = env('TELEGRAM_BOT_TOKEN').trim();
const APP_URL = env('APP_URL').trim() || 'https://fitnesstracker-mobile.vercel.app';
const API = env('SUPABASE_URL');
const KEY = env('SUPABASE_SERVICE_ROLE_KEY') || Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'))[0] as string;
const MAX_AGE = 24 * 60 * 60;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' } });

// ---------- подписи ----------

const utf8 = new TextEncoder();

async function hmac(key: Uint8Array, text: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, utf8.encode(text)));
}
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Сравнение, время которого не подсказывает, где ошибка. */
function same(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Секрет вебхука выводим из токена, чтобы не заводить ещё одну настройку.
const hookSecret = async () => hex(await hmac(utf8.encode(TOKEN), 'podhod-webhook'));

/** Кто открыл приложение. null: данные подделаны или устарели. */
async function readInitData(initData: string): Promise<{ id: number } | null> {
  const fields = new URLSearchParams(initData);
  const hash = fields.get('hash') ?? '';
  fields.delete('hash');
  const text = [...fields].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const good = hex(await hmac(await hmac(utf8.encode('WebAppData'), TOKEN), text));
  if (!same(good, hash)) return null;
  if (!(Date.now() / 1000 - Number(fields.get('auth_date')) < MAX_AGE)) return null;
  const user = JSON.parse(fields.get('user') ?? 'null');
  return Number.isSafeInteger(user?.id) ? user : null;
}

// ---------- Supabase и Telegram ----------

async function supabase(path: string, body?: unknown, method = 'POST') {
  const res = await fetch(API + path, {
    method,
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function telegram(method: string, body: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }).catch(() => {
    // Исходную ошибку не пробрасываем: в её тексте адрес с токеном.
    throw new Error(`Telegram ${method}: нет связи`);
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
  return data.result;
}

const findUser = (id: number): Promise<string | null> => supabase('/rest/v1/rpc/telegram_user', { tg_id: id });

type Person = { id: number; first_name?: string; last_name?: string; username?: string };

/** Сохраняет контакт, при первом обращении заводит новичка: роль ему даст администратор. */
async function saveContact(from: Person, phone: string) {
  const contact = { tg_id: from.id, tg_phone: `+${phone.replace(/\D/g, '')}`, tg_username: from.username ?? '' };
  if (await supabase('/rest/v1/rpc/telegram_save', contact)) return;
  // Почта служебная и случайная: письма на неё не ходят, угадать и занять её заранее нельзя.
  const user = await supabase('/auth/v1/admin/users', {
    email: `tg-${crypto.randomUUID()}@telegram.invalid`,
    email_confirm: true,
    app_metadata: { telegram_id: from.id },
    user_metadata: { full_name: [from.first_name, from.last_name].filter(Boolean).join(' '), wants_role: 'athlete' },
  });
  let saved: string | null = null;
  try {
    saved = await supabase('/rest/v1/rpc/telegram_save', { ...contact, new_user: user.id });
  } finally {
    // Не сохранилось или контакт пришёл дважды одновременно: лишнюю учётную запись убираем.
    if (saved !== user.id) await supabase(`/auth/v1/admin/users/${user.id}`, undefined, 'DELETE');
  }
}

// ---------- чат с ботом ----------

const ASK = { keyboard: [[{ text: 'Поделиться контактом', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };
const OPEN = { inline_keyboard: [[{ text: 'Открыть приложение', web_app: { url: APP_URL } }]] };

type Message = { chat: { id: number; type: string }; from?: Person; contact?: { phone_number: string; user_id?: number } };

async function onMessage(m: Message) {
  if (m.chat.type !== 'private' || !m.from) return;
  const say = (text: string, reply_markup: unknown) => telegram('sendMessage', { chat_id: m.chat.id, text, reply_markup });
  try {
    if (m.contact) {
      if (m.contact.user_id !== m.from.id) {
        await say('Это контакт другого человека. Нажмите кнопку «Поделиться контактом» внизу, чтобы отправить свой.', ASK);
        return;
      }
      await saveContact(m.from, m.contact.phone_number);
      await say('Спасибо, контакт сохранён.', { remove_keyboard: true });
      await say('Откройте приложение, пароль не нужен. Если вы здесь впервые, администратор определит вашу роль: спортсмен или тренер.', OPEN);
      await refreshPhotos().catch(console.error);
    } else if (await findUser(m.from.id)) {
      await say('С возвращением! Тренировки, питание и чат с тренером здесь:', OPEN);
    } else {
      await say('Здравствуйте! Это «Подход», приложение для тренера и спортсмена.\n\nПоделитесь контактом, чтобы войти. Номер телефона увидят только ваш тренер и администратор.', ASK);
    }
  } catch (e) {
    console.error(e);
    await say('Не получилось, попробуйте ещё раз через минуту.', m.contact ? ASK : { remove_keyboard: true }).catch(console.error);
  }
}

// ---------- сообщения из очереди ----------

type Queued = { id: number; kind: string; telegram_id: number; full_name: string; role: 'athlete' | 'coach' | 'admin'; is_owner: boolean };

const ROLE_TEXT = {
  athlete: 'Теперь вы спортсмен в «Подходе». Выберите тренера и отправьте ему заявку: он составит программу и будет вести вас к цели.',
  coach: 'Теперь вы тренер в «Подходе». Заполните карточку, и спортсмены смогут отправлять вам заявки.',
  admin: 'Теперь вы администратор «Подхода». Новички ждут, когда вы определите их роль.',
  owner: 'Теперь вы владелец «Подхода». Вам доступны все разделы управления и назначение администраторов.',
};

async function flush() {
  const list: Queued[] = await supabase('/rest/v1/rpc/bot_take_messages', {});
  for (const m of list) {
    let failure: string | null = null;
    try {
      const name = m.full_name.trim().split(/\s+/)[0];
      await telegram('sendMessage', {
        chat_id: m.telegram_id,
        text: `🎉 Поздравляем, ${name}!\n\n${ROLE_TEXT[m.is_owner ? 'owner' : m.role]}`,
        reply_markup: { inline_keyboard: [[{ text: 'Войти в приложение', web_app: { url: APP_URL } }]] },
      });
    } catch (e) {
      // Например, человек остановил бота.
      console.error(e);
      failure = String((e as Error).message);
    }
    await supabase('/rest/v1/rpc/bot_message_done', { message_id: m.id, failure });
  }
  await refreshPhotos();
  return json({ ok: true });
}

// ---------- фото ----------

/** Фото человека в виде data:-адреса. null: фото нет или оно скрыто настройками Telegram. */
async function readPhoto(id: number): Promise<string | null> {
  const { photos } = await telegram('getUserProfilePhotos', { user_id: id, limit: 1 });
  const small = photos?.[0]?.[0];
  if (!small) return null;
  const { file_path } = await telegram('getFile', { file_id: small.file_id });
  const res = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file_path}`).catch(() => null);
  // Адрес с токеном в ошибку не пишем.
  if (!res?.ok) throw new Error('Telegram: фото не загрузилось');
  const bytes = new Uint8Array(await res.arrayBuffer());
  return `data:image/jpeg;base64,${btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))}`;
}

async function refreshPhotos() {
  const due: { user_id: string; telegram_id: number }[] = await supabase('/rest/v1/rpc/bot_photos_due', {});
  await Promise.all(due.map(async (p) => {
    try {
      await supabase('/rest/v1/rpc/bot_photo_done', { person: p.user_id, new_photo: await readPhoto(p.telegram_id) });
    } catch (e) {
      console.error(e);
    }
  }));
}

// ---------- вход в приложение ----------

async function signIn(initData: string) {
  const person = await readInitData(initData);
  if (!person) return json({ error: 'Telegram не подтвердил вход. Закройте приложение и откройте его из бота снова' }, 401);
  const id = await findUser(person.id);
  if (!id) return json({ need: 'contact' });
  const user = await supabase(`/auth/v1/admin/users/${id}`, undefined, 'GET');
  const link = await supabase('/auth/v1/admin/generate_link', { type: 'magiclink', email: user.email });
  return json({ token_hash: link.hashed_token });
}

// ---------- подключение ----------

async function connect(url: URL) {
  const name = url.pathname.split('/').filter(Boolean).at(-1);
  if (name !== 'telegram') return json({ 'ошибка': `Функция называется «${name}», а должна называться «telegram»` }, 400);
  const bot = await telegram('getMe', {}).catch(() => null);
  if (!bot) return json({ 'ошибка': 'Telegram не принял токен. Проверьте секрет TELEGRAM_BOT_TOKEN' }, 400);
  // Заодно проверяем, что в базе есть нужные функции.
  const ready = await findUser(0).then(() => true, (e) => { console.error(e); return false; });
  if (!ready) return json({ 'ошибка': 'В базе нет функций для Telegram. Сначала выполните SQL из инструкции' }, 400);
  await telegram('setWebhook', { url: `${API}/functions/v1/telegram`, secret_token: await hookSecret(), allowed_updates: ['message'] });
  await telegram('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Открыть', web_app: { url: APP_URL } } });
  return json({ 'готово': `Бот @${bot.username} подключён` });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (!TOKEN) return json({ error: 'В секретах функции нет TELEGRAM_BOT_TOKEN' }, 500);
  try {
    if (req.method === 'GET') return await connect(new URL(req.url));
    if (req.method !== 'POST') return json({ error: 'Метод не поддерживается' }, 405);
    const secret = req.headers.get('x-telegram-bot-api-secret-token');
    if (secret !== null) {
      if (!same(await hookSecret(), secret)) return json({ error: 'Неверная подпись' }, 401);
      const update = await req.json();
      if (update.message) await onMessage(update.message);
      return json({ ok: true });
    }
    const { initData, flush: wake } = await req.json();
    if (wake === true) return await flush();
    return await signIn(String(initData ?? ''));
  } catch (e) {
    // Подробности только в журнал: в тексте может быть служебная информация.
    console.error(e);
    return json({ error: 'Сервер бота не ответил. Подробности в журнале функции telegram' }, 500);
  }
});

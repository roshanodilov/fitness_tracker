const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n: number) => String(n).padStart(2, '0');

/** 600000 → «600 000», 82.5 → «82,5». Без Intl: на Android он есть не во всех сборках. */
export function num(value: number): string {
  const [int, frac] = String(Math.round(value * 100) / 100).split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (frac ? `,${frac}` : '');
}

export function plural(n: number, one: string, few: string, many: string): string {
  const d = Math.abs(n) % 10;
  const h = Math.abs(n) % 100;
  const word = h > 10 && h < 20 ? many : d === 1 ? one : d > 1 && d < 5 ? few : many;
  return `${n} ${word}`;
}

export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 864e5);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (days === 0) return `сегодня, ${time}`;
  if (days === 1) return `вчера, ${time}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

export function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  return hour < 18 ? 'Добрый день' : 'Добрый вечер';
}

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? '';
export const initials = (full: string) =>
  full.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

/** Число из поля ввода: принимает запятую, пустое поле даёт null, мусор даёт NaN. */
export function parseNum(text: string): number | null {
  const t = text.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (t === '') return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** «05.03.1998» → «1998-03-05». Несуществующая дата даёт null. */
export function parseDate(text: string): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

export const showDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');

export function age(birth: string, now = new Date()): number {
  const [y, m, d] = birth.split('-').map(Number);
  const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d);
  return now.getFullYear() - y - (had ? 0 : 1);
}

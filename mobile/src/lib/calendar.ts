import type { Enums } from './database.types';

export const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const GENITIVE = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n: number) => String(n).padStart(2, '0');

// Дни храним строкой «2026-12-29» по часам телефона: так день не съезжает из-за часового пояса.
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export function parse(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(day: string, n: number): string {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(y, m - 1 + n, 1)).slice(0, 7);
}
export const weekday = (day: string) => (parse(day).getDay() + 6) % 7;

/** Полные недели, которые закрывают месяц «2026-12». */
export function monthDays(month: string): string[] {
  const first = `${month}-01`;
  const start = addDays(first, -weekday(first));
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const days: string[] = [];
  for (let d = start; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

export function dayLabel(day: string): string {
  const now = today();
  if (day === now) return 'Сегодня';
  if (day === addDays(now, 1)) return 'Завтра';
  if (day === addDays(now, -1)) return 'Вчера';
  const d = parse(day);
  return `${WEEKDAYS[weekday(day)]}, ${d.getDate()} ${GENITIVE[d.getMonth()]}`;
}

/** «29 января», а в чужом году «29 января 2028». Принимает день или момент времени. */
export function shortDate(at: string): string {
  const d = at.length > 10 ? new Date(at) : parse(at);
  const year = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${GENITIVE[d.getMonth()]}${year}`;
}

export function duration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:${pad(Math.floor((s % 3600) / 60))}` : Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** «9:5» не подходит, «9:05» и «18:30» подходят. */
export function parseTime(text: string): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${pad(Number(m[1]))}:${m[2]}` : null;
}
export const showTime = (time: string | null) => (time ? time.slice(0, 5) : '');

export type Phase = Enums<'workout_status'>;

/** Пропуск в базе не хранится: это неначатая тренировка, день которой прошёл. */
export function phaseOf(w: { status: Phase; day: string }): Phase {
  const waiting = w.status === 'pending' || w.status === 'confirmed' || w.status === 'move_requested';
  return waiting && w.day < today() ? 'missed' : w.status;
}

export const PHASES: Record<Phase, { label: string; tone: 'lime' | 'done' | 'wait' | 'bad' }> = {
  pending: { label: 'Ждёт подтверждения', tone: 'wait' },
  confirmed: { label: 'Подтверждено', tone: 'lime' },
  move_requested: { label: 'Просит перенести', tone: 'wait' },
  in_progress: { label: 'Идёт', tone: 'lime' },
  done: { label: 'Выполнено', tone: 'done' },
  missed: { label: 'Пропущено', tone: 'bad' },
};

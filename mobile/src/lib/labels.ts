import type { Enums } from './database.types';

export const GOALS: Record<Enums<'athlete_goal'>, string> = {
  gain: 'Набор массы',
  lose: 'Снижение веса',
  strength: 'Сила',
  relief: 'Рельеф',
  health: 'Здоровье',
};

export const MUSCLES: Record<Enums<'muscle_group'>, string> = {
  chest: 'Грудь',
  back: 'Спина',
  legs: 'Ноги',
  shoulders: 'Плечи',
  arms: 'Руки',
  core: 'Кор',
  cardio: 'Кардио',
};

export const UNITS: Record<Enums<'exercise_unit'>, string> = { reps: 'Повторы', seconds: 'Секунды' };

export const REQUEST_KIND: Record<Enums<'request_kind'>, string> = {
  join: 'Подключение',
  trial: 'Пробная сессия',
};

export const REQUEST_STATUS: Record<Enums<'request_status'>, { label: string; tone: 'wait' | 'done' | 'bad' | 'mute' }> = {
  sent: { label: 'Ждём ответа', tone: 'wait' },
  accepted: { label: 'Принята', tone: 'done' },
  declined: { label: 'Отклонена', tone: 'bad' },
  cancelled: { label: 'Отозвана', tone: 'mute' },
};

export const SPECIALTIES = [
  'Набор массы', 'Снижение веса', 'Сила', 'Рельеф', 'Функциональный тренинг',
  'Кроссфит', 'Реабилитация', 'Йога', 'Растяжка', 'Пилатес',
];

export const entries = <K extends string, V>(map: Record<K, V>) => Object.entries(map) as [K, V][];

export const ROLES: Record<Enums<'app_role'>, string> = { athlete: 'Спортсмен', coach: 'Тренер', admin: 'Администратор' };

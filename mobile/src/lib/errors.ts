const AUTH: Record<string, string> = {
  invalid_credentials: 'Неверная почта или пароль',
  email_not_confirmed: 'Подтвердите почту: ссылка в письме, которое мы отправили',
  user_already_exists: 'Эта почта уже зарегистрирована. Попробуйте войти',
  email_exists: 'Эта почта уже зарегистрирована. Попробуйте войти',
  weak_password: 'Слишком простой пароль',
  email_address_invalid: 'Проверьте адрес почты',
  over_email_send_rate_limit: 'Слишком много писем подряд. Попробуйте позже',
  over_request_rate_limit: 'Слишком много попыток. Попробуйте через несколько минут',
};

const DB: Record<string, string> = {
  '23505': 'Такая запись уже есть',
  '23514': 'Проверьте введённые данные',
  '42501': 'Недостаточно прав для этого действия',
};

/** Понятный текст ошибки. Сообщения наших функций в базе уже написаны по-русски. */
export function errorText(error: unknown): string {
  const e = (error ?? {}) as { code?: string; message?: string };
  if (e.message && /[а-яё]/i.test(e.message)) return e.message;
  if (e.code && AUTH[e.code]) return AUTH[e.code];
  if (e.code && DB[e.code]) return DB[e.code];
  if (/fetch|network/i.test(e.message ?? '')) return 'Нет связи с сервером. Проверьте интернет';
  return 'Что-то пошло не так. Попробуйте ещё раз';
}

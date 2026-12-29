# Запуск через Telegram-бота

Всё делается в браузере. Надписи на сайтах могут немного отличаться.

## 1. База данных

1. Войдите на [supabase.com](https://supabase.com/dashboard), нажмите **New project**. Придумайте имя и пароль базы, регион выберите Frankfurt. Подождите пару минут.
2. Откройте [файл установки](https://raw.githubusercontent.com/roshanodilov/fitness_tracker/claude/project-thread-bwrjow/supabase/setup.sql), нажмите Ctrl+A и Ctrl+C.
3. В Supabase откройте **SQL Editor**, вставьте текст (Ctrl+V) и нажмите **Run**. Если появится предупреждение, выберите **Run without RLS**: файл сам включает эту защиту. Файл запускается один раз.
4. Откройте **Authentication**, затем **Sign In / Providers**, затем **Email**. Выключите **Confirm email** и сохраните: новых людей и так проверяет администратор.
5. Нажмите **Connect** вверху страницы. Скопируйте адрес проекта (`https://….supabase.co`) и ключ, который начинается с `sb_publishable_`. Если ключа нет, создайте его в **Settings → API Keys**. Ключ `sb_secret_` никому не давайте и никуда не вставляйте.

## 2. Адрес приложения

1. Откройте [vercel.com/new](https://vercel.com/new), войдите через GitHub и нажмите **Import** рядом с `fitness_tracker`. Если его нет в списке, дайте Vercel доступ к репозиторию по ссылке на той же странице.
2. В **Root Directory** нажмите **Edit** и выберите `mobile`. Остальные настройки сборки возьмутся из `vercel.json`.
3. В разделе **Environment Variables** добавьте две переменные:

   | Имя | Значение |
   | --- | --- |
   | `EXPO_PUBLIC_SUPABASE_URL` | адрес проекта |
   | `EXPO_PUBLIC_SUPABASE_KEY` | ключ `sb_publishable_…` |

4. Нажмите **Deploy**. Через несколько минут появится адрес вида `https://имя.vercel.app`. Откройте его в приватном окне: должна появиться страница входа.

Если переменные добавлены или исправлены позже, запустите публикацию заново: **Deployments → … → Redeploy**.

Бесплатный тариф Vercel только для личного, некоммерческого использования. Для платной работы с клиентами нужен Pro. Настройки для Netlify тоже остались в `netlify.toml`.

## 3. Бот

1. В Telegram откройте [@BotFather](https://t.me/BotFather), отправьте `/newbot`, задайте имя и адрес бота, который заканчивается на `bot`.
2. Отправьте `/setmenubutton`, выберите бота, пришлите адрес из шага 2, затем текст кнопки: `Открыть`.
3. Откройте своего бота, нажмите **Start**, затем кнопку **Открыть** слева от поля сообщения.

BotFather пришлёт токен бота. Это пароль: его вставляют только в секреты Supabase на следующем шаге.

## 4. Вход через Telegram

1. Если база установлена до появления этого раздела, выполните в **SQL Editor** [обновление](https://raw.githubusercontent.com/roshanodilov/fitness_tracker/claude/project-thread-bwrjow/supabase/updates/20261229000700_telegram.sql). Для новой базы оно уже входит в `setup.sql`.
2. В Supabase откройте **Edge Functions → Secrets**, добавьте секрет `TELEGRAM_BOT_TOKEN` с токеном бота и сохраните. Если адрес приложения другой, добавьте ещё `APP_URL`.
3. **Edge Functions → Deploy a new function → Via Editor**. Имя функции: `telegram`. Удалите пример, вставьте [код бота](https://raw.githubusercontent.com/roshanodilov/fitness_tracker/claude/project-thread-bwrjow/supabase/functions/telegram/index.ts) и нажмите **Deploy function**.
4. Откройте функцию, в её настройках выключите проверку JWT (**Verify JWT**) и сохраните. Подлинность запросов функция проверяет сама.
5. Откройте в браузере `https://ВАШ-ПРОЕКТ.supabase.co/functions/v1/telegram`. Должно появиться «готово: Бот … подключён».

Если имя бота не `fitnessuzbekistan_bot`, добавьте в Vercel переменную `EXPO_PUBLIC_TELEGRAM_BOT`.

## 5. Владелец

1. Откройте бота, нажмите **Start** и поделитесь контактом.
2. В **SQL Editor** выполните, подставив номер этого аккаунта Telegram:

   ```sql
   select private.make_owner('+998901234567');
   ```

3. Откройте приложение заново.

## Роли

- **Новичок**: поделился контактом и ждёт. Роль ему даёт администратор на вкладке «Новички».
- **Спортсмен** и **тренер**: администратор может поменять одну роль на другую.
- **Администратор**: видит новичков, тренеров и спортсменов, открывает и закрывает доступ.
- **Владелец**: всё, что администратор, и вкладка «Админы», где он назначает и снимает администраторов.

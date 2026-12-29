// Собирает setup.sql из миграций: node supabase/build-setup.mjs
// Файл для тех, кто создаёт базу через SQL Editor и не ставит Supabase CLI.
// В updates/ лежат отдельные обновления для базы, которая уже установлена.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const rows = files.map((f) => {
  const [, version, name] = f.match(/^(\d+)_(.+)\.sql$/);
  return `  ('${version}', '${name}')`;
});

writeFileSync(new URL('setup.sql', import.meta.url), `-- Установка базы «Подход» в новый проект Supabase. Собрано из supabase/migrations, вручную не править.
-- SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

${files.map((f) => `-- ===== ${f} =====\n\n${readFileSync(new URL(f, dir), 'utf8').trim()}\n`).join('\n')}
-- ===== Отметка для Supabase CLI, что эти миграции уже применены =====

create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
${rows.join(',\n')};
`);

// Первые шесть миграций уже стояли в рабочей базе, дальше каждая выходит отдельным обновлением.
mkdirSync(new URL('updates/', import.meta.url), { recursive: true });
files.slice(6).forEach((f, i) => writeFileSync(new URL(`updates/${f}`, import.meta.url), `-- Обновление базы «Подход». SQL Editor: вставить весь файл и нажать Run. Запускать один раз.

${readFileSync(new URL(f, dir), 'utf8').trim()}

insert into supabase_migrations.schema_migrations (version, name) values
${rows[6 + i]};
`));

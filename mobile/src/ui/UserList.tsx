import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Switch } from 'react-native';

import { setAccess, useAction, usersQuery } from '@/data/queries';
import { Avatar, Empty, ErrorNote, Item, Loaded, Screen, SearchField, Title } from './kit';
import { color } from './theme';

/** Список для администратора с переключателем доступа. */
export function UserList({ role, title }: { role: 'athlete' | 'coach'; title: string }) {
  const query = useQuery(usersQuery(role));
  const access = useAction(setAccess);
  const [q, setQ] = useState('');
  return (
    <Screen nav onRefresh={query.refetch} refreshing={query.isRefetching}>
      <Title note="Переключатель открывает и закрывает доступ к приложению">{title}</Title>
      <SearchField value={q} onChangeText={setQ} placeholder="Поиск по имени" />
      <ErrorNote error={access.error} />
      <Loaded query={query}>
        {(all) => {
          const list = all.filter((u) => u.full_name.toLowerCase().includes(q.trim().toLowerCase()));
          if (!list.length) return <Empty>{all.length ? 'Никого не нашли' : 'Пока никого нет'}</Empty>;
          return list.map((u) => {
            const saving = access.isPending && access.variables.id === u.id;
            const on = saving ? access.variables.enabled : u.status === 'active';
            return (
              <Item key={u.id} left={<Avatar name={u.full_name} />} title={u.full_name}
                note={[u.profile_private?.phone, on ? null : 'доступ закрыт'].filter(Boolean).join(' · ') || undefined}
                right={
                  <Switch accessibilityLabel={`Доступ: ${u.full_name}`} value={on} disabled={access.isPending}
                    trackColor={{ true: '#8fb300', false: '#c5c8bd' }} thumbColor={color.card}
                    onValueChange={(enabled) => access.mutate({ id: u.id, enabled })} />
                } />
            );
          });
        }}
      </Loaded>
    </Screen>
  );
}

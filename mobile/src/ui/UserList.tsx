import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Switch } from 'react-native';

import { setAccess, setRole, useAction, usersQuery } from '@/data/queries';
import type { Enums } from '@/lib/database.types';
import { entries, ROLES } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Contacts } from './Contacts';
import { Avatar, Button, Empty, ErrorNote, Item, Loaded, Screen, SearchField, Sheet, Tag, Text, Title } from './kit';
import { color } from './theme';

type Role = Enums<'app_role'>;
type Person = Awaited<ReturnType<NonNullable<ReturnType<typeof usersQuery>['queryFn']>>>[number];

const NOTE: Record<Role, string> = {
  athlete: 'Нажмите на человека, чтобы сменить роль',
  coach: 'Чтобы добавить тренера, откройте его среди спортсменов и смените роль',
  admin: 'Эту панель видите только вы, владелец',
};

/** Список для администратора: доступ и роль. */
export function UserList({ role, title, action }: { role: Role; title: string; action?: ReactNode }) {
  const query = useQuery(usersQuery(role));
  const access = useAction(setAccess);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Person>();
  return (
    <Screen nav onRefresh={query.refetch} refreshing={query.isRefetching}>
      <Title note={NOTE[role]}>{title}</Title>
      {action}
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
              <Item key={u.id} left={<Avatar name={u.full_name} />} title={u.full_name} onPress={() => setPicked(u)}
                note={[u.profile_private?.phone, on ? null : 'доступ закрыт'].filter(Boolean).join(' · ') || undefined}
                right={u.is_owner ? <Tag tone="lime">Владелец</Tag> : role === 'admin' ? null : (
                  <Switch accessibilityLabel={`Доступ: ${u.full_name}`} value={on} disabled={access.isPending}
                    trackColor={{ true: '#8fb300', false: '#c5c8bd' }} thumbColor={color.card}
                    onValueChange={(enabled) => access.mutate({ id: u.id, enabled })} />
                )} />
            );
          });
        }}
      </Loaded>
      {picked ? <PersonSheet person={picked} onClose={() => setPicked(undefined)} /> : null}
    </Screen>
  );
}

function PersonSheet({ person, onClose }: { person: Person; onClose: () => void }) {
  const me = useMe();
  const change = useAction(setRole);
  // Администраторов назначает и снимает только владелец, его самого не меняет никто.
  const roles = entries(ROLES).filter(([r]) => r !== person.role && (r !== 'admin' || me.is_owner));
  const allowed = person.status === 'active' && !person.is_owner && (person.role !== 'admin' || me.is_owner);
  return (
    <Sheet open onClose={onClose} title={person.full_name} note={person.is_owner ? 'Владелец' : person.role ? ROLES[person.role] : undefined}>
      <Contacts phone={person.profile_private?.phone} telegram={person.profile_private?.telegram} />
      <ErrorNote error={change.error} />
      {allowed ? roles.map(([r, label]) => (
        <Button key={r} kind="soft" title={`Сделать: ${label.toLowerCase()}`} disabled={change.isPending} busy={change.isPending && change.variables.role === r}
          onPress={() => change.mutate({ id: person.id, role: r }, { onSuccess: onClose })} />
      )) : null}
      {person.status === 'disabled' ? <Text v="note">Чтобы сменить роль, сначала откройте доступ.</Text> : null}
    </Sheet>
  );
}

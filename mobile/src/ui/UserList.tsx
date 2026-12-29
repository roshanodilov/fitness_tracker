import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';

import { usersQuery } from '@/data/queries';
import type { Enums } from '@/lib/database.types';
import { Avatar, Empty, Item, Loaded, Screen, SearchField, Tag, Title } from './kit';
import { color } from './theme';

type Role = Enums<'app_role'>;

const NOTE: Record<Role, string> = {
  athlete: 'Нажмите на человека, чтобы открыть карточку: роль, доступ, оплаты, прогресс',
  coach: 'Чтобы добавить тренера, откройте его среди спортсменов и смените роль',
  admin: 'Эту панель видите только вы, владелец',
};

/** Список для администратора. Роль и доступ меняются в карточке человека. */
export function UserList({ role, title, action }: { role: Role; title: string; action?: ReactNode }) {
  const query = useQuery(usersQuery(role));
  const [q, setQ] = useState('');
  return (
    <Screen nav onRefresh={query.refetch} refreshing={query.isRefetching}>
      <Title note={NOTE[role]}>{title}</Title>
      {action}
      <SearchField value={q} onChangeText={setQ} placeholder="Поиск по имени" />
      <Loaded query={query}>
        {(all) => {
          const list = all.filter((u) => u.full_name.toLowerCase().includes(q.trim().toLowerCase()));
          if (!list.length) return <Empty>{all.length ? 'Никого не нашли' : 'Пока никого нет'}</Empty>;
          return list.map((u) => (
            <Item key={u.id} left={<Avatar name={u.full_name} photo={u.profile_photos?.photo} />} title={u.full_name}
              note={u.profile_private?.phone || undefined} onPress={() => router.push({ pathname: '/person/[id]', params: { id: u.id } })}
              right={u.is_owner ? <Tag tone="lime">Владелец</Tag> : u.status === 'disabled' ? <Tag tone="bad">Заблокирован</Tag>
                : <ChevronRight size={20} color={color.mute} />} />
          ));
        }}
      </Loaded>
    </Screen>
  );
}

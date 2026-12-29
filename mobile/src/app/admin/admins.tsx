import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { ShieldPlus } from 'lucide-react-native';
import { useState } from 'react';

import { setRole, useAction, usersQuery } from '@/data/queries';
import { ROLES } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Button, Empty, ErrorNote, Item, SearchField, Sheet, Text } from '@/ui/kit';
import { UserList } from '@/ui/UserList';

/** Панель владельца: кто управляет приложением. */
export default function Admins() {
  const me = useMe();
  const [adding, setAdding] = useState(false);
  if (!me.is_owner) return <Redirect href="/admin" />;
  return (
    <>
      <UserList role="admin" title="Администраторы" action={
        <Button kind="lime" icon={ShieldPlus} title="Назначить администратора" onPress={() => setAdding(true)} />
      } />
      {adding ? <Pick onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function Pick({ onClose }: { onClose: () => void }) {
  const athletes = useQuery(usersQuery('athlete'));
  const coaches = useQuery(usersQuery('coach'));
  const [q, setQ] = useState('');
  const give = useAction(setRole);
  const list = [...(coaches.data ?? []), ...(athletes.data ?? [])]
    .filter((u) => u.status === 'active' && u.full_name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Sheet open onClose={onClose} title="Назначить администратора" note="Выберите тренера или спортсмена">
      <SearchField value={q} onChangeText={setQ} placeholder="Имя тренера или спортсмена" />
      <ErrorNote error={give.error ?? athletes.error ?? coaches.error} />
      <Text v="note">Роль администратора заменит прежнюю. Вернуть её можно в любой момент.</Text>
      {list.map((u) => (
        <Item key={u.id} left={<Avatar name={u.full_name} photo={u.profile_photos?.photo} />} title={u.full_name} note={u.role ? ROLES[u.role] : undefined}
          onPress={() => { if (!give.isPending) give.mutate({ id: u.id, role: 'admin' }, { onSuccess: onClose }); }} />
      ))}
      {athletes.data && coaches.data && !list.length ? <Empty>Никого не нашли</Empty> : null}
    </Sheet>
  );
}

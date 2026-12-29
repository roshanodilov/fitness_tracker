import { useQueryClient } from '@tanstack/react-query';
import { IdCard, ShieldCheck, UserCheck, Users } from 'lucide-react-native';
import { useEffect } from 'react';

import { refreshPhotos } from '@/data/queries';
import { useMe } from '@/lib/session';
import { PillTabs } from '@/ui/TabBar';

export default function AdminLayout() {
  const owner = useMe().is_owner;
  const client = useQueryClient();
  useEffect(() => {
    refreshPhotos().then(() => {
      client.invalidateQueries({ queryKey: ['users'] });
      client.invalidateQueries({ queryKey: ['registrations'] });
    });
  }, [client]);
  return (
    <PillTabs items={[
      { name: 'index', label: 'Новички', icon: UserCheck },
      { name: 'coaches', label: 'Тренеры', icon: IdCard },
      { name: 'athletes', label: 'Спортсмены', icon: Users },
      ...(owner ? [{ name: 'admins', label: 'Админы', icon: ShieldCheck }] : []),
    ]} />
  );
}

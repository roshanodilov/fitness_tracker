import { IdCard, ShieldCheck, UserCheck, Users } from 'lucide-react-native';

import { useMe } from '@/lib/session';
import { PillTabs } from '@/ui/TabBar';

export default function AdminLayout() {
  const owner = useMe().is_owner;
  return (
    <PillTabs items={[
      { name: 'index', label: 'Новички', icon: UserCheck },
      { name: 'coaches', label: 'Тренеры', icon: IdCard },
      { name: 'athletes', label: 'Спортсмены', icon: Users },
      ...(owner ? [{ name: 'admins', label: 'Админы', icon: ShieldCheck }] : []),
    ]} />
  );
}

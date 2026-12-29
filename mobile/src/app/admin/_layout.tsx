import { IdCard, UserCheck, Users } from 'lucide-react-native';

import { PillTabs } from '@/ui/TabBar';

export default function AdminLayout() {
  return (
    <PillTabs items={[
      { name: 'index', label: 'Заявки', icon: UserCheck },
      { name: 'coaches', label: 'Тренеры', icon: IdCard },
      { name: 'athletes', label: 'Спортсмены', icon: Users },
    ]} />
  );
}

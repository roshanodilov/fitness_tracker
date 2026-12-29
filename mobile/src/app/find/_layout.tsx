import { Search, Send } from 'lucide-react-native';

import { PillTabs } from '@/ui/TabBar';

export default function FindLayout() {
  return <PillTabs items={[{ name: 'index', label: 'Тренеры', icon: Search }, { name: 'requests', label: 'Мои заявки', icon: Send }]} />;
}

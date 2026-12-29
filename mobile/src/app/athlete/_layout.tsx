import { CalendarDays, ChartLine, House, MessageCircle, Utensils } from 'lucide-react-native';

import { PillTabs } from '@/ui/TabBar';

export default function AthleteLayout() {
  return (
    <PillTabs items={[
      { name: 'index', label: 'Главная', icon: House },
      { name: 'plan', label: 'План', icon: CalendarDays },
      { name: 'food', label: 'Питание', icon: Utensils },
      { name: 'progress', label: 'Прогресс', icon: ChartLine },
      { name: 'chat', label: 'Чат', icon: MessageCircle },
    ]} />
  );
}

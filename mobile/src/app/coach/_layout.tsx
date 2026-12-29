import { CalendarDays, ClipboardList, House, Users, Wallet } from 'lucide-react-native';

import { PillTabs } from '@/ui/TabBar';

export default function CoachLayout() {
  return (
    <PillTabs items={[
      { name: 'index', label: 'Главная', icon: House },
      { name: 'athletes', label: 'Ученики', icon: Users },
      { name: 'calendar', label: 'Календарь', icon: CalendarDays },
      { name: 'programs', label: 'Программы', icon: ClipboardList },
      { name: 'payments', label: 'Оплаты', icon: Wallet },
    ]} />
  );
}

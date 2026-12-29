import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChartLine, House, MessageCircle, Utensils } from 'lucide-react-native';

import { unreadQuery, useLiveMessages } from '@/data/chat';
import { useReminderSchedule } from '@/lib/notifications';
import { useMe } from '@/lib/session';
import { PillTabs } from '@/ui/TabBar';

export default function AthleteLayout() {
  const me = useMe();
  useLiveMessages('athlete', me.id);
  useReminderSchedule(me.id);
  const unread = useQuery(unreadQuery(me.id)).data?.[me.coachId ?? ''];
  return (
    <PillTabs items={[
      { name: 'index', label: 'Главная', icon: House },
      { name: 'plan', label: 'План', icon: CalendarDays },
      { name: 'food', label: 'Питание', icon: Utensils },
      { name: 'progress', label: 'Прогресс', icon: ChartLine },
      { name: 'chat', label: 'Чат', icon: MessageCircle, count: unread },
    ]} />
  );
}

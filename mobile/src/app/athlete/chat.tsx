import { MessageCircle } from 'lucide-react-native';

import { Soon } from '@/ui/Soon';

export default function Chat() {
  return <Soon title="Чат" icon={MessageCircle}>Здесь будет переписка с тренером. Пока его телефон и Telegram есть на главной.</Soon>;
}

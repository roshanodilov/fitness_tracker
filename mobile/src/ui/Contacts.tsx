import { Phone, Send } from 'lucide-react-native';
import { View } from 'react-native';

import { openUrl } from '@/lib/telegram';
import { Button, Row, Text } from './kit';

/** Кнопки связи: звонок и Telegram. */
export function Contacts({ phone, telegram }: { phone?: string; telegram?: string }) {
  const tg = (telegram ?? '').replace(/^(https?:\/\/)?(t\.me\/)?@?/i, '').replace(/[^\w]/g, '');
  const tel = (phone ?? '').replace(/[^\d+]/g, '');
  if (!tg && !tel) return <Text v="note">Контакты не указаны</Text>;
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ gap: 8 }}>
        {tel ? <Button small kind="lime" icon={Phone} title="Позвонить" style={{ flex: 1 }} onPress={() => openUrl(`tel:${tel}`)} /> : null}
        {tg ? <Button small kind="soft" icon={Send} title="Telegram" style={{ flex: 1 }} onPress={() => openUrl(`https://t.me/${tg}`)} /> : null}
      </Row>
      {/* Номер можно скопировать: звонить по кнопке умеют не все устройства. */}
      {tel ? <Text v="note" selectable>{phone}</Text> : null}
    </View>
  );
}

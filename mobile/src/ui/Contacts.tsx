import { Phone, Send } from 'lucide-react-native';
import { Linking } from 'react-native';

import { Button, Row, Text } from './kit';

/** Кнопки связи: звонок и Telegram. */
export function Contacts({ phone, telegram }: { phone?: string; telegram?: string }) {
  const tg = (telegram ?? '').replace(/^(https?:\/\/)?(t\.me\/)?@?/i, '').replace(/[^\w]/g, '');
  const tel = (phone ?? '').replace(/[^\d+]/g, '');
  if (!tg && !tel) return <Text v="note">Контакты не указаны</Text>;
  return (
    <Row style={{ gap: 8 }}>
      {tel ? <Button small kind="lime" icon={Phone} title="Позвонить" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${tel}`)} /> : null}
      {tg ? <Button small kind="soft" icon={Send} title="Telegram" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://t.me/${tg}`)} /> : null}
    </Row>
  );
}

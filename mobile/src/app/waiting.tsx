import { Hourglass, ShieldCheck, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { firstName } from '@/lib/format';
import { useMe, useSession } from '@/lib/session';
import { Badge, Button, Item, Screen, Text } from '@/ui/kit';
import { color } from '@/ui/theme';

const TEXT = {
  pending: ['Вы новичок', 'Администратор определит вашу роль: спортсмен или тренер. Экран обновится сам.'],
  rejected: ['Заявка отклонена', 'Если это ошибка, свяжитесь с администратором.'],
  disabled: ['Доступ отключён', 'Администратор приостановил доступ. Ваши данные сохранены.'],
} as const;

export default function Waiting() {
  const me = useMe();
  const { refetch, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  if (me.status === 'active') return null;

  const [title, note] = TEXT[me.status];
  const wait = me.status === 'pending';
  const check = async () => {
    setBusy(true);
    await refetch();
    setBusy(false);
  };
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 64, paddingBottom: 16 }}>
        <Badge icon={wait ? Hourglass : X} tint={wait ? color.lime : color.redSoft} ink={wait ? color.ink : color.red} size={84} />
        <Text v="title" style={{ textAlign: 'center' }}>{title}</Text>
        <Text style={{ textAlign: 'center' }} tint={color.mute}>{wait ? `${firstName(me.full_name)}, спасибо за регистрацию! ` : ''}{note}</Text>
      </View>
      {wait ? (
        <Item left={<Badge icon={ShieldCheck} tint={color.lime} />} title="Зачем проверка" note="Так в приложении только реальные тренеры и их ученики" />
      ) : null}
      <Button title="Проверить сейчас" onPress={check} busy={busy} />
      <Button kind="soft" title="Выйти" onPress={signOut} />
    </Screen>
  );
}

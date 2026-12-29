import { useQuery } from '@tanstack/react-query';
import { Pill, Trash2, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Switch } from 'react-native';

import { useAction } from '@/data/queries';
import { addReminders, deleteReminder, remindersQuery, toggleReminder } from '@/data/progress';
import { parseTime, showTime } from '@/lib/calendar';
import type { Enums } from '@/lib/database.types';
import { allowReminders } from '@/lib/notifications';
import { useMe } from '@/lib/session';
import { Badge, Button, Card, Chips, ErrorNote, Field, Header, IconButton, Item, Loaded, Row, Screen, Text } from '@/ui/kit';
import { color } from '@/ui/theme';

const STARTER = [
  { kind: 'meal', name: 'Завтрак', at_time: '08:00' },
  { kind: 'meal', name: 'Обед', at_time: '13:00' },
  { kind: 'meal', name: 'Перекус', at_time: '16:30' },
  { kind: 'meal', name: 'Ужин', at_time: '19:30' },
] as const;

export default function Reminders() {
  const me = useMe();
  const query = useQuery(remindersQuery(me.id));
  const [denied, setDenied] = useState(false);
  const add = useAction(addReminders);
  const toggle = useAction(toggleReminder);
  const remove = useAction(deleteReminder);
  const [kind, setKind] = useState<Enums<'reminder_kind'>>('supplement');
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const at = parseTime(time);

  // Разрешение спрашиваем до сохранения, чтобы расписание сразу встало на телефон.
  const ask = async () => {
    if (Platform.OS !== 'web') setDenied(!(await allowReminders()));
  };
  const save = async (list: Parameters<typeof addReminders>[0]) => {
    await ask();
    add.mutate(list, { onSuccess: () => { setName(''); setTime(''); } });
  };

  return (
    <Screen>
      <Header title="Напоминания" />
      {Platform.OS === 'web' ? <Text v="note">Здесь список можно только настроить. Уведомления приходят в приложении для телефона, в Telegram и браузере их пока нет.</Text> : null}
      {denied ? <Card tint={color.amberSoft}><Text tint={color.amber}>Уведомления выключены. Разрешите их для «Подхода» в настройках телефона.</Text></Card> : null}
      <ErrorNote error={add.error ?? toggle.error ?? remove.error} />
      <Loaded query={query}>
        {(list) => (
          <>
            {list.map((r) => (
              <Item key={r.id} left={<Badge icon={r.kind === 'meal' ? Utensils : Pill} tint={r.enabled ? color.lime : color.bg} />}
                title={r.name} note={`Каждый день в ${showTime(r.at_time)}`}
                right={
                  <Row style={{ gap: 6 }}>
                    <Switch accessibilityLabel={`Напоминание: ${r.name}`} value={r.enabled} disabled={toggle.isPending}
                      trackColor={{ true: '#8fb300', false: '#c5c8bd' }} thumbColor={color.card}
                      onValueChange={async (enabled) => { if (enabled) await ask(); toggle.mutate({ id: r.id, enabled }); }} />
                    <IconButton icon={Trash2} tint={color.card} ink={color.mute} label={`Удалить напоминание: ${r.name}`} onPress={() => remove.mutate(r.id)} />
                  </Row>
                } />
            ))}
            {list.some((r) => r.kind === 'meal') ? null : (
              <Button kind="soft" icon={Utensils} title="Добавить 4 приёма пищи" busy={add.isPending} onPress={() => save([...STARTER])} />
            )}
          </>
        )}
      </Loaded>
      <Card style={{ gap: 14 }}>
        <Text v="heading">Новое напоминание</Text>
        <Chips options={[['supplement', 'Добавка'], ['meal', 'Приём пищи']] as const} selected={[kind]} onToggle={setKind} />
        <Field label="Что напомнить" value={name} onChangeText={setName} placeholder={kind === 'meal' ? 'Второй завтрак' : 'Креатин, 5 г'} maxLength={120} />
        <Field label="Время" value={time} onChangeText={setTime} placeholder="17:30" keyboardType="numbers-and-punctuation" maxLength={5}
          error={time.length >= 4 && !at ? 'Формат: 17:30' : null} />
        <Button kind="lime" title="Добавить" disabled={!name.trim() || !at} busy={add.isPending} onPress={() => save([{ kind, name: name.trim(), at_time: at! }])} />
      </Card>
    </Screen>
  );
}

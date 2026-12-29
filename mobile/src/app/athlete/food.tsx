import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Bell, Check } from 'lucide-react-native';

import { useAction } from '@/data/queries';
import { markTaken, remindersQuery, takenQuery } from '@/data/progress';
import { showTime } from '@/lib/calendar';
import { useMe } from '@/lib/session';
import { FoodDay } from '@/ui/FoodDay';
import { Button, Card, ErrorNote, Fill, IconButton, Row, Screen, Text, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function Food() {
  const me = useMe();
  return (
    <Screen nav>
      <Title>Питание</Title>
      <FoodDay athlete={me.id} editable>{(day) => <Supplements day={day} />}</FoodDay>
    </Screen>
  );
}

function Supplements({ day }: { day: string }) {
  const me = useMe();
  const reminders = useQuery(remindersQuery(me.id));
  const taken = useQuery(takenQuery(me.id, day));
  const mark = useAction(markTaken);
  const list = reminders.data?.filter((r) => r.kind === 'supplement' && r.enabled) ?? [];
  return (
    <Card style={{ gap: 8 }}>
      <Text v="heading">Добавки</Text>
      <ErrorNote error={reminders.error ?? taken.error ?? mark.error} />
      {list.map((r) => {
        const on = taken.data?.includes(r.id) ?? false;
        return (
          <Row key={r.id}>
            <Fill><Text v="strong">{r.name}</Text><Text v="note">{showTime(r.at_time)}{on ? ' · принято' : ''}</Text></Fill>
            <IconButton icon={Check} tint={on ? color.ink : color.chip} ink={on ? color.lime : color.mute} disabled={mark.isPending || !taken.data}
              label={on ? `Снять отметку: ${r.name}` : `Отметить приём: ${r.name}`} onPress={() => mark.mutate({ id: r.id, day, taken: !on })} />
          </Row>
        );
      })}
      {list.length ? null : <Text v="note">Добавьте добавки в напоминания, и здесь можно будет отмечать приём.</Text>}
      <Button small kind="soft" icon={Bell} title="Настроить напоминания" onPress={() => router.push('/reminders')} />
    </Card>
  );
}

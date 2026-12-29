import { useState } from 'react';

import { useAction } from '@/data/queries';
import { confirmWorkouts, requestMove } from '@/data/training';
import { parseTime } from '@/lib/calendar';
import { plural } from '@/lib/format';
import { Button, Chips, ErrorNote, Field, Sheet, Text } from './kit';

const TIMES = ['07:00', '08:00', '09:00', '12:00', '17:00', '18:00', '18:30', '19:00', '20:00', '21:00'].map((t) => [t, t] as const);

/** Подтверждение одной или сразу нескольких тренировок с временем прихода. */
export function ConfirmSheet({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const [time, setTime] = useState('');
  const confirm = useAction(confirmWorkouts);
  const value = parseTime(time);
  return (
    <Sheet open onClose={onClose} title="Во сколько придёте?" note={ids.length > 1 ? `Время подойдёт для ${plural(ids.length, 'тренировки', 'тренировок', 'тренировок')}, потом его можно поменять` : 'Тренер увидит время у себя'}>
      <Chips options={TIMES} selected={[time]} onToggle={setTime} />
      <Field label="Или другое время" value={time} onChangeText={setTime} placeholder="18:45" keyboardType="numbers-and-punctuation" maxLength={5}
        error={time.length >= 4 && !value ? 'Формат: 18:45' : null} />
      <ErrorNote error={confirm.error} />
      <Button kind="lime" title="Подтвердить" disabled={!value} busy={confirm.isPending} onPress={() => confirm.mutate({ ids, time: value! }, { onSuccess: onClose })} />
    </Sheet>
  );
}

export function MoveRequestSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const move = useAction(requestMove);
  return (
    <Sheet open onClose={onClose} title="Попросить перенести">
      <Text>Тренер получит запрос и выберет новый день.</Text>
      <Field label="Причина или удобные дни" value={reason} onChangeText={setReason} multiline maxLength={300} placeholder="Командировка, удобно в пятницу" />
      <ErrorNote error={move.error} />
      <Button title="Отправить тренеру" busy={move.isPending} onPress={() => move.mutate({ id, reason }, { onSuccess: onClose })} />
    </Sheet>
  );
}

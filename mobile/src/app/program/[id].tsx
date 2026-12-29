import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { exercisesQuery, useAction } from '@/data/queries';
import { deleteProgram, programsQuery, saveProgram } from '@/data/training';
import { useMe } from '@/lib/session';
import { Button, Card, Empty, ErrorNote, Field, Header, IconButton, Loaded, Screen, Sheet, Text } from '@/ui/kit';
import { draft, type DraftItem, PlanEditor, toPlan } from '@/ui/PlanEditor';

const close = () => (router.canGoBack() ? router.back() : router.replace('/coach/programs'));

export default function ProgramScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const programs = useQuery(programsQuery(me.id));
  const library = useQuery(exercisesQuery(me.id));
  if (id === 'new') return <Editor name="" items={[]} />;

  const program = programs.data?.find((p) => p.id === id);
  if (program && library.data) {
    const items = program.items.flatMap((x) => {
      const e = library.data.find((y) => y.id === x.exercise_id);
      return e ? [draft({ ...x, name: e.name, unit: e.unit })] : [];
    });
    return <Editor key={id} id={id} name={program.name} items={items} />;
  }
  return (
    <Screen>
      <Header title="Программа" />
      <Loaded query={programs.data ? library : programs}>{() => <Empty>Программа удалена</Empty>}</Loaded>
    </Screen>
  );
}

function Editor({ id, ...initial }: { id?: string; name: string; items: DraftItem[] }) {
  const [name, setName] = useState(initial.name);
  const [items, setItems] = useState(initial.items);
  const [asking, setAsking] = useState(false);
  const save = useAction(saveProgram);
  // Закрываем до обновления списка: без программы этого экрана уже не будет.
  const remove = useAction(async (programId: string) => {
    await deleteProgram(programId);
    setAsking(false);
    close();
  });
  const plan = toPlan(items);

  return (
    <Screen footer={
      <>
        <ErrorNote error={save.error} />
        <Button title="Сохранить программу" busy={save.isPending} disabled={!plan || !name.trim()}
          onPress={() => save.mutate({ id, name: name.trim(), items: plan! }, { onSuccess: close })} />
      </>
    }>
      <Header title={id ? 'Программа' : 'Новая программа'} right={id ? <IconButton icon={Trash2} label="Удалить программу" onPress={() => setAsking(true)} /> : null} />
      <Card><Field label="Название" value={name} onChangeText={setName} placeholder="Например, грудь и трицепс" maxLength={120} /></Card>
      <PlanEditor items={items} onChange={setItems} />
      {id ? <Text v="note">Уже назначенные тренировки не изменятся. Новый состав попадёт в те, что вы назначите после сохранения.</Text> : null}
      <Sheet open={asking} onClose={() => setAsking(false)} title="Удалить программу?" note={initial.name}>
        <Text>Назначенные по ней тренировки останутся в календаре.</Text>
        <ErrorNote error={remove.error} />
        <Button kind="danger" title="Удалить" busy={remove.isPending} onPress={() => remove.mutate(id!)} />
        <Button kind="soft" title="Оставить" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

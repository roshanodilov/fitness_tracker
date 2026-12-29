import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useAction } from '@/data/queries';
import { editWorkout, type Workout, workoutQuery } from '@/data/training';
import { dayLabel } from '@/lib/calendar';
import { Button, Card, Empty, ErrorNote, Field, Header, Loaded, Screen, Text } from '@/ui/kit';
import { draft, PlanEditor, toPlan } from '@/ui/PlanEditor';

export default function WorkoutEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(workoutQuery(id));
  if (query.data) return <Editor key={id} workout={query.data} />;
  return <Screen><Header title="Тренировка" /><Loaded query={query}>{() => <Empty>Тренировка удалена</Empty>}</Loaded></Screen>;
}

function Editor({ workout: w }: { workout: Workout }) {
  const [title, setTitle] = useState(w.title);
  const [note, setNote] = useState(w.coach_note);
  // Упражнение, удалённое из библиотеки, в новый состав взять нельзя.
  const [items, setItems] = useState(() => w.exercises.flatMap((e) => e.exercise_id && e.sets.length
    ? [draft({ exercise_id: e.exercise_id, name: e.name, unit: e.unit, sets: e.sets.length, reps: e.sets[0].target_reps, weight: e.sets[0].target_weight })]
    : []));
  const lost = w.exercises.length - w.exercises.filter((e) => e.exercise_id).length;
  const save = useAction(editWorkout);
  const plan = toPlan(items);
  return (
    <Screen footer={
      <>
        <ErrorNote error={save.error} />
        <Button title="Сохранить" busy={save.isPending} disabled={!plan || !title.trim()}
          onPress={() => save.mutate({ id: w.id, title: title.trim(), note, items: plan! }, { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/')) })} />
      </>
    }>
      <Header title={`${w.athlete?.full_name ?? ''}, ${dayLabel(w.day).toLowerCase()}`} />
      <Text v="note">Изменения касаются только этой тренировки. Шаблон программы останется прежним.</Text>
      {lost ? <Text v="note">Упражнений, которых уже нет в библиотеке: {lost}. После сохранения они уйдут из тренировки.</Text> : null}
      <Card style={{ gap: 14 }}>
        <Field label="Название" value={title} onChangeText={setTitle} maxLength={120} />
        <Field label="Комментарий спортсмену" value={note} onChangeText={setNote} multiline maxLength={1000} />
      </Card>
      <PlanEditor items={items} onChange={setItems} />
    </Screen>
  );
}

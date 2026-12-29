import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CircleCheck, Trash2, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';

import { deleteExercise, type ExerciseInput, exercisesQuery, saveExercise, useAction } from '@/data/queries';
import type { Tables } from '@/lib/database.types';
import { num, parseNum } from '@/lib/format';
import { entries, MUSCLES, UNITS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Button, Card, Chips, Empty, ErrorNote, Field, Fill, Header, IconButton, Loaded, Row, Screen, Sheet, Text } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(exercisesQuery(useMe().id));
  if (id === 'new') return <Editor />;
  const found = query.data?.find((e) => e.id === id);
  if (found) return <Editor key={id} exercise={found} />;
  return <Screen><Header title="Упражнение" /><Loaded query={query}>{() => <Empty>Упражнение удалено</Empty>}</Loaded></Screen>;
}

const lines = (text: string) => text.split('\n').map((x) => x.trim()).filter(Boolean);

function Editor({ exercise }: { exercise?: Tables<'exercises'> }) {
  const [f, setF] = useState(() => ({
    name: exercise?.name ?? '',
    muscle_group: exercise?.muscle_group ?? ('chest' as const),
    muscles: exercise?.muscles ?? '',
    unit: exercise?.unit ?? ('reps' as const),
    sets: String(exercise?.default_sets ?? 3),
    reps: String(exercise?.default_reps ?? 10),
    weight: num(exercise?.default_weight ?? 0),
    technique: exercise?.technique.join('\n') ?? '',
    mistakes: exercise?.mistakes.join('\n') ?? '',
    breathing: exercise?.breathing ?? '',
    video: exercise?.video_url ?? '',
  }));
  const [asking, setAsking] = useState(false);
  const set = <K extends keyof typeof f>(key: K) => (value: (typeof f)[K]) => setF((x) => ({ ...x, [key]: value }));
  const save = useAction(saveExercise);
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/coach/programs', params: { tab: 'exercises' } }));
  // Закрываем экран до обновления списка: когда упражнение из него исчезнет, этого редактора уже не будет.
  const remove = useAction(async (id: string) => {
    await deleteExercise(id);
    setAsking(false);
    close();
  });

  const sets = parseNum(f.sets);
  const reps = parseNum(f.reps);
  const weight = parseNum(f.weight) ?? 0;
  const whole = (n: number | null, max: number) => n !== null && Number.isInteger(n) && n >= 1 && n <= max;
  const bad = {
    sets: whole(sets, 20) ? null : 'От 1 до 20',
    reps: whole(reps, 3600) ? null : 'От 1 до 3600',
    weight: weight >= 0 && weight <= 1000 ? null : 'До 1000 кг',
    video: !f.video.trim() || /^https?:\/\/\S+$/i.test(f.video.trim()) ? null : 'Ссылка должна начинаться с https://',
  };
  const ready = Boolean(f.name.trim()) && Object.values(bad).every((x) => !x);

  const submit = () => {
    const input: ExerciseInput = {
      name: f.name.trim(), muscle_group: f.muscle_group, muscles: f.muscles.trim(), unit: f.unit,
      default_sets: sets!, default_reps: reps!, default_weight: weight,
      technique: lines(f.technique), mistakes: lines(f.mistakes), breathing: f.breathing.trim(), video_url: f.video.trim(),
    };
    save.mutate({ id: exercise?.id, input }, { onSuccess: close });
  };

  return (
    <Screen footer={<><ErrorNote error={save.error} /><Button title="Сохранить упражнение" onPress={submit} busy={save.isPending} disabled={!ready} /></>}>
      <Header
        title={exercise ? 'Упражнение' : 'Новое упражнение'}
        right={exercise ? <IconButton icon={Trash2} label="Удалить упражнение" onPress={() => setAsking(true)} /> : null}
      />
      <Card style={{ gap: 14 }}>
        <Field label="Название" value={f.name} onChangeText={set('name')} placeholder="Например, гакк-приседания" maxLength={120} />
        <Text v="note">Группа мышц</Text>
        <Chips options={entries(MUSCLES)} selected={[f.muscle_group]} onToggle={set('muscle_group')} />
        <Field label="Какие мышцы работают" value={f.muscles} onChangeText={set('muscles')} placeholder="Квадрицепс · Ягодицы" maxLength={200} />
        <Text v="note">Как считать</Text>
        <Chips options={entries(UNITS)} selected={[f.unit]} onToggle={set('unit')} />
      </Card>
      <Card style={{ gap: 10 }}>
        <Text v="heading">По умолчанию в программе</Text>
        <Row style={{ alignItems: 'flex-start' }}>
          <Fill><Field label="Подходы" value={f.sets} onChangeText={set('sets')} keyboardType="number-pad" error={bad.sets} style={{ textAlign: 'center' }} /></Fill>
          <Fill><Field label={UNITS[f.unit]} value={f.reps} onChangeText={set('reps')} keyboardType="number-pad" error={bad.reps} style={{ textAlign: 'center' }} /></Fill>
          <Fill><Field label="Вес, кг" value={f.weight} onChangeText={set('weight')} keyboardType="decimal-pad" error={bad.weight} style={{ textAlign: 'center' }} /></Fill>
        </Row>
      </Card>
      <Card tint={color.limeSoft} style={{ gap: 10 }}>
        <Row style={{ gap: 8 }}><CircleCheck size={20} color={color.limeInk} /><Text v="heading">Техника</Text></Row>
        <Field label="Каждый пункт с новой строки" value={f.technique} onChangeText={set('technique')} multiline
          placeholder="Спина прямая, колени по линии носков" style={{ backgroundColor: color.card }} />
      </Card>
      <Card tint={color.redSoft} style={{ gap: 10 }}>
        <Row style={{ gap: 8 }}><TriangleAlert size={20} color={color.red} /><Text v="heading">Частые ошибки</Text></Row>
        <Field label="Каждая ошибка с новой строки" value={f.mistakes} onChangeText={set('mistakes')} multiline
          placeholder="Округление поясницы" style={{ backgroundColor: color.card }} />
      </Card>
      <Card style={{ gap: 14 }}>
        <Field label="Дыхание" value={f.breathing} onChangeText={set('breathing')} placeholder="Вдох вниз, выдох вверх" maxLength={300} />
        <Field label="Ссылка на видео с техникой" value={f.video} onChangeText={set('video')} placeholder="https://..."
          autoCapitalize="none" autoCorrect={false} keyboardType="url" error={bad.video} />
      </Card>
      <Sheet open={asking} onClose={() => setAsking(false)} title="Удалить упражнение?" note={exercise?.name}>
        <ErrorNote error={remove.error} />
        <Button kind="danger" title="Удалить" busy={remove.isPending} onPress={() => remove.mutate(exercise!.id)} />
        <Button kind="soft" title="Оставить" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

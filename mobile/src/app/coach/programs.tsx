import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, ClipboardList, Dumbbell, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { exercisesQuery } from '@/data/queries';
import { programsQuery } from '@/data/training';
import type { Enums, Tables } from '@/lib/database.types';
import { num, plural } from '@/lib/format';
import { entries, MUSCLES } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Badge, Button, Chips, Empty, Item, Loaded, Row, Screen, SearchField, Segments, Tag, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function Programs() {
  const me = useMe();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const current = tab === 'exercises' ? 'exercises' : 'programs';
  const programs = useQuery(programsQuery(me.id));
  const exercises = useQuery(exercisesQuery(me.id));

  return (
    <Screen nav onRefresh={() => { programs.refetch(); exercises.refetch(); }} refreshing={programs.isRefetching}>
      <Title note={current === 'programs' ? 'Шаблоны тренировок для назначения в календарь' : 'Из этих упражнений собираются программы'}>Программы</Title>
      <Segments options={[['programs', 'Программы'], ['exercises', 'Упражнения']] as const} value={current} onChange={(next) => router.setParams({ tab: next })} />
      {current === 'exercises' ? <Library query={exercises} /> : (
        <>
          <Button kind="lime" icon={Plus} title="Новая программа" onPress={() => router.push({ pathname: '/program/[id]', params: { id: 'new' } })} />
          <Loaded query={programs}>
            {(all) => all.length ? all.map((p) => (
              <Item key={p.id} left={<Badge icon={ClipboardList} tint={color.lime} />} title={p.name}
                note={`${plural(p.items.length, 'упражнение', 'упражнения', 'упражнений')} · ${plural(p.items.reduce((n, x) => n + x.sets, 0), 'подход', 'подхода', 'подходов')}`}
                right={<ChevronRight size={20} color={color.mute} />}
                onPress={() => router.push({ pathname: '/program/[id]', params: { id: p.id } })} />
            )) : <Empty>Программ пока нет. Соберите первую из библиотеки упражнений</Empty>}
          </Loaded>
        </>
      )}
    </Screen>
  );
}

function Library({ query }: { query: UseQueryResult<Tables<'exercises'>[]> }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Enums<'muscle_group'> | ''>('');

  return (
    <>
      <Button kind="lime" icon={Plus} title="Новое упражнение" onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: 'new' } })} />
      <SearchField value={q} onChangeText={setQ} placeholder="Поиск упражнения" />
      <Chips scroll tint={color.card} options={[['', 'Все'] as const, ...entries(MUSCLES)]} selected={[group]} onToggle={setGroup} />
      <Loaded query={query}>
        {(all) => {
          const text = q.trim().toLowerCase();
          const list = all.filter((e) => (!group || e.muscle_group === group) && `${e.name} ${e.muscles}`.toLowerCase().includes(text));
          if (!list.length) return <Empty>Ничего не найдено</Empty>;
          return list.map((e) => (
            <Item
              key={e.id}
              left={<Badge icon={Dumbbell} tint={color.lime} />}
              title={e.name}
              note={`${e.muscles || MUSCLES[e.muscle_group]} · ${e.default_sets}×${e.default_reps}${e.unit === 'seconds' ? ' сек' : ''}${e.default_weight ? ` · ${num(e.default_weight)} кг` : ''}`}
              right={<Row style={{ gap: 6 }}>{e.is_custom ? <Tag>Своё</Tag> : null}<ChevronRight size={20} color={color.mute} /></Row>}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })}
            />
          ));
        }}
      </Loaded>
    </>
  );
}

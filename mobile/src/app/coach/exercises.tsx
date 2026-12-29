import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, Dumbbell, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { exercisesQuery } from '@/data/queries';
import type { Enums } from '@/lib/database.types';
import { num } from '@/lib/format';
import { entries, MUSCLES } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Badge, Button, Chips, Empty, Item, Loaded, Row, Screen, SearchField, Tag, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

export default function Exercises() {
  const me = useMe();
  const query = useQuery(exercisesQuery(me.id));
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Enums<'muscle_group'> | ''>('');

  return (
    <Screen nav onRefresh={query.refetch} refreshing={query.isRefetching}>
      <Title note="Из этих упражнений будут собираться программы">Упражнения</Title>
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
    </Screen>
  );
}

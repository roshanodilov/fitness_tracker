import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';

import { athletesQuery } from '@/data/queries';
import { age, plural, when } from '@/lib/format';
import { GOALS } from '@/lib/labels';
import { useMe } from '@/lib/session';
import { Avatar, Button, Card, Empty, Fill, Header, Loaded, Row, Screen, Tag, Text } from '@/ui/kit';
import { Contacts } from '@/ui/Contacts';

export default function Student() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(athletesQuery(useMe().id));
  return (
    <Screen>
      <Header title="Карточка ученика" />
      <Loaded query={query}>
        {(all) => {
          const a = all.find((x) => x.athlete_id === id);
          if (!a) return <Empty>Этот спортсмен у вас не занимается</Empty>;
          const bio = a.bio;
          const facts = [
            ['Цель', bio?.goal ? GOALS[bio.goal] : null],
            ['Возраст', bio?.birth_date ? plural(age(bio.birth_date), 'год', 'года', 'лет') : null],
            ['Рост', bio?.height_cm ? `${bio.height_cm} см` : null],
            ['Опыт', bio?.experience || null],
            ['Травмы и ограничения', bio?.injuries || null],
          ] as const;
          return (
            <>
              <Card style={{ gap: 14 }}>
                <Row>
                  <Avatar name={a.name} size={60} />
                  <Fill>
                    <Text v="heading">{a.name}</Text>
                    <Text v="note">Начало занятий: {when(a.started_at)}</Text>
                  </Fill>
                  {a.is_trial ? <Tag tone="wait">Пробная</Tag> : null}
                </Row>
                <Contacts phone={a.contacts?.phone} telegram={a.contacts?.telegram} />
              </Card>
              <Button icon={CalendarDays} title="Открыть календарь"
                onPress={() => router.navigate({ pathname: '/coach/calendar', params: { athlete: a.athlete_id } })} />
              <Card style={{ gap: 12 }}>
                <Text v="heading">Анкета</Text>
                {facts.map(([label, value]) => (
                  <Fill key={label}>
                    <Text v="note">{label}</Text>
                    <Text>{value ?? 'Не указано'}</Text>
                  </Fill>
                ))}
              </Card>
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

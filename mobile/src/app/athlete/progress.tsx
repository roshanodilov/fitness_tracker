import { useState } from 'react';

import { useMe } from '@/lib/session';
import { Screen, Segments, Title } from '@/ui/kit';
import { AchievementsPanel, BodyPanel, StrengthPanel } from '@/ui/ProgressPanels';

export default function Progress() {
  const me = useMe();
  const [tab, setTab] = useState<'body' | 'lifts' | 'awards'>('body');
  return (
    <Screen nav>
      <Title>Прогресс</Title>
      <Segments options={[['body', 'Тело'], ['lifts', 'Силовые'], ['awards', 'Награды']] as const} value={tab} onChange={setTab} />
      {tab === 'body' ? <BodyPanel athlete={me.id} editable /> : tab === 'lifts' ? <StrengthPanel athlete={me.id} /> : <AchievementsPanel athlete={me.id} />}
    </Screen>
  );
}

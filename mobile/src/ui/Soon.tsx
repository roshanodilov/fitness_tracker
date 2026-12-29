import type { LucideIcon } from 'lucide-react-native';

import { Badge, Card, Screen, Text, Title } from './kit';
import { color } from './theme';

/** Раздел из прототипа, которого в приложении ещё нет. */
export function Soon({ title, icon, children }: { title: string; icon: LucideIcon; children: string }) {
  return (
    <Screen nav>
      <Title>{title}</Title>
      <Card style={{ gap: 12, paddingVertical: 24 }}>
        <Badge icon={icon} tint={color.lime} size={52} />
        <Text v="heading">Раздел в разработке</Text>
        <Text tint={color.mute}>{children}</Text>
      </Card>
    </Screen>
  );
}

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { useMe } from '@/lib/session';
import { Avatar, Row } from './kit';

/** Верх главных экранов: профиль слева, действия справа. */
export function TopBar({ children }: { children?: ReactNode }) {
  const me = useMe();
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Профиль" onPress={() => router.push('/profile')}>
        <Avatar name={me.full_name} dark={me.role !== 'athlete'} />
      </Pressable>
      <Row style={{ gap: 8 }}>{children}</Row>
    </Row>
  );
}

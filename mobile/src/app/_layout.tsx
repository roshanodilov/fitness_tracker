import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular';
import { Onest_500Medium } from '@expo-google-fonts/onest/500Medium';
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold';
import { Onest_700Bold } from '@expo-google-fonts/onest/700Bold';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Settings2 } from 'lucide-react-native';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';

import { homeFor, SessionProvider, useSession } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { useTelegram } from '@/lib/telegram';
import { Badge, Button, Card, ErrorNote, Screen, Text, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

export default function RootLayout() {
  const [ready, fontError] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold });

  // Вернулись в приложение: обновляем устаревшие данные.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  if (!ready && !fontError) return <Splash />;
  return (
    <QueryClientProvider client={client}>
      <StatusBar style="dark" />
      {isConfigured ? <SessionProvider><Routes /></SessionProvider> : <NotConfigured />}
    </QueryClientProvider>
  );
}

function Routes() {
  useTelegram();
  const { session, me, error, refetch, signOut } = useSession();

  if (session === undefined) return <Splash />;
  if (session && !me) {
    if (!error) return <Splash />;
    return (
      <Screen>
        <Title>Не удалось загрузить профиль</Title>
        <ErrorNote error={error} />
        <Button title="Повторить" onPress={refetch} />
        <Button kind="soft" title="Выйти" onPress={signOut} />
      </Screen>
    );
  }

  // Куда уходить с экрана, который закрылся: после входа, выхода или решения администратора.
  const home = me ? homeFor(me) : '/sign-in';
  const role = me?.status === 'active' ? me.role : null;
  const athlete = role === 'athlete';
  const coach = role === 'coach';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Protected redirectTo={home} guard={!session}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={Boolean(me) && !role}>
        <Stack.Screen name="waiting" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={athlete && !me?.coachId}>
        <Stack.Screen name="find" />
        <Stack.Screen name="trainer/[id]" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={athlete && Boolean(me?.coachId)}>
        <Stack.Screen name="athlete" />
        <Stack.Screen name="payments" />
        <Stack.Screen name="reminders" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={coach}>
        <Stack.Screen name="coach" />
        <Stack.Screen name="student/[id]" />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="program/[id]" />
        <Stack.Screen name="workout-edit/[id]" />
        <Stack.Screen name="chat/index" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="payment/[id]" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={role === 'admin'}>
        <Stack.Screen name="admin" />
        <Stack.Screen name="person/[id]" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={athlete || coach}>
        <Stack.Screen name="workout/[id]" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={Boolean(role)}>
        <Stack.Screen name="profile" />
      </Stack.Protected>
    </Stack>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg }}>
      <ActivityIndicator color={color.ink} />
    </View>
  );
}

function NotConfigured() {
  return (
    <Screen>
      <Badge icon={Settings2} tint={color.lime} size={56} />
      <Title>Нужны ключи Supabase</Title>
      <Card>
        <Text>Скопируйте mobile/.env.example в mobile/.env, впишите адрес и публичный ключ проекта и перезапустите npx expo start.</Text>
      </Card>
    </Screen>
  );
}

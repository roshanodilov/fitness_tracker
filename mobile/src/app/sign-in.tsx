import { router } from 'expo-router';
import { Dumbbell, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useAction } from '@/data/queries';
import { supabase } from '@/lib/supabase';
import { BOT_URL, inTelegram, openUrl } from '@/lib/telegram';
import { Badge, Button, Card, ErrorNote, Field, Screen, Text, Title } from '@/ui/kit';
import { TelegramSignIn } from '@/ui/TelegramSignIn';
import { color } from '@/ui/theme';

export default function SignIn() {
  const [byEmail, setByEmail] = useState(!inTelegram);
  return byEmail ? <EmailSignIn /> : <TelegramSignIn onEmail={() => setByEmail(true)} />;
}

function EmailSignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // После входа защищённые маршруты сами откроют нужный раздел.
  const signIn = useAction(async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  });
  const ready = email.includes('@') && password.length > 0;

  return (
    <Screen>
      <View style={{ marginTop: 32, marginBottom: 8, gap: 20 }}>
        <Badge icon={Dumbbell} tint={color.lime} size={56} />
        <Title note="Тренер и спортсмен в одном приложении">Подход</Title>
      </View>
      <Card style={{ gap: 12 }}>
        <Field label="Почта" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" textContentType="username" />
        <Field label="Пароль" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
          autoComplete="current-password" textContentType="password" onSubmitEditing={() => ready && signIn.mutate()} />
      </Card>
      <ErrorNote error={signIn.error} />
      <Button title="Войти" onPress={() => signIn.mutate()} busy={signIn.isPending} disabled={!ready} />
      {inTelegram ? null : <Button kind="lime" icon={Send} title="Открыть в Telegram" onPress={() => openUrl(BOT_URL)} />}
      <Text v="note" style={{ textAlign: 'center', marginTop: 8 }}>Ещё нет аккаунта?</Text>
      <Button kind="soft" title="Зарегистрироваться" onPress={() => router.push('/sign-up')} />
    </Screen>
  );
}

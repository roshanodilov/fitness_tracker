import { Contact, Dumbbell } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useAction } from '@/data/queries';
import { supabase } from '@/lib/supabase';
import { askContact, autoLogin, initData } from '@/lib/telegram';
import { Badge, Button, ErrorNote, Screen, Text, Title } from './kit';
import { color } from './theme';

type Reply = { token_hash?: string; need?: 'contact' };

/** Меняет подпись Telegram на вход. 'contact': бот ещё не знает телефон. */
async function enter(): Promise<'in' | 'contact'> {
  const { data, error } = await supabase.functions.invoke<Reply>('telegram', { body: { initData } });
  if (error) {
    const reply = await (error.context as Response | undefined)?.json?.().catch(() => null);
    throw new Error(reply?.error ?? 'Сервер входа не отвечает. Попробуйте ещё раз');
  }
  if (!data?.token_hash) return 'contact';
  const { error: failed } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: 'email' });
  if (failed) throw failed;
  return 'in';
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Вход внутри Telegram: без почты и пароля. */
export function TelegramSignIn({ onEmail }: { onEmail: () => void }) {
  const [need, setNeed] = useState(false);
  const login = useAction(async () => setNeed((await enter()) === 'contact'));
  const share = useAction(async () => {
    if (!(await askContact())) throw new Error('Без номера телефона войти не получится');
    // Контакт приходит боту отдельным сообщением, обычно за секунду.
    for (let i = 0; i < 12; i++) {
      if ((await enter()) === 'in') return;
      await pause(1000);
    }
    throw new Error('Контакт ещё не дошёл. Подождите немного и попробуйте снова');
  });
  const { mutate } = login;

  useEffect(() => {
    if (autoLogin.done) return;
    autoLogin.done = true;
    mutate();
  }, [mutate]);

  return (
    <Screen>
      <View style={{ marginTop: 32, marginBottom: 8, gap: 20 }}>
        <Badge icon={need ? Contact : Dumbbell} tint={color.lime} size={56} />
        {need
          ? <Title note="Номер увидят только ваш тренер и администратор">Поделитесь контактом</Title>
          : <Title note="Тренер и спортсмен в одном приложении">Подход</Title>}
      </View>
      <ErrorNote error={share.error ?? login.error} />
      {need ? (
        <Button kind="lime" title="Поделиться контактом" busy={share.isPending} onPress={() => share.mutate()} />
      ) : login.isPending ? (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
          <ActivityIndicator color={color.ink} />
          <Text v="note">Входим через Telegram</Text>
        </View>
      ) : <Button kind="lime" title="Войти через Telegram" onPress={() => login.mutate()} />}
      {login.isPending || share.isPending ? null : <Button kind="soft" title="Войти по почте" onPress={onEmail} />}
    </Screen>
  );
}

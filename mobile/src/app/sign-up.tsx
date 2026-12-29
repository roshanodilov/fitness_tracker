import { router } from 'expo-router';
import { MailCheck } from 'lucide-react-native';
import { useState } from 'react';

import { useAction } from '@/data/queries';
import { supabase } from '@/lib/supabase';
import { Badge, Button, Card, Chips, ErrorNote, Field, Header, Screen, Text, Title } from '@/ui/kit';
import { color } from '@/ui/theme';

const MIN_PASSWORD = 8;

export default function SignUp() {
  const [role, setRole] = useState<'athlete' | 'coach'>('athlete');
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', note: '' });
  const [checkMail, setCheckMail] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const signUp = useAction(async () => {
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { full_name: form.name.trim(), phone: form.phone.trim(), wants_role: role, signup_note: form.note.trim() },
      },
    });
    if (error) throw error;
    // Если в проекте включено подтверждение почты, входа ещё нет.
    if (!data.session) setCheckMail(true);
  });

  if (checkMail) {
    return (
      <Screen>
        <Header />
        <Badge icon={MailCheck} tint={color.lime} size={64} />
        <Title>Проверьте почту</Title>
        <Text>Мы отправили письмо на {form.email.trim()}. Перейдите по ссылке из него и войдите в приложение.</Text>
        <Button title="Ко входу" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  const shortPassword = form.password.length > 0 && form.password.length < MIN_PASSWORD;
  const ready = form.name.trim() && form.phone.trim() && form.email.includes('@') && form.password.length >= MIN_PASSWORD;
  return (
    <Screen>
      <Header />
      <Title note="Доступ откроется, когда администратор проверит заявку">Регистрация</Title>
      <Card style={{ gap: 14 }}>
        <Text v="note">Кто вы</Text>
        <Chips options={[['athlete', 'Спортсмен'], ['coach', 'Тренер']] as const} selected={[role]} onToggle={setRole} />
        <Field label="Имя и фамилия" value={form.name} onChangeText={set('name')} autoComplete="name" maxLength={80} />
        <Field label="Телефон" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel"
          placeholder="+998 90 123 45 67" maxLength={30} />
        <Field label="Почта" value={form.email} onChangeText={set('email')} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" autoComplete="email" />
        <Field label="Пароль" value={form.password} onChangeText={set('password')} secureTextEntry autoCapitalize="none"
          autoComplete="new-password" textContentType="newPassword"
          error={shortPassword ? `Не меньше ${MIN_PASSWORD} символов` : null} />
        <Field label="О себе для администратора, по желанию" value={form.note} onChangeText={set('note')} multiline maxLength={500}
          placeholder={role === 'coach' ? 'Специализация, опыт, где работаете' : 'Например, кто вас пригласил'} />
      </Card>
      <ErrorNote error={signUp.error} />
      <Button kind="lime" title="Отправить заявку" onPress={() => signUp.mutate()} busy={signUp.isPending} disabled={!ready} />
    </Screen>
  );
}

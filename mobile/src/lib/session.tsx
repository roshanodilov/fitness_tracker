import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type PropsWithChildren, use, useEffect, useState } from 'react';

import { supabase } from './supabase';
import { autoLogin } from './telegram';

const modeKey = (id: string) => `podhod-mode-${id}`;

async function fetchMe(id: string) {
  const [profile, contacts, link, mode] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).single().throwOnError(),
    supabase.from('profile_private').select('*').eq('id', id).single().throwOnError(),
    supabase.from('coach_athletes').select('coach_id').eq('athlete_id', id).is('ended_at', null).maybeSingle().throwOnError(),
    AsyncStorage.getItem(modeKey(id)),
  ]);
  const { role, trains } = profile.data;
  return {
    ...profile.data,
    // Администратор может открыть раздел спортсмена. Права в базе при этом те же, меняются только экраны.
    role: trains && mode === 'athlete' ? mode : role,
    isAdmin: role === 'admin',
    contacts: contacts.data,
    coachId: link.data?.coach_id ?? null,
  };
}

/** Перейти из управления в раздел спортсмена или обратно. Выбор помнит это устройство. */
export async function switchMode(me: Me, mode: 'athlete' | 'admin') {
  if (mode === 'athlete' && !me.trains) await supabase.rpc('start_training').throwOnError();
  await AsyncStorage.setItem(modeKey(me.id), mode);
}

export type Me = Awaited<ReturnType<typeof fetchMe>>;

type SessionState = {
  /** undefined, пока читаем сохранённый вход. */
  session: Session | null | undefined;
  me: Me | undefined;
  error: unknown;
  refetch: () => Promise<unknown>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>();
  const client = useQueryClient();
  const userId = session?.user.id;

  useEffect(() => {
    // INITIAL_SESSION приходит сразу после подписки, отдельный getSession не нужен.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Чужие данные не должны достаться следующему вошедшему.
      if (event === 'SIGNED_OUT') client.clear();
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  const me = useQuery({
    queryKey: ['me', userId],
    queryFn: () => fetchMe(userId!),
    enabled: Boolean(userId),
    // Ждёт проверки или ответа тренера: проверяем сами, чтобы не просить обновлять экран.
    refetchInterval: ({ state }) =>
      state.data && (state.data.status !== 'active' || (state.data.role === 'athlete' && !state.data.coachId)) ? 20_000 : false,
  });

  const value: SessionState = {
    session,
    me: userId ? me.data : undefined,
    error: me.data ? null : me.error,
    refetch: me.refetch,
    // Выходим только на этом устройстве; сработает и без связи.
    signOut: async () => {
      autoLogin.done = true;
      await supabase.auth.signOut({ scope: 'local' });
    },
  };
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession нужен внутри SessionProvider');
  return value;
}

/** Профиль вошедшего. Только для экранов за проверкой входа. */
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('Профиль ещё не загружен');
  return me;
}

/** Куда вести пользователя сразу после входа. */
export function homeFor(me: Me) {
  if (me.status !== 'active') return '/waiting' as const;
  if (me.role === 'admin') return '/admin' as const;
  if (me.role === 'coach') return '/coach' as const;
  return me.coachId ? ('/athlete' as const) : ('/find' as const);
}

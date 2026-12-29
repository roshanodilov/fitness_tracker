import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';

export type Pair = { coachId: string; athleteId: string };

export const messagesQuery = (p: Pair, limit: number) =>
  queryOptions({
    queryKey: ['messages', p.coachId, p.athleteId, limit],
    // Новые первыми: список на экране перевёрнут.
    queryFn: async () =>
      (await supabase.from('messages').select('id, sender_id, body, created_at').eq('coach_id', p.coachId).eq('athlete_id', p.athleteId)
        .order('created_at', { ascending: false }).limit(limit).throwOnError()).data,
    // Запасной путь, если живое соединение оборвалось.
    refetchInterval: 30_000,
  });

/** Непрочитанные входящие: id собеседника → число. */
export const unreadQuery = (me: string) =>
  queryOptions({
    queryKey: ['messages', 'unread', me],
    queryFn: async () => {
      const { data } = await supabase.from('messages').select('sender_id').is('read_at', null).neq('sender_id', me).throwOnError();
      const count: Record<string, number> = {};
      for (const m of data) count[m.sender_id] = (count[m.sender_id] ?? 0) + 1;
      return count;
    },
    refetchInterval: 60_000,
  });

/** Последнее сообщение с каждым учеником. */
export const lastMessagesQuery = (coachId: string) =>
  queryOptions({
    queryKey: ['messages', 'last', coachId],
    queryFn: async () => {
      const { data } = await supabase.from('messages').select('athlete_id, sender_id, body, created_at').eq('coach_id', coachId)
        .order('created_at', { ascending: false }).limit(1000).throwOnError();
      const last: Record<string, (typeof data)[number] | undefined> = {};
      for (const m of data) last[m.athlete_id] ??= m;
      return last;
    },
  });

export const sendMessage = async (v: Pair & { body: string }) =>
  supabase.from('messages').insert({ coach_id: v.coachId, athlete_id: v.athleteId, body: v.body }).throwOnError();

export const markRead = async (p: Pair, me: string) =>
  supabase.from('messages').update({ read_at: new Date().toISOString() })
    .eq('coach_id', p.coachId).eq('athlete_id', p.athleteId).neq('sender_id', me).is('read_at', null).throwOnError();

/** Живые сообщения. Подписку держит раскладка роли, поэтому она одна на приложение. */
export function useLiveMessages(role: 'coach' | 'athlete', me: string) {
  const client = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`messages-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `${role}_id=eq.${me}` },
        () => client.invalidateQueries({ queryKey: ['messages'] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [client, role, me]);
}

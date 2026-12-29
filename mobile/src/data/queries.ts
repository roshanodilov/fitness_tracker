import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import type { Enums, TablesInsert, TablesUpdate } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** Любое изменение помечает загруженное устаревшим: экранов мало, а рассинхрон хуже лишнего запроса. */
export function useAction<Input = void>(run: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => client.invalidateQueries() });
}

// ---------- администратор ----------

const PERSON = '*, profile_private!profile_private_id_fkey(phone, telegram, wants_role, signup_note), profile_photos(photo)' as const;

export const registrationsQuery = queryOptions({
  queryKey: ['registrations'],
  queryFn: async () => {
    const pending = supabase.from('profiles').select(PERSON).eq('status', 'pending').order('created_at').throwOnError();
    const rejected = supabase.from('profiles').select(PERSON).eq('status', 'rejected').order('created_at', { ascending: false }).limit(20).throwOnError();
    const [a, b] = await Promise.all([pending, rejected]);
    return { pending: a.data, rejected: b.data };
  },
});

export const usersQuery = (role: Enums<'app_role'>) =>
  queryOptions({
    queryKey: ['users', role],
    queryFn: async () =>
      (await supabase.from('profiles').select(PERSON).eq('role', role).in('status', ['active', 'disabled']).order('full_name').throwOnError()).data,
  });

/** Всё о человеке для карточки администратора. */
export const personQuery = (id: string) =>
  queryOptions({
    queryKey: ['users', 'card', id],
    queryFn: async () => {
      const [person, links] = await Promise.all([
        supabase.from('profiles')
          .select('*, profile_private!profile_private_id_fkey(phone, telegram, reviewed_at), profile_photos(photo), athlete_profiles!athlete_profiles_id_fkey(*), coach_profiles!coach_profiles_id_fkey(*)')
          .eq('id', id).maybeSingle().throwOnError(),
        supabase.from('coach_athletes')
          .select('coach_id, athlete_id, is_trial, started_at, ended_at, athlete:profiles!coach_athletes_athlete_id_fkey(full_name), coach:coach_profiles!coach_athletes_coach_id_fkey(profile:profiles!coach_profiles_id_fkey(full_name))')
          .or(`athlete_id.eq.${id},coach_id.eq.${id}`).order('started_at', { ascending: false }).throwOnError(),
      ]);
      const name = (l: (typeof links.data)[number]) => (l.coach_id === id ? l.athlete?.full_name : l.coach?.profile?.full_name) ?? 'Без имени';
      return person.data && { ...person.data, links: links.data.map((l) => ({ ...l, name: name(l) })) };
    },
  });
export type PersonCard = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof personQuery>['queryFn']>>>>;

/** Просит бота обновить фото из Telegram. Не вышло: останутся прежние фото или буквы имени. */
export const refreshPhotos = () => supabase.functions.invoke('telegram', { body: { flush: true } });

export const reviewUser = async (v: { id: string; role: 'athlete' | 'coach' | null }) =>
  // Генератор типов не знает, что аргумент допускает NULL (отказ).
  supabase.rpc('review_user', { user_id: v.id, new_role: v.role as Enums<'app_role'> }).throwOnError();

export const setRole = async (v: { id: string; role: Enums<'app_role'> }) =>
  supabase.rpc('set_user_role', { user_id: v.id, new_role: v.role }).throwOnError();

export const setAccess = async (v: { id: string; enabled: boolean }) =>
  supabase.rpc('set_user_access', { user_id: v.id, enabled: v.enabled }).throwOnError();

// ---------- тренеры и заявки ----------

export const coachesQuery = queryOptions({
  queryKey: ['coaches'],
  queryFn: async () => {
    const { data } = await supabase.from('coach_profiles').select('*, profile:profiles!coach_profiles_id_fkey!inner(full_name)')
      // Администратору база отдаёт и бывших тренеров, а здесь нужны только действующие.
      .eq('profile.role', 'coach').eq('profile.status', 'active').throwOnError();
    return data.map(({ profile, ...c }) => ({ ...c, name: profile.full_name }));
  },
});
export type Coach = Awaited<ReturnType<NonNullable<typeof coachesQuery.queryFn>>>[number];

export const reviewsQuery = (coachId: string) =>
  queryOptions({
    queryKey: ['reviews', coachId],
    queryFn: async () =>
      (await supabase.from('coach_reviews').select('athlete_id, rating, body, created_at').eq('coach_id', coachId)
        .order('created_at', { ascending: false }).limit(20).throwOnError()).data,
  });

export const myRequestsQuery = (athleteId: string) =>
  queryOptions({
    queryKey: ['requests', 'mine', athleteId],
    queryFn: async () =>
      (await supabase.from('coach_requests').select('*').eq('athlete_id', athleteId).order('created_at', { ascending: false }).throwOnError()).data,
  });

export const incomingRequestsQuery = (coachId: string) =>
  queryOptions({
    queryKey: ['requests', 'incoming', coachId],
    queryFn: async () =>
      (await supabase.from('coach_requests').select('*, athlete:profiles!coach_requests_athlete_id_fkey(full_name)')
        .eq('coach_id', coachId).eq('status', 'sent').order('created_at').throwOnError()).data,
    refetchInterval: 60_000,
  });

export const sendRequest = async (v: Pick<TablesInsert<'coach_requests'>, 'coach_id' | 'kind' | 'goal' | 'message'>) =>
  supabase.from('coach_requests').insert(v).throwOnError();
export const cancelRequest = async (id: string) => supabase.rpc('cancel_request', { request_id: id }).throwOnError();
export const decideRequest = async (v: { id: string; accept: boolean }) =>
  supabase.rpc('decide_request', { request_id: v.id, accept: v.accept }).throwOnError();

// ---------- ученики ----------

type Roster = Awaited<ReturnType<typeof fetchRoster>>;

async function fetchRoster(coachId: string) {
  const { data } = await supabase
    .from('coach_athletes')
    .select('id, athlete_id, is_trial, started_at, ended_at, ended_by, end_reason, athlete:profiles!coach_athletes_athlete_id_fkey(full_name, athlete_profiles!athlete_profiles_id_fkey(*), profile_private!profile_private_id_fkey(phone, telegram))')
    .eq('coach_id', coachId).order('started_at', { ascending: false }).throwOnError();
  // Ученик мог уйти и вернуться: оставляем последнюю связь.
  const seen = new Set<string>();
  return data
    .filter((l) => !seen.has(l.athlete_id) && seen.add(l.athlete_id))
    .flatMap(({ athlete, ...link }) =>
      athlete ? [{ ...link, name: athlete.full_name, bio: athlete.athlete_profiles, contacts: athlete.profile_private }] : [])
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}
const onlyActive = (list: Roster) => list.filter((a) => !a.ended_at);

/** Все ученики тренера, включая бывших. */
export const rosterQuery = (coachId: string) =>
  queryOptions({ queryKey: ['athletes', coachId], queryFn: () => fetchRoster(coachId) });

/** Те, кто занимается сейчас. */
export const athletesQuery = (coachId: string) =>
  queryOptions({ queryKey: ['athletes', coachId], queryFn: () => fetchRoster(coachId), select: onlyActive });

export const contactsQuery = (id: string) =>
  queryOptions({
    queryKey: ['contacts', id],
    queryFn: async () => (await supabase.from('profile_private').select('phone, telegram').eq('id', id).maybeSingle().throwOnError()).data,
  });

// ---------- свой профиль ----------

export const athleteProfileQuery = (id: string) =>
  queryOptions({
    queryKey: ['athlete-profile', id],
    queryFn: async () => (await supabase.from('athlete_profiles').select('*').eq('id', id).single().throwOnError()).data,
  });

export const saveProfile = async (v: {
  id: string;
  name: string;
  phone: string;
  telegram: string;
  athlete?: TablesUpdate<'athlete_profiles'>;
  coach?: TablesUpdate<'coach_profiles'>;
}) => {
  await supabase.from('profiles').update({ full_name: v.name }).eq('id', v.id).throwOnError();
  await supabase.from('profile_private').update({ phone: v.phone, telegram: v.telegram }).eq('id', v.id).throwOnError();
  if (v.athlete) await supabase.from('athlete_profiles').update(v.athlete).eq('id', v.id).throwOnError();
  if (v.coach) await supabase.from('coach_profiles').update(v.coach).eq('id', v.id).throwOnError();
};

// ---------- упражнения ----------

export const exercisesQuery = (coachId: string) =>
  queryOptions({
    queryKey: ['exercises', coachId],
    queryFn: async () => (await supabase.from('exercises').select('*').eq('coach_id', coachId).order('name').throwOnError()).data,
  });

export type ExerciseInput = Pick<
  TablesInsert<'exercises'>,
  'name' | 'muscle_group' | 'muscles' | 'unit' | 'default_sets' | 'default_reps' | 'default_weight' | 'technique' | 'mistakes' | 'breathing' | 'video_url'
>;

export const saveExercise = async (v: { id?: string; input: ExerciseInput }) =>
  v.id
    ? supabase.from('exercises').update(v.input).eq('id', v.id).throwOnError()
    : supabase.from('exercises').insert(v.input).throwOnError();

export const deleteExercise = async (id: string) => {
  const { error } = await supabase.from('exercises').delete().eq('id', id);
  if (error?.code === '23503') throw new Error('Упражнение стоит в программе. Сначала уберите его оттуда');
  if (error) throw error;
};

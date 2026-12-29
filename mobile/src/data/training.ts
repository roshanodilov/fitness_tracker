import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** Строка состава: программа и правка дня устроены одинаково. */
export type PlanItem = { exercise_id: string; sets: number; reps: number; weight: number };

// ---------- программы ----------

export const programsQuery = (coachId: string) =>
  queryOptions({
    queryKey: ['programs', coachId],
    queryFn: async () => {
      const { data } = await supabase.from('programs')
        .select('id, name, items:program_exercises(exercise_id, sets, reps, weight, position)')
        .eq('coach_id', coachId).order('name').order('position', { referencedTable: 'items' }).throwOnError();
      return data;
    },
  });

export const saveProgram = async (v: { id?: string; name: string; items: PlanItem[] }) =>
  // Генератор типов не знает, что NULL здесь значит «новая программа».
  supabase.rpc('save_program', { program_id: (v.id ?? null) as string, program_name: v.name, items: v.items }).throwOnError();

export const deleteProgram = async (id: string) => supabase.from('programs').delete().eq('id', id).throwOnError();

// ---------- тренировки ----------

type Side = { role: 'coach' | 'athlete'; id: string };

/** Тренировки за период без состава: для календаря. */
export const workoutsQuery = (side: Side, from: string, to: string) =>
  queryOptions({
    queryKey: ['workouts', side.role, side.id, from, to],
    queryFn: async () =>
      (await supabase.from('workouts')
        .select('id, athlete_id, title, day, status, arrival_time, move_note, athlete:profiles!workouts_athlete_id_fkey(full_name)')
        .eq(side.role === 'coach' ? 'coach_id' : 'athlete_id', side.id)
        .gte('day', from).lte('day', to).order('day').throwOnError()).data,
  });

/** Тренировки одного дня с подходами: видно, кто сколько уже сделал. */
export const dayQuery = (side: Side, day: string) =>
  queryOptions({
    queryKey: ['workouts', 'day', side.role, side.id, day],
    queryFn: async () => {
      const { data } = await supabase.from('workouts')
        .select('id, athlete_id, title, day, status, arrival_time, move_note, coach_note, started_at, finished_at, athlete:profiles!workouts_athlete_id_fkey(full_name), exercises:workout_exercises(sets:workout_sets(done_at, reps, weight))')
        .eq(side.role === 'coach' ? 'coach_id' : 'athlete_id', side.id).eq('day', day)
        .order('arrival_time', { nullsFirst: false }).throwOnError();
      return data.map(({ exercises, ...w }) => {
        const sets = exercises.flatMap((e) => e.sets);
        return { ...w, exercises: exercises.length, total: sets.length, done: sets.filter((s) => s.done_at).length };
      });
    },
  });
export type DayWorkout = Awaited<ReturnType<NonNullable<ReturnType<typeof dayQuery>['queryFn']>>>[number];

export const workoutQuery = (id: string) =>
  queryOptions({
    queryKey: ['workout', id],
    queryFn: async () => {
      const { data } = await supabase.from('workouts')
        .select('*, athlete:profiles!workouts_athlete_id_fkey(full_name), exercises:workout_exercises(*, sets:workout_sets(*))')
        .eq('id', id)
        .order('position', { referencedTable: 'exercises' })
        .order('position', { referencedTable: 'exercises.sets' })
        .maybeSingle().throwOnError();
      return data;
    },
  });
export type Workout = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof workoutQuery>['queryFn']>>>>;
export type WorkoutExercise = Workout['exercises'][number];
export type WorkoutSet = WorkoutExercise['sets'][number];

/** Прежний лучший вес: id упражнения → килограммы. */
export const bestsQuery = (workoutId: string) =>
  queryOptions({
    queryKey: ['workout', workoutId, 'bests'],
    queryFn: async () => {
      const { data } = await supabase.rpc('previous_bests', { workout: workoutId }).throwOnError();
      return Object.fromEntries(data.map((r) => [r.exercise_id, r.best])) as Record<string, number | undefined>;
    },
  });

export const assignWorkouts = async (v: { athlete: string; program: string; days: string[]; note: string }) =>
  (await supabase.rpc('assign_workouts', v).throwOnError()).data;
export const editWorkout = async (v: { id: string; title: string; note: string; items: PlanItem[] }) =>
  supabase.rpc('edit_workout', { workout: v.id, new_title: v.title, note: v.note, items: v.items }).throwOnError();
export const moveWorkout = async (v: { id: string; day: string }) =>
  supabase.rpc('move_workout', { workout: v.id, new_day: v.day }).throwOnError();
export const deleteWorkout = async (id: string) => supabase.rpc('delete_workout', { workout: id }).throwOnError();

export const confirmWorkouts = async (v: { ids: string[]; time: string }) => {
  for (const id of v.ids) await supabase.rpc('confirm_workout', { workout: id, arrival: v.time }).throwOnError();
};
export const requestMove = async (v: { id: string; reason: string }) =>
  supabase.rpc('request_move', { workout: v.id, reason: v.reason }).throwOnError();
export const startWorkout = async (id: string) => supabase.rpc('start_workout', { workout: id }).throwOnError();
export const finishWorkout = async (id: string) => supabase.rpc('finish_workout', { workout: id }).throwOnError();

type SetInput = { id: string; done: boolean; reps: number; weight: number };

/** Подход отмечается на экране сразу, а при ошибке сервера возвращается как был. */
export function useLogSet(workoutId: string) {
  const client = useQueryClient();
  const key = workoutQuery(workoutId).queryKey;
  const mutationKey = ['log-set', workoutId];
  return useMutation({
    mutationKey,
    // По очереди: быстрые нажатия на один подход не обгонят друг друга.
    scope: { id: `log-set-${workoutId}` },
    mutationFn: async (v: SetInput) =>
      supabase.rpc('log_set', { set_id: v.id, done: v.done, actual_reps: v.reps, actual_weight: v.weight }).throwOnError(),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, (w) => w && {
        ...w,
        exercises: w.exercises.map((e) => ({
          ...e,
          sets: e.sets.map((s) => (s.id !== v.id ? s
            : { ...s, reps: v.done ? v.reps : null, weight: v.done ? v.weight : null, done_at: v.done ? (s.done_at ?? new Date().toISOString()) : null })),
        })),
      });
    },
    // Перечитываем, когда закончилась последняя отметка, иначе ответ сотрёт следующую.
    onSettled: () => {
      if (client.isMutating({ mutationKey }) <= 1) {
        client.invalidateQueries({ queryKey: key });
        client.invalidateQueries({ queryKey: ['workouts'] });
      }
    },
  });
}

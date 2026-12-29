import { queryOptions } from '@tanstack/react-query';

import type { Enums, TablesInsert } from '@/lib/database.types';
import { addDays, today } from '@/lib/calendar';
import { supabase } from '@/lib/supabase';

// ---------- тело и активность ----------

/** Вес за последние полгода, от старых записей к новым. */
export const weightsQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['weights', athlete],
    queryFn: async () =>
      (await supabase.from('body_weights').select('day, kg').eq('athlete_id', athlete).gte('day', addDays(today(), -180)).order('day').throwOnError()).data,
  });

export const saveWeight = async (v: { day: string; kg: number }) => supabase.from('body_weights').upsert(v).throwOnError();

export const activityQuery = (athlete: string, from: string, to: string) =>
  queryOptions({
    queryKey: ['activity', athlete, from, to],
    queryFn: async () =>
      (await supabase.from('daily_activity').select('day, steps, water_ml').eq('athlete_id', athlete).gte('day', from).lte('day', to).order('day').throwOnError()).data,
  });

/** Пишет только переданные поля: вода не затирает шаги и наоборот. */
export const saveActivity = async (v: { day: string; steps?: number; water_ml?: number }) =>
  supabase.from('daily_activity').upsert(v).throwOnError();

export const targetsQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['targets', athlete],
    queryFn: async () => (await supabase.from('daily_targets').select('*').eq('athlete_id', athlete).maybeSingle().throwOnError()).data,
  });
export const saveTargets = async (v: TablesInsert<'daily_targets'>) => supabase.from('daily_targets').upsert(v).throwOnError();

// ---------- цели, рекорды, статистика ----------

export const goalsQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['goals', athlete],
    queryFn: async () => (await supabase.from('goals').select('*').eq('athlete_id', athlete).order('created_at').throwOnError()).data,
  });
export const addGoal = async (v: Omit<TablesInsert<'goals'>, 'id' | 'coach_id' | 'created_at'>) => supabase.from('goals').insert(v).throwOnError();
export const deleteGoal = async (id: string) => supabase.from('goals').delete().eq('id', id).throwOnError();

export const recordsQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['workouts', 'records', athlete],
    queryFn: async () => (await supabase.rpc('personal_records', { athlete }).throwOnError()).data,
  });

export const statsQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['workouts', 'stats', athlete],
    queryFn: async () => (await supabase.rpc('athlete_stats', { athlete, today: today() }).throwOnError()).data[0],
  });

// ---------- питание ----------

export const mealsQuery = (athlete: string, day: string) =>
  queryOptions({
    queryKey: ['meals', athlete, day],
    queryFn: async () => (await supabase.from('meals').select('*').eq('athlete_id', athlete).eq('day', day).order('created_at').throwOnError()).data,
  });

/** Недавняя еда без повторов, чтобы записать привычное в одно касание. */
export const recentFoodQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['meals', athlete, 'recent'],
    queryFn: async () => {
      const { data } = await supabase.from('meals').select('name, kcal, protein, fat, carbs').eq('athlete_id', athlete)
        .order('created_at', { ascending: false }).limit(100).throwOnError();
      return [...new Map(data.map((m) => [m.name, m] as const).reverse()).values()].reverse().slice(0, 12);
    },
  });

export type Food = { name: string; kcal: number; protein: number; fat: number; carbs: number };
export const addMeal = async (v: Food & { day: string; kind: Enums<'meal_kind'> }) => supabase.from('meals').insert(v).throwOnError();
export const deleteMeal = async (id: string) => supabase.from('meals').delete().eq('id', id).throwOnError();

// ---------- напоминания ----------

export const remindersQuery = (athlete: string) =>
  queryOptions({
    queryKey: ['reminders', athlete],
    queryFn: async () => (await supabase.from('reminders').select('*').eq('athlete_id', athlete).order('at_time').throwOnError()).data,
  });
export const takenQuery = (athlete: string, day: string) =>
  queryOptions({
    queryKey: ['reminders', athlete, 'taken', day],
    queryFn: async () => (await supabase.from('reminder_logs').select('reminder_id').eq('athlete_id', athlete).eq('day', day).throwOnError()).data.map((r) => r.reminder_id),
  });
export const addReminders = async (v: { kind: Enums<'reminder_kind'>; name: string; at_time: string }[]) =>
  supabase.from('reminders').insert(v).throwOnError();
export const toggleReminder = async (v: { id: string; enabled: boolean }) =>
  supabase.from('reminders').update({ enabled: v.enabled }).eq('id', v.id).throwOnError();
export const deleteReminder = async (id: string) => supabase.from('reminders').delete().eq('id', id).throwOnError();
export const markTaken = async (v: { id: string; day: string; taken: boolean }) =>
  v.taken
    ? supabase.from('reminder_logs').upsert({ reminder_id: v.id, day: v.day }).throwOnError()
    : supabase.from('reminder_logs').delete().eq('reminder_id', v.id).eq('day', v.day).throwOnError();

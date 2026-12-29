import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { remindersQuery } from '@/data/progress';
import type { Tables } from './database.types';

// Напоминания ставит сам телефон: они приходят и без интернета. В браузере их нет.
const load = async () => {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    // В Expo Go модуль может быть недоступен, приложение должно работать и без него.
    return null;
  }
};

/** Спрашивает разрешение. false: система не покажет напоминания. */
export async function allowReminders(): Promise<boolean> {
  const n = await load();
  if (!n) return false;
  if (Platform.OS === 'android') {
    await n.setNotificationChannelAsync('reminders', { name: 'Питание и добавки', importance: n.AndroidImportance.HIGH });
  }
  const current = await n.getPermissionsAsync();
  return current.granted || (await n.requestPermissionsAsync()).granted;
}

let queue = Promise.resolve();

/** Приводит расписание телефона к списку. По очереди, чтобы быстрые правки не задвоили уведомления. */
export function scheduleReminders(list: Tables<'reminders'>[]): Promise<void> {
  queue = queue.then(async () => {
    const n = await load();
    if (!n) return;
    await n.cancelAllScheduledNotificationsAsync();
    if (!(await n.getPermissionsAsync()).granted) return;
    for (const r of list) {
      if (!r.enabled) continue;
      const [hour, minute] = r.at_time.split(':').map(Number);
      await n.scheduleNotificationAsync({
        content: { title: r.name, body: r.kind === 'meal' ? 'Время поесть. Не забудьте записать' : 'Пора принять добавку', sound: true },
        trigger: { type: n.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'reminders' },
      });
    }
  }).catch((e) => console.warn('Напоминания не обновились', e));
  return queue;
}

export function useReminderSchedule(athleteId: string) {
  const { data } = useQuery(remindersQuery(athleteId));
  useEffect(() => {
    if (data) scheduleReminders(data);
  }, [data]);
  // Вышли из аккаунта: чужих напоминаний на телефоне не остаётся.
  useEffect(() => () => { scheduleReminders([]); }, []);

  // Показывать и тогда, когда приложение открыто.
  useEffect(() => {
    load().then((n) => n?.setNotificationHandler({
      handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
    }));
  }, []);
}

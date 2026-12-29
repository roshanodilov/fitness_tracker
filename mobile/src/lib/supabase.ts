import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { telegramId } from './telegram';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Пока .env не заполнен, приложение показывает подсказку вместо падения. */
export const isConfigured = Boolean(url && key);

export const supabase = createClient<Database>(url || 'http://localhost', key || 'missing', {
  auth: {
    storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
    // У каждого аккаунта Telegram свой вход, даже если их несколько в одном приложении.
    ...(telegramId ? { storageKey: `podhod-telegram-${telegramId}` } : null),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// На телефоне таймеры в фоне останавливаются, поэтому токен обновляем только на переднем плане.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

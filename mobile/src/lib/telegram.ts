import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';

import { color } from '@/ui/theme';

/** Та часть Telegram Mini Apps, которой пользуется приложение. */
type WebApp = {
  platform: string;
  initData: string;
  initDataUnsafe: { user?: { id: number } };
  isVersionAtLeast(version: string): boolean;
  ready(): void;
  expand(): void;
  disableVerticalSwipes(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  requestContact(done: (shared: boolean) => void): void;
  BackButton: { show(): void; hide(): void; onClick(fn: () => void): void; offClick(fn: () => void): void };
};

const found = Platform.OS === 'web' && typeof window !== 'undefined'
  ? (window as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp : undefined;
const app = found && found.platform !== 'unknown' ? found : undefined;

/** Подписанные Telegram данные о том, кто открыл приложение. */
export const initData = app?.initData ?? '';
export const inTelegram = Boolean(initData);
export const telegramId = app?.initDataUnsafe.user?.id;
/** Вход сам начинается один раз за открытие. После «Выйти» человек решает сам. */
export const autoLogin = { done: false };
export const BOT_URL = `https://t.me/${process.env.EXPO_PUBLIC_TELEGRAM_BOT || 'fitnessuzbekistan_bot'}`;

/** Просит телефон окном Telegram. Сам номер получает бот. */
export function askContact(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    if (app?.isVersionAtLeast('6.9')) app.requestContact(resolve);
    else reject(new Error('Обновите Telegram или поделитесь контактом в чате с ботом'));
  });
}

// Экраны, с которых назад идти некуда: там у Telegram остаётся кнопка «Закрыть».
const ROOTS = ['', 'sign-in', 'waiting', 'find', 'athlete', 'coach', 'admin'];
const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Настраивает окно Telegram и его кнопку «Назад». Вне Telegram ничего не делает. */
export function useTelegram() {
  const root = ROOTS.includes(usePathname().split('/')[1] ?? '');

  useEffect(() => {
    if (!app) return;
    app.ready();
    app.expand();
    if (app.isVersionAtLeast('6.9')) app.setHeaderColor(color.bg);
    if (app.isVersionAtLeast('6.1')) app.setBackgroundColor(color.bg);
    // Иначе прокрутка списка вниз сворачивает приложение.
    if (app.isVersionAtLeast('7.7')) app.disableVerticalSwipes();
  }, []);

  useEffect(() => {
    if (!app?.isVersionAtLeast('6.1') || root) return;
    app.BackButton.onClick(back);
    app.BackButton.show();
    return () => {
      app.BackButton.offClick(back);
      app.BackButton.hide();
    };
  }, [root]);
}

/** Открывает ссылку. Внутри Telegram чаты открываются в нём самом, а сайты во внешнем браузере. */
export function openUrl(url: string) {
  if (app && /^https:\/\/t\.me\//i.test(url)) app.openTelegramLink(url);
  else if (app && /^https?:/i.test(url)) app.openLink(url);
  else Linking.openURL(url).catch(() => {});
}

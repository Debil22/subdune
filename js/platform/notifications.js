/**
 * Доставка уведомлений.
 * - Android (Capacitor): локальные уведомления через @capacitor/local-notifications,
 *   срабатывают даже когда приложение закрыто.
 * - Браузер (dev): Notification API, только пока вкладка открыта.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { convertAmount } from '../rates.js';
import { parseISODate, relativeDays, todayISO } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { createSafeStorage } from '../utils/storage.js';

const CHANNEL_ID = 'antisub-reminders';
const NOTIFY_HOUR = 10;
const MAX_NOTIFICATION_ID = 2147483647;

let nativePermission = 'unknown';
let exactAlarmStatus = 'unknown';
let nativeQueue = Promise.resolve();

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function platformName() {
  return Capacitor.getPlatform();
}

/** Синхронный статус для интерфейса: 'granted' | 'denied' | 'default' | 'unsupported'. */
export function notificationPermission() {
  if (!isNativeApp()) {
    if (typeof globalThis.Notification !== 'function') return 'unsupported';
    return globalThis.Notification.permission;
  }
  if (nativePermission === 'prompt' || nativePermission === 'unknown') return 'default';
  return nativePermission;
}

export async function refreshNotificationPermission() {
  if (!isNativeApp()) return notificationPermission();

  try {
    const status = await LocalNotifications.checkPermissions();
    nativePermission = status.display || 'unknown';
  } catch (error) {
    console.warn('[antisub] Не удалось проверить разрешения на уведомления', error);
    nativePermission = 'unsupported';
  }

  return notificationPermission();
}

export async function requestNotificationPermission() {
  if (!isNativeApp()) {
    if (typeof globalThis.Notification !== 'function') return 'unsupported';
    return globalThis.Notification.requestPermission();
  }

  try {
    const status = await LocalNotifications.requestPermissions();
    nativePermission = status.display || 'unknown';
    if (nativePermission === 'granted') await ensureChannel();
  } catch (error) {
    console.warn('[antisub] Не удалось запросить разрешения на уведомления', error);
    nativePermission = 'unsupported';
  }

  return notificationPermission();
}

/** Статус спецдоступа Android 12+ «Будильники и напоминания». */
export function exactAlarmPermission() {
  if (!isNativeApp()) return 'unsupported';
  return exactAlarmStatus;
}

export async function refreshExactAlarmStatus() {
  if (!isNativeApp()) return 'unsupported';

  try {
    const status = await LocalNotifications.checkExactNotificationSetting();
    exactAlarmStatus = status.exact_alarm || 'unknown';
  } catch (error) {
    console.warn('[antisub] Не удалось проверить доступ к точным будильникам', error);
    exactAlarmStatus = 'unsupported';
  }

  return exactAlarmStatus;
}

export async function openExactAlarmSettings() {
  if (!isNativeApp()) return false;

  try {
    await LocalNotifications.changeExactNotificationSetting();
    return true;
  } catch (error) {
    console.warn('[antisub] Не удалось открыть настройки будильников', error);
    return false;
  }
}

/**
 * Планирует локальные уведомления в Android. Перед синхронизацией отменяет
 * ранее запланированные, чтобы не было дублей. Возвращает число уведомлений.
 */
function formatReminderPrice(reminder, currency, rates) {
  const sourceCurrency = reminder.sub.currency || currency;
  const converted = convertAmount(
    reminder.sub.price,
    sourceCurrency,
    currency,
    rates,
  );

  return formatMoney(
    converted ?? reminder.sub.price,
    converted !== null ? currency : sourceCurrency,
  );
}

export function syncNativeReminders(
  reminders,
  { currency = 'RUB', rates = null } = {},
) {
  if (!isNativeApp()) return Promise.resolve(0);

  const task = nativeQueue.then(() => scheduleAll(reminders, currency, rates));
  nativeQueue = task.catch(() => {});
  return task;
}

async function scheduleAll(reminders, currency, rates) {
  await refreshNotificationPermission();
  if (nativePermission !== 'granted') return 0;

  await ensureChannel();

  const pending = await LocalNotifications.getPending();
  if (pending.notifications?.length) {
    await LocalNotifications.cancel({
      notifications: pending.notifications.map(({ id }) => ({ id })),
    });
  }

  const usedIds = new Set();
  const notifications = [];

  for (const reminder of reminders) {
    const at = notificationDate(reminder.date);
    if (!at) continue;

    let id = notificationId(reminder.id);
    while (usedIds.has(id)) id = id === MAX_NOTIFICATION_ID ? 1 : id + 1;
    usedIds.add(id);

    notifications.push({
      id,
      title: reminder.title,
      body: `${reminder.sub.name} — ${formatReminderPrice(
        reminder,
        currency,
        rates,
      )}, ${relativeDays(reminder.daysLeft)}`,
      channelId: CHANNEL_ID,
      schedule: { at, allowWhileIdle: true },
      smallIcon: 'ic_stat_antisub',
      iconColor: '#8B7DFF',
      extra: {
        reminderId: reminder.id,
        subscriptionId: reminder.sub.id,
      },
    });
  }

  if (notifications.length === 0) return 0;

  await LocalNotifications.schedule({ notifications });
  return notifications.length;
}

async function ensureChannel() {
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Напоминания о подписках',
      description: 'Продления и окончание пробных периодов',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch (error) {
    console.warn('[antisub] Не удалось создать канал уведомлений', error);
  }
}

/**
 * Время показа: 10:00 дня напоминания.
 * Если это время уже прошло, уведомление не планируем: пользователь и так
 * видит напоминание в приложении, а повторные всплывашки при каждом запуске не нужны.
 */
function notificationDate(isoDate) {
  const date = parseISODate(isoDate);
  date.setHours(NOTIFY_HOUR, 0, 0, 0);
  if (date.getTime() <= Date.now()) return null;
  return date;
}

/** Стабильный числовой id для Android (id уведомления — int32). */
export function notificationId(key) {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) || 1;
}

/** Тестовое уведомление из настроек: проверить, что канал и разрешения работают. */
export async function sendTestNotification() {
  const title = 'AntiSubscriptions';
  const body = 'Тестовое уведомление — напоминания работают.';

  if (!isNativeApp()) {
    if (typeof globalThis.Notification !== 'function') return 'unsupported';
    if (globalThis.Notification.permission !== 'granted') return 'denied';
    new globalThis.Notification(title, { body });
    return 'shown';
  }

  const permission = await refreshNotificationPermission();
  if (permission !== 'granted') return 'denied';

  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: notificationId('antisub-test'),
        title,
        body,
        channelId: CHANNEL_ID,
        schedule: { at: new Date(Date.now() + 5000) },
        smallIcon: 'ic_stat_antisub',
        iconColor: '#8B7DFF',
      },
    ],
  });

  return 'scheduled';
}

/**
 * Браузерный вариант: показать уведомления сразу (не чаще раза в день на напоминание).
 * На Android не используется — там уведомления планируются заранее.
 */
export function notifyWebReminders(
  reminders,
  {
    currency = 'RUB',
    rates = null,
    nowISO = todayISO(),
    storage = createSafeStorage(),
  } = {},
) {
  if (typeof globalThis.Notification !== 'function') return 0;
  if (globalThis.Notification.permission !== 'granted') return 0;

  let shown = 0;

  for (const reminder of reminders) {
    const key = `antisub:notified:${reminder.id}`;
    if (storage.getItem(key) === nowISO) continue;

    try {
      new globalThis.Notification(reminder.title, {
        body: `${reminder.sub.name} — ${formatReminderPrice(
          reminder,
          currency,
          rates,
        )}, ${relativeDays(reminder.daysLeft)}`,
        tag: reminder.id,
      });
      storage.setItem(key, nowISO);
      shown += 1;
    } catch (error) {
      console.warn('[antisub] Не удалось показать уведомление', error);
    }
  }

  return shown;
}

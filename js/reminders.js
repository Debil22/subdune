/**
 * Напоминания о продлении и окончании пробного периода.
 * Здесь только расчёт; доставка уведомлений — в platform/notifications.js.
 */

import { nextPaymentDate } from './billing.js';
import { daysUntil, todayISO } from './utils/date.js';

function clampDays(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(60, Math.max(0, Math.round(number)));
}

/**
 * Список напоминаний на сегодня.
 * Окно напоминания берётся из подписки, иначе из общих настроек.
 */
export function getReminders(subscriptions, settings = {}, nowISO = todayISO()) {
  const defaultWindow = clampDays(settings.reminderDaysBefore, 3);
  const reminders = [];

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;

    const window = clampDays(sub.reminderDaysBefore, defaultWindow);
    const next = nextPaymentDate(sub, nowISO);
    const trial = sub.trialEndsAt && sub.trialEndsAt >= nowISO ? sub.trialEndsAt : null;

    if (trial) {
      const daysLeft = daysUntil(trial, nowISO);
      if (daysLeft <= window) {
        reminders.push({
          id: `${sub.id}:trial:${trial}`,
          type: 'trial',
          severity: daysLeft <= 1 ? 'high' : 'medium',
          sub,
          date: trial,
          daysLeft,
          title: 'Заканчивается пробный период',
        });
      }
    }

    // Если первый платёж совпадает с концом триала — не дублируем напоминание.
    if (next && next !== trial) {
      const daysLeft = daysUntil(next, nowISO);
      if (daysLeft <= window) {
        reminders.push({
          id: `${sub.id}:renewal:${next}`,
          type: 'renewal',
          severity: daysLeft <= 1 ? 'high' : 'medium',
          sub,
          date: next,
          daysLeft,
          title: 'Скоро продление',
        });
      }
    }
  }

  return reminders.sort(
    (a, b) => a.daysLeft - b.daysLeft || a.sub.name.localeCompare(b.sub.name, 'ru'),
  );
}

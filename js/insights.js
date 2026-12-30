/**
 * Аналитика «давно не пользовался» и потенциальная экономия.
 * Все функции чистые: даты передаются параметром, что удобно для тестов.
 */

import { dailyCost, monthlyCost } from './billing.js';
import { diffInDays, parseISODate, todayISO } from './utils/date.js';

/** От какой даты считаем «неиспользование»: последняя отметка или дата добавления. */
export function referenceDate(sub) {
  if (sub.lastUsedAt) return sub.lastUsedAt;
  if (sub.createdAt) return String(sub.createdAt).slice(0, 10);
  return null;
}

export function daysUnused(sub, nowISO = todayISO()) {
  const reference = referenceDate(sub);
  if (!reference) return 0;
  return Math.max(0, diffInDays(parseISODate(reference), parseISODate(nowISO)));
}

/**
 * Активные подписки без отметок использования дольше `afterDays`.
 * Сортировка — по месячной стоимости (сначала самые дорогие).
 */
export function findUnused(
  subscriptions,
  { nowISO = todayISO(), afterDays = 30, convert = (amount) => amount } = {},
) {
  return subscriptions
    .filter((sub) => sub.status === 'active' && daysUnused(sub, nowISO) >= afterDays)
    .map((sub) => {
      const days = daysUnused(sub, nowISO);
      const monthly = Number(convert(monthlyCost(sub), sub)) || 0;
      return {
        sub,
        days,
        monthly,
        yearly: monthly * 12,
        // сколько примерно утекло с последней отметки использования
        wasted: (Number(convert(dailyCost(sub), sub)) || 0) * days,
      };
    })
    .sort((a, b) => b.monthly - a.monthly);
}

export function savingsSummary(subscriptions, options = {}) {
  const items = findUnused(subscriptions, options);
  const monthly = items.reduce((sum, item) => sum + item.monthly, 0);
  const wasted = items.reduce((sum, item) => sum + item.wasted, 0);
  const neverUsed = subscriptions.filter(
    (sub) => sub.status === 'active' && !sub.lastUsedAt,
  ).length;

  return {
    items,
    monthly,
    yearly: monthly * 12,
    wasted,
    neverUsed,
  };
}

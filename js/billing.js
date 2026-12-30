/**
 * Расчёты по подпискам: приведение цены к месяцу/году и даты платежей.
 * Модуль чистый (без DOM), поэтому его легко тестировать и переиспользовать.
 */

import { CYCLES } from './models.js';
import {
  addDays,
  addMonths,
  diffInDays,
  parseISODate,
  toISODate,
  todayISO,
} from './utils/date.js';

export const DAYS_PER_MONTH = 365.25 / 12; // 30.4375
export const WEEKS_PER_MONTH = DAYS_PER_MONTH / 7; // 4.348…

/** Стоимость подписки в пересчёте на месяц. */
export function monthlyCost(sub) {
  const price = Number(sub?.price);
  if (!Number.isFinite(price)) return 0;

  const cycle = CYCLES[sub.cycle] || CYCLES.monthly;

  if (sub.cycle === 'custom') {
    const days = Math.max(1, Number(sub.customDays) || cycle.days || 30);
    return price * (DAYS_PER_MONTH / days);
  }
  if (cycle.months) return price / cycle.months;
  return price * WEEKS_PER_MONTH;
}

export function yearlyCost(sub) {
  return monthlyCost(sub) * 12;
}

export function dailyCost(sub) {
  return monthlyCost(sub) / DAYS_PER_MONTH;
}

/** Дата платежа с номером `index` (0 — самый первый платёж, считая от начала/конца триала). */
export function occurrenceDate(sub, index) {
  const anchor = parseISODate(sub.trialEndsAt || sub.startDate || todayISO());
  const cycle = CYCLES[sub.cycle] || CYCLES.monthly;

  if (sub.cycle === 'custom') {
    return addDays(anchor, index * Math.max(1, Number(sub.customDays) || 30));
  }
  if (cycle.months) return addMonths(anchor, index * cycle.months);
  return addDays(anchor, index * (cycle.days || 7));
}

/**
 * Ближайший платёж (включая сегодняшний), либо null для неактивных подписок.
 * Если пробный период ещё идёт — вернёт дату его окончания.
 * Если пробный период уже прошёл — цикл считается от даты его окончания.
 */
export function nextPaymentDate(sub, fromISO = todayISO()) {
  if (!sub || sub.status !== 'active') return null;

  const anchorISO = sub.trialEndsAt || sub.startDate;
  if (!anchorISO) return null;

  const from = parseISODate(fromISO);
  const anchor = parseISODate(anchorISO);

  if (sub.trialEndsAt) {
    const trialEnd = parseISODate(sub.trialEndsAt);
    if (diffInDays(from, trialEnd) > 0) return sub.trialEndsAt;
  }

  const cycle = CYCLES[sub.cycle] || CYCLES.monthly;
  let index = 0;

  if (sub.cycle === 'custom') {
    const step = Math.max(1, Number(sub.customDays) || 30);
    index = Math.max(0, Math.floor(diffInDays(anchor, from) / step));
  } else if (cycle.months) {
    const monthsPassed =
      (from.getFullYear() - anchor.getFullYear()) * 12 + (from.getMonth() - anchor.getMonth());
    index = Math.max(0, Math.floor(monthsPassed / cycle.months));
  } else {
    index = Math.max(0, Math.floor(diffInDays(anchor, from) / 7));
  }

  let date = occurrenceDate(sub, index);
  let guard = 0;
  while (diffInDays(date, from) > 0 && guard < 400) {
    index += 1;
    date = occurrenceDate(sub, index);
    guard += 1;
  }

  return toISODate(date);
}

/** Все платежи подписки в диапазоне [fromISO, toISO]. */
export function occurrencesBetween(sub, fromISO, toISO) {
  if (!sub || sub.status !== 'active' || toISO < fromISO) return [];

  const result = [];
  let cursor = nextPaymentDate(sub, fromISO);
  let guard = 0;

  while (cursor && cursor <= toISO && guard < 400) {
    result.push(cursor);
    if (cursor === toISO) break;
    cursor = nextPaymentDate(sub, toISODate(addDays(parseISODate(cursor), 1)));
    guard += 1;
  }

  return result;
}

/** Ближайшие платежи по всем подпискам, отсортированные по дате. */
export function upcomingPayments(subscriptions, { fromISO = todayISO(), days = 30 } = {}) {
  const toISO = toISODate(addDays(parseISODate(fromISO), days));
  const items = [];

  for (const sub of subscriptions) {
    for (const date of occurrencesBetween(sub, fromISO, toISO)) {
      items.push({
        sub,
        date,
        daysLeft: diffInDays(parseISODate(fromISO), parseISODate(date)),
        amount: Number(sub.price) || 0,
        currency: sub.currency || 'RUB',
      });
    }
  }

  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || a.sub.name.localeCompare(b.sub.name, 'ru'),
  );
}

/** Итоги: месячная/годовая сумма, количество активных и пробных подписок. */
export function summarize(
  subscriptions,
  nowISO = todayISO(),
  { convert = (amount) => amount } = {},
) {
  const active = subscriptions.filter((sub) => sub.status === 'active');
  const paused = subscriptions.filter((sub) => sub.status === 'paused');
  const monthly = active.reduce(
    (sum, sub) => sum + (Number(convert(monthlyCost(sub), sub)) || 0),
    0,
  );
  const trialCount = active.filter(
    (sub) => sub.trialEndsAt && sub.trialEndsAt >= nowISO,
  ).length;

  return {
    activeCount: active.length,
    pausedCount: paused.length,
    trialCount,
    monthly,
    yearly: monthly * 12,
    upcoming: upcomingPayments(active, { fromISO: nowISO, days: 30 }),
  };
}

/** Сумма фактических списаний за конкретный календарный месяц. */
export function monthCharges(
  subscriptions,
  year,
  month,
  { convert = (amount) => amount } = {},
) {
  const fromISO = toISODate(new Date(year, month, 1, 12));
  const toISO = toISODate(new Date(year, month + 1, 0, 12));
  const items = [];

  for (const sub of subscriptions) {
    for (const date of occurrencesBetween(sub, fromISO, toISO)) {
      items.push({ sub, date, amount: Number(sub.price) || 0 });
    }
  }

  items.sort((a, b) => a.date.localeCompare(b.date));
  return {
    items,
    total: items.reduce(
      (sum, item) => sum + (Number(convert(item.amount, item.sub)) || 0),
      0,
    ),
  };
}

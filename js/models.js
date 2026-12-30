/** Модель подписки: справочники, нормализация и валидация. */

import { isISODate, todayISO } from './utils/date.js';
import { isSupportedCurrency } from './currencies.js';

export const CYCLES = {
  weekly: { id: 'weekly', label: 'Каждую неделю', short: 'в неделю', days: 7 },
  monthly: { id: 'monthly', label: 'Каждый месяц', short: 'в месяц', months: 1 },
  quarterly: { id: 'quarterly', label: 'Раз в квартал', short: 'в квартал', months: 3 },
  semiannual: { id: 'semiannual', label: 'Раз в полгода', short: 'раз в полгода', months: 6 },
  yearly: { id: 'yearly', label: 'Раз в год', short: 'в год', months: 12 },
  custom: { id: 'custom', label: 'Свой интервал', short: 'за период', custom: true, days: 30 },
};

export const CYCLE_IDS = ['weekly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'custom'];

export const CATEGORIES = {
  video: { label: 'Видео и кино', emoji: '🎬' },
  music: { label: 'Музыка и аудио', emoji: '🎧' },
  software: { label: 'Софт и работа', emoji: '💻' },
  cloud: { label: 'Облака и AI', emoji: '☁️' },
  games: { label: 'Игры', emoji: '🎮' },
  health: { label: 'Спорт и здоровье', emoji: '🏋️' },
  education: { label: 'Обучение', emoji: '📚' },
  other: { label: 'Другое', emoji: '📦' },
};

export const STATUSES = {
  active: 'Активна',
  paused: 'На паузе',
  canceled: 'Отменена',
};

let idCounter = 0;

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  idCounter += 1;
  return `sub_${Date.now().toString(36)}_${idCounter}`;
}

function clampInt(value, min, max, fallback = min) {
  if (value === '' || value === null || value === undefined) return fallback;
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function isDateLike(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** Заготовка для формы «Новая подписка». */
export function blankSubscription(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: '',
    price: 0,
    currency: 'RUB',
    cycle: 'monthly',
    customDays: null,
    startDate: todayISO(),
    trialEndsAt: null,
    status: 'active',
    category: 'other',
    reminderDaysBefore: 3,
    notes: '',
    lastUsedAt: null,
    usageLog: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/**
 * Приводит произвольный объект (из формы, импорта или localStorage) к модели.
 * `existing` позволяет сохранить служебные поля при редактировании.
 */
export function normalizeSubscription(input = {}, { existing = null, defaultCurrency = 'RUB' } = {}) {
  const now = new Date().toISOString();
  const cycle = CYCLES[input.cycle] ? input.cycle : existing?.cycle || 'monthly';
  const price = Number(input.price ?? existing?.price ?? 0);
  const startDate = isISODate(input.startDate)
    ? input.startDate
    : existing?.startDate || todayISO();
  const trialRaw = input.trialEndsAt !== undefined ? input.trialEndsAt : existing?.trialEndsAt;
  const trialEndsAt = isISODate(trialRaw) ? trialRaw : null;
  const usageLog = Array.isArray(input.usageLog)
    ? input.usageLog.filter(Boolean).slice(-200)
    : existing?.usageLog || [];

  return {
    id: existing?.id || (typeof input.id === 'string' && input.id ? input.id : newId()),
    name: String(input.name ?? existing?.name ?? '')
      .trim()
      .slice(0, 80),
    price: Number.isFinite(price) ? Math.max(0, price) : 0,
    currency: isSupportedCurrency(input.currency)
      ? input.currency
      : existing?.currency || defaultCurrency,
    cycle,
    customDays:
      cycle === 'custom'
        ? clampInt(input.customDays ?? existing?.customDays, 1, 3650, 30)
        : null,
    startDate,
    trialEndsAt,
    status: STATUSES[input.status] ? input.status : existing?.status || 'active',
    category: CATEGORIES[input.category] ? input.category : existing?.category || 'other',
    reminderDaysBefore: clampInt(
      input.reminderDaysBefore ?? existing?.reminderDaysBefore,
      0,
      60,
      3,
    ),
    notes: String(input.notes ?? existing?.notes ?? '').slice(0, 500),
    lastUsedAt: isISODate(input.lastUsedAt) ? input.lastUsedAt : existing?.lastUsedAt || null,
    usageLog,
    createdAt: existing?.createdAt || (isDateLike(input.createdAt) ? input.createdAt : now),
    updatedAt: now,
  };
}

export function validateSubscription(sub) {
  const errors = [];

  if (!sub.name) errors.push('Укажите название подписки.');
  if (!Number.isFinite(sub.price) || sub.price < 0) {
    errors.push('Цена должна быть неотрицательным числом.');
  }
  if (!isISODate(sub.startDate)) errors.push('Укажите корректную дату начала.');
  if (sub.trialEndsAt && sub.trialEndsAt < sub.startDate) {
    errors.push('Пробный период не может закончиться раньше даты начала.');
  }

  return errors;
}

export function cycleSummary(sub) {
  const cycle = CYCLES[sub.cycle] || CYCLES.monthly;
  if (sub.cycle === 'custom') {
    return `каждые ${sub.customDays || 30} дн.`;
  }
  return cycle.short;
}

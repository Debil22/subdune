/**
 * Хранилище состояния: подписки + настройки, персист в localStorage,
 * простая подписка на изменения (render перерисовывает экран).
 */

import { createDemoSubscriptions } from './demo.js';
import { isSupportedCurrency } from './currencies.js';
import { normalizeSubscription, validateSubscription } from './models.js';
import { RATE_REFRESH_IDS, cloneFallbackRates } from './rates.js';
import { todayISO } from './utils/date.js';
import { createSafeStorage } from './utils/storage.js';

export const STORAGE_KEY = 'subdune:state:v1';

export const DEFAULT_SETTINGS = {
  currency: 'RUB',
  rateRefresh: 'daily',
  unusedAfterDays: 30,
  reminderDaysBefore: 3,
  notificationsEnabled: false,
};

export class ValidationError extends Error {
  constructor(errors) {
    super(errors.join(' '));
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

function defaultState() {
  return {
    version: 1,
    subscriptions: [],
    settings: { ...DEFAULT_SETTINGS },
    rates: cloneFallbackRates(),
  };
}

function clampInt(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export class Store {
  constructor({ storage = createSafeStorage(), key = STORAGE_KEY } = {}) {
    this.storage = storage;
    this.key = key;
    this.listeners = new Set();
    this.state = this.read();
  }

  read() {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return defaultState();
      const data = JSON.parse(raw);
      const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
      const baseCurrency = isSupportedCurrency(settings.currency)
        ? settings.currency
        : DEFAULT_SETTINGS.currency;

      settings.currency = baseCurrency;
      if (!RATE_REFRESH_IDS.includes(settings.rateRefresh)) {
        settings.rateRefresh = DEFAULT_SETTINGS.rateRefresh;
      }

      const subscriptions = Array.isArray(data.subscriptions)
        ? data.subscriptions.map((sub) => ({
            ...sub,
            currency: isSupportedCurrency(sub?.currency) ? sub.currency : baseCurrency,
          }))
        : [];

      return {
        version: 1,
        subscriptions,
        settings,
        rates:
          data.rates && typeof data.rates.values === 'object'
            ? data.rates
            : cloneFallbackRates(),
      };
    } catch (error) {
      console.warn('[subdune] Не удалось прочитать сохранённые данные', error);
      return defaultState();
    }
  }

  persist() {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.state));
    } catch (error) {
      console.warn('[subdune] Не удалось сохранить данные', error);
    }
  }

  emit() {
    for (const listener of this.listeners) listener(this.state);
  }

  commit() {
    this.persist();
    this.emit();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get(id) {
    return this.state.subscriptions.find((sub) => sub.id === id) || null;
  }

  add(input) {
    const sub = normalizeSubscription(input, {
      defaultCurrency: this.state.settings.currency,
    });
    const errors = validateSubscription(sub);
    if (errors.length) throw new ValidationError(errors);

    this.state.subscriptions.push(sub);
    this.commit();
    return sub;
  }

  update(id, patch) {
    const index = this.state.subscriptions.findIndex((sub) => sub.id === id);
    if (index === -1) throw new Error('Подписка не найдена.');

    const current = this.state.subscriptions[index];
    const next = normalizeSubscription(
      { ...current, ...patch },
      { existing: current, defaultCurrency: this.state.settings.currency },
    );
    const errors = validateSubscription(next);
    if (errors.length) throw new ValidationError(errors);

    this.state.subscriptions[index] = next;
    this.commit();
    return next;
  }

  remove(id) {
    const before = this.state.subscriptions.length;
    this.state.subscriptions = this.state.subscriptions.filter((sub) => sub.id !== id);
    if (this.state.subscriptions.length !== before) this.commit();
  }

  markUsed(id, date = todayISO(), note = '') {
    const sub = this.get(id);
    if (!sub) return null;

    sub.lastUsedAt = date;
    sub.usageLog = [...(sub.usageLog || []), { at: date, note }].slice(-200);
    sub.updatedAt = new Date().toISOString();
    this.commit();
    return sub;
  }

  setStatus(id, status) {
    return this.update(id, { status });
  }

  setSettings(patch) {
    const next = { ...this.state.settings, ...patch };
    const currency = String(next.currency || 'RUB')
      .toUpperCase()
      .slice(0, 3);
    if (isSupportedCurrency(currency)) next.currency = currency;

    if (!RATE_REFRESH_IDS.includes(next.rateRefresh)) {
      next.rateRefresh = DEFAULT_SETTINGS.rateRefresh;
    }
    next.unusedAfterDays = clampInt(next.unusedAfterDays, 1, 365, 30);
    next.reminderDaysBefore = clampInt(next.reminderDaysBefore, 0, 60, 3);
    next.notificationsEnabled = Boolean(next.notificationsEnabled);

    this.state.settings = next;
    this.commit();
    return next;
  }

  setRates(rates) {
    if (!rates || !rates.values) return;
    this.state.rates = rates;
    this.commit();
  }

  seedDemo() {
    for (const input of createDemoSubscriptions()) {
      const sub = normalizeSubscription(input, { defaultCurrency: 'RUB' });
      if (!this.state.subscriptions.some((item) => item.name === sub.name)) {
        this.state.subscriptions.push(sub);
      }
    }
    this.commit();
  }

  exportJSON() {
    return JSON.stringify(
      { ...this.state, exportedAt: new Date().toISOString() },
      null,
      2,
    );
  }

  importJSON(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Файл не похож на JSON.');
    }

    const list = Array.isArray(data) ? data : data?.subscriptions;
    if (!Array.isArray(list)) throw new Error('В файле нет списка подписок.');

    const settings = { ...DEFAULT_SETTINGS, ...(data?.settings || {}) };
    if (!isSupportedCurrency(settings.currency)) {
      settings.currency = DEFAULT_SETTINGS.currency;
    }
    if (!RATE_REFRESH_IDS.includes(settings.rateRefresh)) {
      settings.rateRefresh = DEFAULT_SETTINGS.rateRefresh;
    }
    const defaultCurrency = settings.currency;

    const imported = [];
    for (const item of list) {
      const sub = normalizeSubscription(item || {}, { defaultCurrency });
      if (validateSubscription(sub).length === 0) imported.push(sub);
    }
    if (imported.length === 0) throw new Error('Не найдено ни одной корректной подписки.');

    this.state.subscriptions = imported;
    this.state.settings = settings;

    if (data?.rates && typeof data.rates.values === 'object') {
      this.state.rates = data.rates;
    }

    this.commit();
    return imported.length;
  }

  reset() {
    this.state = defaultState();
    this.commit();
  }}

/** Синглтон для приложения; в тестах создавайте свой Store с фейковым storage. */
export const store = new Store();

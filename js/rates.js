/** Курсы валют: пересчёт, проверка актуальности и загрузка. */

import { CURRENCY_CODES } from './currencies.js';
import { FALLBACK_RATES } from './rates-fallback.js';

export const RATE_REFRESH_OPTIONS = [
  { id: 'launch', label: 'При каждом запуске' },
  { id: 'hourly', label: 'Раз в час' },
  { id: 'daily', label: 'Раз в день' },
  { id: 'weekly', label: 'Раз в неделю' },
  { id: 'manual', label: 'Только вручную' },
];

export const RATE_REFRESH_IDS = RATE_REFRESH_OPTIONS.map((option) => option.id);

export const RATE_REFRESH_LABELS = Object.fromEntries(
  RATE_REFRESH_OPTIONS.map((option) => [option.id, option.label]),
);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function cloneFallbackRates() {
  return { ...FALLBACK_RATES, values: { ...FALLBACK_RATES.values } };
}

/** Сколько единиц валюты за 1 единицу базовой валюты курса. */
export function rateFor(currency, rates) {
  if (!rates?.values) return null;
  if (currency === rates.base) return 1;

  const value = Number(rates.values[currency]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Пересчёт между валютами. Возвращает null, если курса нет.
 * `rates.values` — сколько единиц валюты дают за 1 единицу rates.base.
 */
export function convertAmount(amount, fromCurrency, toCurrency, rates) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) return value;

  const fromRate = rateFor(fromCurrency, rates);
  const toRate = rateFor(toCurrency, rates);
  if (!fromRate || !toRate) return null;

  return value * (toRate / fromRate);
}

export function makeConverter(baseCurrency, rates) {
  return (amount, from = baseCurrency) => {
    const fromCurrency =
      typeof from === 'string' ? from : from?.currency || baseCurrency;
    return convertAmount(amount, fromCurrency, baseCurrency, rates) ?? 0;
  };
}

export function ratesAreStale(rates, policy = 'daily', now = Date.now()) {
  if (policy === 'manual') return false;
  if (!rates?.values) return true;

  const fetchedAt = Date.parse(rates.fetchedAt || '');
  if (!Number.isFinite(fetchedAt)) return true;

  const age = Math.max(0, now - fetchedAt);

  switch (policy) {
    case 'launch':
      return true;
    case 'hourly':
      return age >= HOUR;
    case 'daily':
      return age >= DAY;
    case 'weekly':
      return age >= 7 * DAY;
    default:
      return age >= DAY;
  }
}

/** Валюты активных подписок, для которых не хватает курса. */
export function missingRateCurrencies(subscriptions, baseCurrency, rates) {
  const missing = new Set();

  for (const sub of subscriptions) {
    if (sub.status !== 'active' || sub.currency === baseCurrency) continue;
    if (convertAmount(1, sub.currency, baseCurrency, rates) === null) {
      missing.add(sub.currency);
    }
  }

  return [...missing];
}

function normalizeRates(rawRates, base, meta) {
  const values = {};

  for (const code of CURRENCY_CODES) {
    const value = Number(rawRates?.[code] ?? rawRates?.[code.toLowerCase()]);
    if (Number.isFinite(value) && value > 0) values[code] = value;
  }

  values[base] = 1;

  if (Object.keys(values).length < 2) {
    throw new Error('Источник вернул пустой список курсов.');
  }

  return {
    base,
    values,
    date: meta.date || null,
    fetchedAt: new Date().toISOString(),
    source: meta.source,
  };
}

async function fetchJson(url, timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Загружает курсы с двумя провайдерами и нормализует их к базе USD.
 * Если оба источника недоступны — выбрасывает ошибку, вызывающий код
 * остаётся на сохранённом кэше.
 */
export async function fetchRates(base = 'USD') {
  const errors = [];

  try {
    const json = await fetchJson(`https://open.er-api.com/v6/latest/${base}`);
    if (json.result !== 'success' || !json.rates) {
      throw new Error(json['error-type'] || 'open.er-api.com: некорректный ответ');
    }
    const date = json.time_last_update_unix
      ? new Date(json.time_last_update_unix * 1000).toISOString().slice(0, 10)
      : null;

    return normalizeRates(json.rates, base, {
      date,
      source: 'open.er-api.com',
    });
  } catch (error) {
    errors.push(error);
  }

  try {
    const json = await fetchJson(`https://api.exchangerate-api.com/v4/latest/${base}`);
    if (!json.rates) throw new Error('exchangerate-api.com: некорректный ответ');

    return normalizeRates(json.rates, base, {
      date: json.date || null,
      source: 'exchangerate-api.com',
    });
  } catch (error) {
    errors.push(error);
  }

  console.warn('[antisub] Не удалось загрузить курсы', errors);
  throw new Error('Не удалось загрузить курсы валют.');
}

import test from 'node:test';
import assert from 'node:assert/strict';

import { convertAmount, makeConverter, ratesAreStale } from '../js/rates.js';

const RATES = {
  base: 'USD',
  values: { USD: 1, RUB: 80, EUR: 0.9, KZT: 400 },
  fetchedAt: '2026-11-20T12:00:00.000Z',
};

test('convertAmount пересчитывает через базовую валюту', () => {
  assert.equal(convertAmount(800, 'RUB', 'USD', RATES), 10);
  assert.equal(convertAmount(10, 'USD', 'RUB', RATES), 800);
  assert.equal(convertAmount(9, 'EUR', 'USD', RATES), 10);
  assert.equal(convertAmount(800, 'RUB', 'KZT', RATES), 4000);
  assert.equal(convertAmount(500, 'RUB', 'RUB', RATES), 500);
});

test('convertAmount возвращает null для неизвестной валюты', () => {
  assert.equal(convertAmount(100, 'RUB', 'GBP', RATES), null);
  assert.equal(convertAmount(100, 'GBP', 'RUB', RATES), null);
  assert.equal(convertAmount(Number.NaN, 'RUB', 'USD', RATES), null);
});

test('makeConverter принимает подписку или код валюты', () => {
  const convert = makeConverter('RUB', RATES);
  assert.equal(convert(10, 'USD'), 800);
  assert.equal(convert(10, { currency: 'USD' }), 800);
  assert.equal(convert(800, { currency: 'RUB' }), 800);
});

test('ratesAreStale учитывает политику обновления', () => {
  const now = Date.parse('2026-11-20T12:30:00.000Z');
  assert.equal(ratesAreStale(RATES, 'manual', now), false);
  assert.equal(ratesAreStale(RATES, 'launch', now), true);
  assert.equal(ratesAreStale(RATES, 'hourly', now), false);
  assert.equal(ratesAreStale(RATES, 'daily', now), false);
  assert.equal(ratesAreStale(RATES, 'weekly', now), false);

  const old = { ...RATES, fetchedAt: '2026-11-19T10:00:00.000Z' };
  assert.equal(ratesAreStale(old, 'hourly', now), true);
  assert.equal(ratesAreStale(old, 'daily', now), true);
  assert.equal(ratesAreStale(old, 'weekly', now), false);
});

test('ratesAreStale считает офлайн-снимок устаревшим', () => {
  assert.equal(ratesAreStale({ ...RATES, fetchedAt: null }, 'daily'), true);
  assert.equal(ratesAreStale(null, 'manual'), false);
});

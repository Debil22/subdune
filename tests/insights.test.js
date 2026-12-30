import test from 'node:test';
import assert from 'node:assert/strict';

import { DAYS_PER_MONTH } from '../js/billing.js';
import { daysUnused, findUnused, savingsSummary } from '../js/insights.js';

const TODAY = '2026-11-18';
const base = {
  status: 'active',
  price: 1000,
  cycle: 'monthly',
  trialEndsAt: null,
};

test('daysUnused считает от последней отметки использования', () => {
  assert.equal(
    daysUnused(
      { ...base, lastUsedAt: '2026-11-01', createdAt: '2026-01-01T10:00:00.000Z' },
      TODAY,
    ),
    17,
  );
});

test('findUnused фильтрует по порогу и статусу', () => {
  const subs = [
    { ...base, id: 'a', name: 'A', lastUsedAt: '2026-09-01' }, // 78 дней
    { ...base, id: 'b', name: 'B', lastUsedAt: '2026-11-10' }, // 8 дней
    { ...base, id: 'c', name: 'C', lastUsedAt: '2026-08-01', status: 'paused' },
  ];

  const items = findUnused(subs, { nowISO: TODAY, afterDays: 30 });
  assert.deepEqual(
    items.map((item) => item.sub.id),
    ['a'],
  );
  assert.equal(items[0].days, 78);
});

test('savingsSummary складывает потенциал и переплату', () => {
  const subs = [
    { ...base, id: 'a', name: 'A', price: 1200, lastUsedAt: '2026-08-10' },
    { ...base, id: 'b', name: 'B', price: 600, lastUsedAt: '2026-08-10' },
  ];

  const summary = savingsSummary(subs, { nowISO: TODAY, afterDays: 30 });
  assert.equal(summary.monthly, 1800);
  assert.equal(summary.yearly, 21600);
  assert.ok(Math.abs(summary.wasted - (1800 / DAYS_PER_MONTH) * 100) < 1e-6);
  assert.equal(summary.items[0].sub.id, 'a'); // дорогие — первыми
});

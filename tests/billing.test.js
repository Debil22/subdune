import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAYS_PER_MONTH,
  monthCharges,
  monthlyCost,
  nextPaymentDate,
  occurrencesBetween,
  summarize,
  yearlyCost,
} from '../js/billing.js';

const TODAY = '2026-11-18';

const base = {
  id: 'sub_1',
  name: 'Тест',
  status: 'active',
  cycle: 'monthly',
  price: 600,
  startDate: '2026-01-15',
  trialEndsAt: null,
  customDays: null,
};

test('monthlyCost нормализует разные циклы к месяцу', () => {
  assert.equal(monthlyCost({ ...base, price: 600, cycle: 'monthly' }), 600);
  assert.equal(monthlyCost({ ...base, price: 1200, cycle: 'yearly' }), 100);
  assert.equal(monthlyCost({ ...base, price: 300, cycle: 'quarterly' }), 100);
  assert.equal(monthlyCost({ ...base, price: 600, cycle: 'semiannual' }), 100);

  const weekly = monthlyCost({ ...base, price: 70, cycle: 'weekly' });
  assert.ok(Math.abs(weekly - 70 * (DAYS_PER_MONTH / 7)) < 1e-9);

  const custom = monthlyCost({ ...base, price: 300, cycle: 'custom', customDays: 30 });
  assert.ok(Math.abs(custom - 300 * (DAYS_PER_MONTH / 30)) < 1e-9);

  assert.equal(yearlyCost({ ...base, price: 1200, cycle: 'yearly' }), 1200);
});

test('nextPaymentDate возвращает ближайший будущий платёж', () => {
  assert.equal(nextPaymentDate({ ...base, startDate: '2026-01-15' }, TODAY), '2026-12-15');
  assert.equal(nextPaymentDate({ ...base, startDate: '2026-11-18' }, TODAY), '2026-11-18');
  assert.equal(nextPaymentDate({ ...base, startDate: '2026-11-10' }, TODAY), '2026-12-10');
});

test('nextPaymentDate не сдвигает 31-е число', () => {
  const sub = { ...base, startDate: '2026-01-31' };
  assert.equal(nextPaymentDate(sub, '2026-02-15'), '2026-02-28');
  assert.equal(nextPaymentDate(sub, '2026-03-01'), '2026-03-31');
  assert.equal(nextPaymentDate(sub, '2026-04-01'), '2026-04-30');
});

test('пробный период: первый платёж в день окончания, дальше — обычный цикл', () => {
  const sub = { ...base, startDate: '2026-10-23', trialEndsAt: '2026-11-22' };
  assert.equal(nextPaymentDate(sub, TODAY), '2026-11-22');
  assert.equal(nextPaymentDate(sub, '2026-11-25'), '2026-12-22');
});

test('неактивные подписки не имеют платежей', () => {
  assert.equal(nextPaymentDate({ ...base, status: 'paused' }, TODAY), null);
  assert.equal(nextPaymentDate({ ...base, status: 'canceled' }, TODAY), null);
});

test('occurrencesBetween собирает платежи за диапазон', () => {
  const dates = occurrencesBetween({ ...base, startDate: '2026-01-15' }, '2026-10-26', '2026-12-06');
  assert.deepEqual(dates, ['2026-11-15']);
});

test('monthCharges считает фактические списания месяца', () => {
  const subs = [
    { ...base, id: 'a', price: 600, startDate: '2026-01-05' },
    { ...base, id: 'b', price: 1200, cycle: 'yearly', startDate: '2026-11-20' },
  ];
  const result = monthCharges(subs, 2026, 10); // ноябрь
  assert.equal(result.items.length, 2);
  assert.equal(result.total, 1800);
});

test('summarize считает месячную и годовую сумму по активным подпискам', () => {
  const subs = [
    { ...base, id: 'a', price: 600, cycle: 'monthly' },
    { ...base, id: 'b', price: 1200, cycle: 'yearly' },
    { ...base, id: 'c', price: 999, status: 'paused' },
  ];
  const summary = summarize(subs, TODAY);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.pausedCount, 1);
  assert.equal(summary.monthly, 700);
  assert.equal(summary.yearly, 8400);
  assert.ok(summary.upcoming.length > 0);
});

test('summarize пересчитывает валюты через convert', () => {
  const subs = [
    { ...base, id: 'a', price: 10, currency: 'USD', cycle: 'monthly' },
    { ...base, id: 'b', price: 800, currency: 'RUB', cycle: 'monthly' },
  ];
  const summary = summarize(subs, TODAY, {
    convert: (amount, sub) => (sub.currency === 'USD' ? amount * 80 : amount),
  });
  assert.equal(summary.monthly, 1600);
  assert.equal(summary.yearly, 19200);
});

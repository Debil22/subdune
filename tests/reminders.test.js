import test from 'node:test';
import assert from 'node:assert/strict';

import { getReminders } from '../js/reminders.js';

const TODAY = '2026-11-18';
const base = {
  status: 'active',
  cycle: 'monthly',
  price: 600,
  startDate: '2026-01-12',
  trialEndsAt: null,
  reminderDaysBefore: 3,
};

test('продление попадает в окно напоминания', () => {
  const reminders = getReminders(
    [{ ...base, id: 'a', name: 'A' }],
    { reminderDaysBefore: 3 },
    '2026-12-10',
  );

  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].type, 'renewal');
  assert.equal(reminders[0].daysLeft, 2); // платёж 12 декабря
});

test('пробный период не дублируется напоминанием о продлении', () => {
  const sub = {
    ...base,
    id: 'b',
    name: 'B',
    startDate: '2026-10-23',
    trialEndsAt: '2026-11-22',
    reminderDaysBefore: 7,
  };

  const reminders = getReminders([sub], { reminderDaysBefore: 7 }, TODAY);
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].type, 'trial');
  assert.equal(reminders[0].daysLeft, 4);
});

test('далёкие платежи не попадают в напоминания', () => {
  const reminders = getReminders([{ ...base, id: 'c', name: 'C' }], { reminderDaysBefore: 3 }, TODAY);
  assert.equal(reminders.length, 0);
});

test('неактивные подписки не напоминают о себе', () => {
  const reminders = getReminders(
    [{ ...base, id: 'd', name: 'D', status: 'paused', trialEndsAt: '2026-11-19' }],
    { reminderDaysBefore: 7 },
    TODAY,
  );
  assert.equal(reminders.length, 0);
});

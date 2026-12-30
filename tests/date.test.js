import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addMonths,
  diffInDays,
  isISODate,
  monthMatrix,
  parseISODate,
  toISODate,
} from '../js/utils/date.js';

test('addMonths прижимает день к концу месяца', () => {
  assert.equal(toISODate(addMonths(new Date(2026, 0, 31, 12), 1)), '2026-02-28');
  assert.equal(toISODate(addMonths(new Date(2026, 0, 31, 12), 2)), '2026-03-31');
  assert.equal(toISODate(addMonths(new Date(2026, 0, 15, 12), 12)), '2027-01-15');
});

test('diffInDays считает целые дни между датами', () => {
  assert.equal(diffInDays(parseISODate('2026-11-18'), parseISODate('2026-11-21')), 3);
  assert.equal(diffInDays(parseISODate('2026-12-31'), parseISODate('2027-01-01')), 1);
  assert.equal(diffInDays(parseISODate('2026-11-18'), parseISODate('2026-11-18')), 0);
  assert.equal(diffInDays(parseISODate('2026-11-18'), parseISODate('2026-11-10')), -8);
});

test('isISODate отбрасывает невозможные даты и другой формат', () => {
  assert.equal(isISODate('2026-02-28'), true);
  assert.equal(isISODate('2026-02-30'), false);
  assert.equal(isISODate('18.11.2026'), false);
  assert.equal(isISODate(''), false);
  assert.equal(isISODate(null), false);
});

test('monthMatrix всегда начинается с понедельника и содержит 6 недель', () => {
  const weeks = monthMatrix(2026, 10); // ноябрь 2026
  assert.equal(weeks.length, 6);
  assert.equal(weeks[0][0].getDay(), 1);
  assert.equal(toISODate(weeks[0][0]), '2026-10-26');
  assert.equal(toISODate(weeks[5][6]), '2026-12-06');
});

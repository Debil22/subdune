import test from 'node:test';
import assert from 'node:assert/strict';

import { Store, ValidationError, STORAGE_KEY } from '../js/store.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function makeStore() {
  return new Store({ storage: memoryStorage() });
}

test('add нормализует поля формы', () => {
  const store = makeStore();
  const sub = store.add({
    name: '  Тест  ',
    price: '499',
    cycle: 'monthly',
    startDate: '2026-11-18',
    trialEndsAt: '',
    category: 'video',
    reminderDaysBefore: '3',
    notes: '',
  });

  assert.equal(sub.name, 'Тест');
  assert.equal(sub.price, 499);
  assert.equal(sub.trialEndsAt, null);
  assert.equal(store.state.subscriptions.length, 1);
});

test('add без названия выбрасывает ValidationError', () => {
  const store = makeStore();
  assert.throws(
    () => store.add({ name: '', price: 100, startDate: '2026-11-18' }),
    (error) => error instanceof ValidationError && error.errors.length > 0,
  );
  assert.equal(store.state.subscriptions.length, 0);
});

test('update сохраняет id, createdAt и историю использования', () => {
  const store = makeStore();
  const created = store.add({ name: 'A', price: 100, startDate: '2026-01-10' });
  store.markUsed(created.id, '2026-11-01');

  const updated = store.update(created.id, { name: 'B', price: '250' });
  assert.equal(updated.id, created.id);
  assert.equal(updated.name, 'B');
  assert.equal(updated.price, 250);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.lastUsedAt, '2026-11-01');
  assert.equal(updated.usageLog.length, 1);
});

test('markUsed добавляет отметку и дату', () => {
  const store = makeStore();
  const sub = store.add({ name: 'A', price: 100, startDate: '2026-01-10' });

  store.markUsed(sub.id, '2026-11-18');
  assert.equal(store.get(sub.id).lastUsedAt, '2026-11-18');
  assert.equal(store.get(sub.id).usageLog.at(-1).at, '2026-11-18');
});

test('setSettings ограничивает числовые значения', () => {
  const store = makeStore();
  const settings = store.setSettings({
    unusedAfterDays: 9999,
    reminderDaysBefore: -10,
    currency: 'usd',
  });

  assert.equal(settings.unusedAfterDays, 365);
  assert.equal(settings.reminderDaysBefore, 0);
  assert.equal(settings.currency, 'USD');
});

test('seedDemo не дублирует демо-подписки', () => {
  const store = makeStore();
  store.seedDemo();
  const count = store.state.subscriptions.length;
  store.seedDemo();
  assert.equal(store.state.subscriptions.length, count);
  assert.ok(count > 0);
});

test('export/import переносит подписки', () => {
  const store = makeStore();
  store.add({ name: 'Переносимая', price: 300, startDate: '2026-02-01' });
  const json = store.exportJSON();

  const other = makeStore();
  const imported = other.importJSON(json);
  assert.equal(imported, 1);
  assert.equal(other.state.subscriptions[0].name, 'Переносимая');
});

test('reset очищает базу', () => {
  const store = makeStore();
  store.seedDemo();
  store.reset();
  assert.equal(store.state.subscriptions.length, 0);
});

test('старые данные получают валюту и курсы при чтении', () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      settings: { currency: 'USD' },
      subscriptions: [
        { id: 'old', name: 'Old', price: 10, startDate: '2026-01-01' },
      ],
    }),
  );

  const store = new Store({ storage });
  assert.equal(store.state.subscriptions[0].currency, 'USD');
  assert.equal(store.state.settings.rateRefresh, 'daily');
  assert.ok(store.state.rates.values.RUB > 0);
});

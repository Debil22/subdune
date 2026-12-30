import test from 'node:test';
import assert from 'node:assert/strict';

import { notificationId } from '../js/platform/notifications.js';

test('notificationId стабилен и помещается в int32', () => {
  const id = notificationId('sub-1:renewal:2026-12-01');
  assert.equal(id, notificationId('sub-1:renewal:2026-12-01'));
  assert.equal(Number.isInteger(id), true);
  assert.ok(id >= 1 && id <= 2147483647);
});

test('разные напоминания получают разные id', () => {
  const ids = new Set(
    [
      'sub-1:renewal:2026-12-01',
      'sub-1:trial:2026-12-01',
      'sub-2:renewal:2026-12-01',
      'sub-2:renewal:2027-01-01',
    ].map(notificationId),
  );
  assert.equal(ids.size, 4);
});

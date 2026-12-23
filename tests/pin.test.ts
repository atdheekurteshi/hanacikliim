import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinCredential, recordFailedAttempt, verifyPin } from '../src/utils/pin';
import { loadSettings, migratePlainTextPin } from '../src/utils/storage';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v)
  }
});
beforeEach(() => store.clear());

test('only the right PIN is accepted, and equal PINs hash differently', async () => {
  const a = await createPinCredential('0427');
  const b = await createPinCredential('0427');
  assert.equal(await verifyPin('0427', a), true);
  assert.equal(await verifyPin('0428', a), false);
  assert.notEqual(a.pinHash, b.pinHash);
  assert.equal(await verifyPin('', {}), false);
});

test('a plain text PIN from an older version is replaced and still works', async () => {
  store.set('hena_settings', JSON.stringify({ username: 'Ana', isPinEnabled: true, pinCode: '0427', 'water_ml_2026-12-01': 500 }));
  await migratePlainTextPin();
  assert.doesNotMatch(store.get('hena_settings')!, /pinCode|"0427"/);
  const settings = loadSettings();
  assert.equal(settings.username, 'Ana');
  assert.equal(settings['water_ml_2026-12-01'], 500);
  assert.equal(settings.isPinEnabled, true);
  assert.equal(await verifyPin('0427', settings), true);
});

test('a leftover PIN is removed when the lock is off', async () => {
  store.set('hena_settings', JSON.stringify({ isPinEnabled: false, pinCode: '12' }));
  const settings = await migratePlainTextPin();
  assert.equal(settings.pinHash, undefined);
  assert.doesNotMatch(store.get('hena_settings')!, /pinCode/);
});

test('repeated wrong PINs make the user wait longer each time', () => {
  let attempts = { failed: 0, lockedUntil: 0 };
  const waits = [];
  for (let i = 0; i < 14; i++) {
    attempts = recordFailedAttempt(attempts, 0);
    waits.push(attempts.lockedUntil / 1000);
  }
  assert.deepEqual(waits.slice(0, 7), [0, 0, 0, 0, 30, 60, 120]);
  assert.equal(waits[13], 3600);
});

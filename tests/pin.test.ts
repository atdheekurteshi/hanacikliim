import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPin, isPlainTextPin, recordWrongPin, verifyPin } from '../src/utils/pin';
import { createHenaStorage, DEFAULT_SETTINGS } from '../src/utils/storage';

test('only the right PIN is accepted, and equal PINs hash differently', async () => {
  const hash = await hashPin('0427');
  assert.equal(isPlainTextPin(hash), false);
  assert.equal(await verifyPin('0427', hash), true);
  assert.equal(await verifyPin('0428', hash), false);
  assert.equal(await verifyPin('0427', ''), false);
  assert.notEqual(hash, await hashPin('0427'));
});

test('a PIN saved by an earlier version still opens the app', async () => {
  assert.equal(isPlainTextPin('0427'), true);
  assert.equal(await verifyPin('0427', '0427'), true);
  assert.equal(await verifyPin('0428', '0427'), false);
});

test('settings accept a hashed PIN and refuse a damaged one', async () => {
  const data = new Map<string, string>();
  const store = createHenaStorage({ getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  const pinCode = await hashPin('0427');
  store.saveSettings({ ...DEFAULT_SETTINGS, isPinEnabled: true, pinCode });
  assert.equal(store.loadSettings().pinCode, pinCode);
  assert.throws(() => store.saveSettings({ ...DEFAULT_SETTINGS, isPinEnabled: true, pinCode: pinCode.slice(0, -1) }));
});

test('repeated wrong PINs make the user wait longer each time', () => {
  let attempts = { failed: 0, waitUntil: 0 };
  const waits = [];
  for (let i = 0; i < 14; i++) {
    attempts = recordWrongPin(attempts, 0);
    waits.push(attempts.waitUntil / 1000);
  }
  assert.deepEqual(waits.slice(0, 7), [0, 0, 0, 0, 30, 60, 120]);
  assert.equal(waits[13], 3600);
});

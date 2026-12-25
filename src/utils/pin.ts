import { STORAGE_KEYS } from './storage';

/**
 * Settings keep the PIN in `pinCode` as a salted PBKDF2 hash: "pbkdf2:<salt>:<hash>".
 * Earlier versions stored the 4 digits themselves; `secureStoredPin` converts those.
 *
 * A 4-digit PIN has just 10,000 possibilities, so this keeps the PIN itself from being
 * read (people reuse them), but it does not protect the diary from someone who can
 * already read the browser's storage.
 */
const ITERATIONS = 210_000;

const FREE_ATTEMPTS = 5;
const FIRST_WAIT_MS = 30_000;
const MAX_WAIT_MS = 60 * 60_000;

const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], b => parseInt(b, 16));

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    key,
    256
  );
  return toHex(new Uint8Array(bits));
}

export const isPlainTextPin = (stored: string) => /^\d{1,4}$/.test(stored);

export async function hashPin(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:${toHex(salt)}:${await derive(pin, salt)}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (isPlainTextPin(stored)) return pin === stored;
  const [scheme, salt, hash] = stored.split(':');
  return scheme === 'pbkdf2' && Boolean(hash) && (await derive(pin, fromHex(salt))) === hash;
}

export interface PinAttempts {
  failed: number;
  waitUntil: number; // epoch ms
}

/** From the 5th wrong PIN in a row, each one doubles the wait: 30 s, 1 min, 2 min... up to 1 hour. */
export function recordWrongPin({ failed }: PinAttempts, now = Date.now()): PinAttempts {
  const total = failed + 1;
  if (total < FREE_ATTEMPTS) return { failed: total, waitUntil: 0 };
  return { failed: total, waitUntil: now + Math.min(FIRST_WAIT_MS * 2 ** (total - FREE_ATTEMPTS), MAX_WAIT_MS) };
}

export function loadPinAttempts(): PinAttempts {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.PIN_ATTEMPTS) ?? '');
    if (Number.isInteger(saved.failed) && Number.isFinite(saved.waitUntil)) return saved;
  } catch {
    // Nothing saved, or not readable
  }
  return { failed: 0, waitUntil: 0 };
}

export function savePinAttempts(attempts: PinAttempts): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PIN_ATTEMPTS, JSON.stringify(attempts));
  } catch {
    // The lock screen still counts attempts in memory
  }
}

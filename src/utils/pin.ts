import type { AppSettings } from '../types';

/**
 * The PIN is stored only as a salted PBKDF2 hash. A 4-digit PIN has just 10,000
 * possibilities, so this keeps the PIN itself from being read (people reuse them),
 * but it does not protect the diary from someone who can read the browser's storage.
 */
const ITERATIONS = 210_000;

const FREE_ATTEMPTS = 5;
const FIRST_LOCKOUT_MS = 30_000;
const MAX_LOCKOUT_MS = 60 * 60_000;

export type PinCredential = Pick<AppSettings, 'pinHash' | 'pinSalt'>;

export interface PinAttempts {
  failed: number;
  lockedUntil: number; // epoch ms
}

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

export async function createPinCredential(pin: string): Promise<PinCredential> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { pinHash: await derive(pin, salt), pinSalt: toHex(salt) };
}

export async function verifyPin(pin: string, { pinHash, pinSalt }: PinCredential): Promise<boolean> {
  if (!pinHash || !pinSalt) return false;
  return (await derive(pin, fromHex(pinSalt))) === pinHash;
}

/** From the 5th wrong PIN in a row, each one doubles the wait: 30 s, 1 min, 2 min... up to 1 hour. */
export function recordFailedAttempt(attempts: PinAttempts, now = Date.now()): PinAttempts {
  const failed = attempts.failed + 1;
  if (failed < FREE_ATTEMPTS) return { failed, lockedUntil: 0 };
  const wait = Math.min(FIRST_LOCKOUT_MS * 2 ** (failed - FREE_ATTEMPTS), MAX_LOCKOUT_MS);
  return { failed, lockedUntil: now + wait };
}

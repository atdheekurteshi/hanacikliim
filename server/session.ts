import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Anonymous session tokens: `<random id>.<expiry in seconds>.<signature>`.
 *
 * Hëna has no user accounts, so a token does not prove who somebody is. It gives
 * each install a random id that usage limits can be counted against, and it lets
 * the server refuse calls that did not come through /api/session.
 */
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createSessionToken(secret: string, nowMs = Date.now()): string {
  const id = randomBytes(16).toString('base64url');
  const expiresAt = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  const payload = `${id}.${expiresAt}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the session id, or null if the token is malformed, forged or expired. */
export function verifySessionToken(token: string, secret: string, nowMs = Date.now()): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [id, expiresAt, signature] = parts;

  const expected = Buffer.from(sign(`${id}.${expiresAt}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  return Number(expiresAt) * 1000 > nowMs ? id : null;
}

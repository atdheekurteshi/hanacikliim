import type { NextFunction, Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { createSessionToken, verifySessionToken } from './session';

export interface Limits {
  /** New sessions one network address may create per hour. */
  sessionsPerIpPerHour: number;
  /** AI requests one session may make per minute. */
  perSessionPerMinute: number;
  /** AI requests one session may make per day. */
  perSessionPerDay: number;
  /** Voice and image requests (the expensive ones) one session may make per day. */
  mediaPerSessionPerDay: number;
  /** AI requests one network address may make per day, across all its sessions. */
  perIpPerDay: number;
  /** AI requests the whole server will make per day. This is what caps the Gemini bill. */
  totalPerDay: number;
  /** Voice and image requests the whole server will make per day. */
  totalMediaPerDay: number;
}

export const DEFAULT_LIMITS: Limits = {
  sessionsPerIpPerHour: 30,
  perSessionPerMinute: 10,
  perSessionPerDay: 60,
  mediaPerSessionPerDay: 15,
  perIpPerDay: 300,
  totalPerDay: 2000,
  totalMediaPerDay: 200
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const TOO_FAST = 'Po dërgoni shumë kërkesa. Ju lutemi prisni pak dhe provoni përsëri.';
const DAILY_LIMIT = 'Keni arritur kufirin ditor të Hëna AI. Provoni përsëri nesër.';
const BUSY = 'Hëna AI ka arritur kapacitetin për sot. Provoni përsëri nesër.';

const byIp = (req: Request) => ipKeyGenerator(req.ip ?? 'unknown');
const bySession = (_req: Request, res: Response) => res.locals.sessionId as string;
const everyone = () => 'all';

type KeyGenerator = (req: Request, res: Response) => string;

function limiter(windowMs: number, limit: number, keyGenerator: KeyGenerator, error: string, status = 429) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    statusCode: status,
    message: { error },
    standardHeaders: 'draft-7',
    legacyHeaders: false
  });
}

export function createProtection(secret: string, limits: Limits) {
  const issueSession = [
    limiter(HOUR, limits.sessionsPerIpPerHour, byIp, TOO_FAST),
    (_req: Request, res: Response) => {
      res.set('Cache-Control', 'no-store').json({ token: createSessionToken(secret) });
    }
  ];

  const requireSession = (req: Request, res: Response, next: NextFunction) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    const sessionId = scheme === 'Bearer' && token ? verifySessionToken(token, secret) : null;
    if (!sessionId) {
      res.status(401).json({ error: 'Sesioni ka skaduar. Provoni përsëri.' });
      return;
    }
    res.locals.sessionId = sessionId;
    next();
  };

  // Narrowest limit first, so that one noisy client is stopped by its own limit
  // before it can use up the shared daily allowance.
  const aiLimits = [
    limiter(MINUTE, limits.perSessionPerMinute, bySession, TOO_FAST),
    limiter(DAY, limits.perSessionPerDay, bySession, DAILY_LIMIT),
    limiter(DAY, limits.perIpPerDay, byIp, DAILY_LIMIT)
  ];
  const mediaLimits = [
    limiter(DAY, limits.mediaPerSessionPerDay, bySession, DAILY_LIMIT),
    limiter(DAY, limits.totalMediaPerDay, everyone, BUSY, 503)
  ];
  // Runs last, after the request has been validated, just before Gemini is called.
  const totalLimit = limiter(DAY, limits.totalPerDay, everyone, BUSY, 503);

  return { issueSession, requireSession, aiLimits, mediaLimits, totalLimit };
}

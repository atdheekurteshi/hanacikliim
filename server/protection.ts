import { randomBytes } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { createSessionToken, verifySessionToken } from './session';

export interface Limits {
  /** New sessions one network address may start per hour. */
  sessionsPerIpPerHour: number;
  /** AI requests one session may make per minute. */
  perSessionPerMinute: number;
  /** AI requests one session may make per day. */
  perSessionPerDay: number;
  /** AI requests one network address may make per day, across all its sessions. */
  perIpPerDay: number;
  /** AI requests the whole server will make per day. This is what caps the Gemini bill. */
  totalPerDay: number;
}

export const DEFAULT_LIMITS: Limits = {
  sessionsPerIpPerHour: 30,
  perSessionPerMinute: 10,
  perSessionPerDay: 60,
  perIpPerDay: 300,
  totalPerDay: 2000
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

function limiter(windowMs: number, limit: number, keyGenerator: KeyGenerator, error: string, statusCode = 429) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    statusCode,
    message: { error },
    standardHeaders: 'draft-7',
    legacyHeaders: false
  });
}

/** Counters are in memory: they reset at restart and are separate for each server instance. */
export function createProtection(secret: string, limits: Limits) {
  const issueSession: RequestHandler[] = [
    limiter(HOUR, limits.sessionsPerIpPerHour, byIp, TOO_FAST),
    (_req, res) => {
      res.set('Cache-Control', 'no-store').json({ token: createSessionToken(secret) });
    }
  ];

  const requireSession: RequestHandler = (req, res, next) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    const sessionId = scheme === 'Bearer' && token ? verifySessionToken(token, secret) : null;
    if (!sessionId) {
      res.status(401).json({ error: 'Sesioni ka skaduar. Provoni përsëri.' });
      return;
    }
    res.locals.sessionId = sessionId;
    next();
  };

  return {
    issueSession,
    // Goes before the request body is read. Narrowest limit first, so that one noisy
    // client is stopped by its own limit.
    callerLimits: [
      requireSession,
      limiter(MINUTE, limits.perSessionPerMinute, bySession, TOO_FAST),
      limiter(DAY, limits.perSessionPerDay, bySession, DAILY_LIMIT),
      limiter(DAY, limits.perIpPerDay, byIp, DAILY_LIMIT)
    ] as RequestHandler[],
    // Goes last, so that refused requests do not use up the shared daily allowance.
    totalLimit: limiter(DAY, limits.totalPerDay, everyone, BUSY, 503) as RequestHandler
  };
}

function wholeNumber(env: NodeJS.ProcessEnv, name: string): number | undefined {
  const raw = env[name];
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return value;
}

export function protectionFromEnv(env: NodeJS.ProcessEnv) {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }
  if (!env.SESSION_SECRET) {
    console.warn('SESSION_SECRET is not set: using a temporary one, so AI sessions end when the server restarts.');
  }
  return {
    trustProxy: wholeNumber(env, 'TRUST_PROXY') ?? 0,
    ...createProtection(env.SESSION_SECRET || createTemporarySecret(), {
      ...DEFAULT_LIMITS,
      totalPerDay: wholeNumber(env, 'AI_DAILY_LIMIT') ?? DEFAULT_LIMITS.totalPerDay
    })
  };
}

const createTemporarySecret = () => randomBytes(32).toString('hex');

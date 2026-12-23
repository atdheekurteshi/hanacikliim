import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { aiPrivacyMiddleware } from '../server/aiPrivacy';
import { createProtection, DEFAULT_LIMITS, protectionFromEnv } from '../server/protection';
import type { Limits } from '../server/protection';
import { createSessionToken, SESSION_TTL_SECONDS } from '../server/session';
import { AI_PATHS } from '../src/utils/aiPrivacy';

const SECRET = 'test-secret-test-secret-test-secret';
const servers: Server[] = [];
after(() => servers.forEach(s => s.close()));

/** The same middleware order as server.ts, with a stand-in for Gemini. */
async function start(limits: Partial<Limits> = {}) {
  const { issueSession, callerLimits, totalLimit } = createProtection(SECRET, { ...DEFAULT_LIMITS, ...limits });
  let calls = 0;
  const app = express();
  app.post('/api/session', ...issueSession);
  app.use('/api/ai', ...callerLimits, ...aiPrivacyMiddleware(() => ({ HENA_AI_ENABLED: 'true', GEMINI_API_KEY: 'x' })), totalLimit);
  app.post('/api/ai/chat', (_req, res) => {
    calls++;
    res.json({ text: 'ok' });
  });
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const newSession = async () => (await (await fetch(`${url}/api/session`, { method: 'POST' })).json()).token as string;
  const ask = async (token?: string, body: unknown = { messages: [{ role: 'user', text: 'Tung' }], userContext: {} }, path = 'chat') =>
    (await fetch(`${url}/api/ai/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hena-Consent': 'true', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body)
    })).status;
  return { url, newSession, ask, calls: () => calls };
}

test('AI endpoints refuse calls without a session', async () => {
  const { ask, calls } = await start();
  for (const path of AI_PATHS) assert.equal(await ask(undefined, {}, path), 401, path);
  assert.equal(calls(), 0);
});

test('forged, tampered and expired sessions are refused, a real one works', async () => {
  const { ask, newSession, calls } = await start();
  const token = await newSession();
  const [id, expiry, signature] = token.split('.');
  const bad = [
    'nonsense',
    createSessionToken('another-secret-another-secret-123'),
    `${id}.${Number(expiry) + 1000}.${signature}`,
    createSessionToken(SECRET, Date.now() - (SESSION_TTL_SECONDS + 1) * 1000)
  ];
  for (const forged of bad) assert.equal(await ask(forged), 401, forged);
  assert.equal(calls(), 0);
  assert.equal(await ask(token), 200);
});

test('one session is limited without affecting another', async () => {
  const { ask, newSession } = await start({ perSessionPerMinute: 2 });
  const [a, b] = [await newSession(), await newSession()];
  assert.deepEqual([await ask(a), await ask(a), await ask(a), await ask(b)], [200, 200, 429, 200]);
});

test('starting new sessions does not get around the limit per address', async () => {
  const { ask, newSession } = await start({ perIpPerDay: 2 });
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push(await ask(await newSession()));
  assert.deepEqual(statuses, [200, 200, 429]);
});

test('starting sessions is limited per address', async () => {
  const { url } = await start({ sessionsPerIpPerHour: 1 });
  const statuses = [];
  for (let i = 0; i < 2; i++) statuses.push((await fetch(`${url}/api/session`, { method: 'POST' })).status);
  assert.deepEqual(statuses, [200, 429]);
});

test('the daily total stops all AI calls, and refused requests do not use it up', async () => {
  const { ask, newSession, calls } = await start({ totalPerDay: 1 });
  assert.equal(await ask(await newSession(), { messages: [] }), 400);
  assert.equal(await ask(await newSession()), 200);
  assert.equal(await ask(await newSession()), 503);
  assert.equal(calls(), 1);
});

test('unusable settings stop the server instead of weakening it', () => {
  assert.throws(() => protectionFromEnv({ SESSION_SECRET: 'short' }), /32 characters/);
  assert.throws(() => protectionFromEnv({ SESSION_SECRET: SECRET, AI_DAILY_LIMIT: 'many' }), /AI_DAILY_LIMIT/);
});

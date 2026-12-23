import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { createApp } from '../server/app';
import type { Limits } from '../server/protection';
import { createSessionToken, SESSION_TTL_SECONDS } from '../server/session';

const SECRET = 'test-secret-test-secret-test-secret';
const servers: Server[] = [];
after(() => servers.forEach(s => s.close()));

async function start(limits: Partial<Limits> = {}, reply: () => string = () => 'ok') {
  const calls: GenerateContentParameters[] = [];
  const app = createApp({
    sessionSecret: SECRET,
    limits,
    generate: async params => {
      calls.push(params);
      return { text: reply() } as GenerateContentResponse;
    }
  });
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const post = (path: string, body: unknown, token?: string) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
  const newSession = async () => (await (await post('/api/session', {})).json()).token as string;
  return { post, newSession, calls };
}

const chat = { messages: [{ role: 'user', text: 'Përshëndetje' }] };
const ENDPOINTS = ['chat', 'daily-insight', 'recommendations', 'tts', 'generate-art', 'analyze-symptoms'];

test('every AI endpoint refuses calls without a session, and never reaches Gemini', async () => {
  const { post, calls } = await start();
  for (const endpoint of ENDPOINTS) {
    assert.equal((await post(`/api/ai/${endpoint}`, {})).status, 401, endpoint);
  }
  assert.equal(calls.length, 0);
});

test('forged, tampered and expired sessions are refused', async () => {
  const { post, newSession, calls } = await start();
  const [id, expiry, signature] = (await newSession()).split('.');
  const bad = [
    'nonsense',
    createSessionToken('another-secret-another-secret-123'),
    `${id}.${Number(expiry) + 1000}.${signature}`,
    createSessionToken(SECRET, Date.now() - (SESSION_TTL_SECONDS + 1) * 1000)
  ];
  for (const token of bad) assert.equal((await post('/api/ai/chat', chat, token)).status, 401, token);
  assert.equal(calls.length, 0);
});

test('a valid session gets an answer', async () => {
  const { post, newSession } = await start();
  const res = await post('/api/ai/chat', chat, await newSession());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { text: 'ok' });
});

test('one session is limited without affecting another', async () => {
  const { post, newSession, calls } = await start({ perSessionPerMinute: 2 });
  const [a, b] = [await newSession(), await newSession()];
  const statuses = [];
  for (const token of [a, a, a, b]) statuses.push((await post('/api/ai/chat', chat, token)).status);
  assert.deepEqual(statuses, [200, 200, 429, 200]);
  assert.equal(calls.length, 3);
});

test('starting new sessions does not get around the limit per address', async () => {
  const { post, newSession } = await start({ perIpPerDay: 2 });
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push((await post('/api/ai/chat', chat, await newSession())).status);
  assert.deepEqual(statuses, [200, 200, 429]);
});

test('creating sessions is limited per address', async () => {
  const { post } = await start({ sessionsPerIpPerHour: 1 });
  assert.equal((await post('/api/session', {})).status, 200);
  assert.equal((await post('/api/session', {})).status, 429);
});

test('the daily total stops all AI calls', async () => {
  const { post, newSession, calls } = await start({ totalPerDay: 1 });
  assert.equal((await post('/api/ai/chat', chat, await newSession())).status, 200);
  assert.equal((await post('/api/ai/chat', chat, await newSession())).status, 503);
  assert.equal(calls.length, 1);
});

test('voice and images have their own lower limit', async () => {
  const { post, newSession } = await start({ mediaPerSessionPerDay: 1 });
  const token = await newSession();
  await post('/api/ai/tts', { text: 'a' }, token);
  assert.equal((await post('/api/ai/generate-art', {}, token)).status, 429);
  assert.equal((await post('/api/ai/chat', chat, token)).status, 200);
});

test('long input is cut before it reaches Gemini', async () => {
  const { post, newSession, calls } = await start();
  const messages = Array.from({ length: 100 }, () => ({ role: 'user', text: 'x'.repeat(10_000) }));
  await post('/api/ai/chat', { messages, imageBase64: 'AAAA', imageMime: 'text/html' }, await newSession());
  const contents = calls[0].contents as { parts: { text: string }[] }[];
  assert.equal(contents.length, 30);
  assert.ok(contents.every(c => c.parts.length === 1 && c.parts[0].text.length === 4000));
});

test('errors do not leak details to the client or the log', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const { post, newSession } = await start({}, () => {
    throw new Error('secret-key and diary text');
  });
  const res = await post('/api/ai/chat', chat, await newSession());
  assert.equal(res.status, 500);
  assert.doesNotMatch(await res.text(), /secret-key/);
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c => c.arguments)), /secret-key|diary/);
});

test('a malformed body is a 400, not a stack trace', async () => {
  const { post, newSession } = await start();
  const res = await post('/api/ai/chat', '{oops', await newSession());
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(await res.json()), ['error']);
});

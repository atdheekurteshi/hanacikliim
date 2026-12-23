import express from 'express';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { GenerateContentParameters } from '@google/genai';
import { createApp } from './server/app';

function numberFromEnv(name: string): number | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a whole number, got "${raw}"`);
  }
  return value;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) {
    if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
    return secret;
  }
  console.warn('SESSION_SECRET is not set: using a temporary one, so sessions end when the server restarts.');
  return randomBytes(32).toString('hex');
}

function generate(params: GenerateContentParameters) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
  return ai.models.generateContent(params);
}

async function startServer() {
  const port = numberFromEnv('PORT') ?? 3000;
  const totalPerDay = numberFromEnv('AI_DAILY_LIMIT');
  const totalMediaPerDay = numberFromEnv('AI_DAILY_MEDIA_LIMIT');

  if (!process.env.GEMINI_API_KEY) {
    console.warn('GEMINI_API_KEY is not set: the Hëna AI features will not work.');
  }

  const app = createApp({
    generate,
    sessionSecret: getSessionSecret(),
    trustProxy: numberFromEnv('TRUST_PROXY') ?? 0,
    limits: {
      ...(totalPerDay !== undefined && { totalPerDay }),
      ...(totalMediaPerDay !== undefined && { totalMediaPerDay })
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    // Vite middleware for development
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Serveri Hëna po funksionon në http://0.0.0.0:${port}`);
  });
}

startServer();

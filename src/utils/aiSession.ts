import { STORAGE_KEYS } from './storage';

async function getSessionToken(forceNew: boolean, signal?: AbortSignal | null): Promise<string | null> {
  const saved = forceNew ? null : localStorage.getItem(STORAGE_KEYS.AI_SESSION);
  if (saved) return saved;

  const response = await fetch('/api/session', { method: 'POST', signal });
  const token = response.ok ? (await response.json().catch(() => null))?.token : null;
  if (typeof token !== 'string') return null; // the AI endpoint will refuse the request
  localStorage.setItem(STORAGE_KEYS.AI_SESSION, token);
  return token;
}

/**
 * `fetch` for the AI endpoints. Adds this browser's anonymous session, starting one on
 * first use, and once more if the server no longer accepts the saved one.
 */
export const fetchWithAiSession: typeof fetch = async (input, init) => {
  const send = async (forceNew: boolean) => {
    const headers = new Headers(init?.headers);
    const token = await getSessionToken(forceNew, init?.signal);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };

  const response = await send(false);
  return response.status === 401 ? send(true) : response;
};

const SESSION_KEY = 'hena_ai_session';

async function getSessionToken(forceNew: boolean): Promise<string> {
  const saved = forceNew ? null : localStorage.getItem(SESSION_KEY);
  if (saved) return saved;

  const res = await fetch('/api/session', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  localStorage.setItem(SESSION_KEY, data.token);
  return data.token;
}

/**
 * Calls a Hëna AI endpoint with this device's anonymous session, starting one on
 * first use and once more if the server no longer accepts the saved one.
 */
export async function postToAi(path: string, body: unknown): Promise<Response> {
  const send = async (forceNew: boolean) =>
    fetch(`/api/ai/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await getSessionToken(forceNew)}`
      },
      body: JSON.stringify(body)
    });

  const res = await send(false);
  return res.status === 401 ? send(true) : res;
}

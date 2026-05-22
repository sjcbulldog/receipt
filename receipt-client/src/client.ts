import { API_URL } from './config';

export async function post(path: string, body: object): Promise<unknown> {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const msg = (data['message'] as string) ?? `HTTP ${response.status}`;
    throw new Error(msg);
  }
  return data;
}

export async function get(path: string, apiKey?: string): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (apiKey) headers['x-api-key'] = apiKey;

  const response = await fetch(`${API_URL}${path}`, { headers });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const msg = (data['message'] as string) ?? `HTTP ${response.status}`;
    throw new Error(msg);
  }
  return data;
}

// One place for API calls. Point NEXT_PUBLIC_API_BASE at your NestJS server
// later and keep the same request/response shapes.
const BASE = process.env.NEXT_PUBLIC_API_BASE || '';

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Something went wrong. Try again.' }));
  if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

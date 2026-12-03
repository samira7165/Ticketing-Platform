// Fetch helpers for the admin modules (music library, games). The admin session cookie goes along automatically.
const BASE = process.env.NEXT_PUBLIC_API_BASE || '';

export async function adminApi<T>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(`${BASE}/api/admin${path}`, {
    method: opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    cache: 'no-store',
  });
  if (res.status === 401) {
    location.reload(); // session expired: the page shows the login form again
    throw new Error('Please log in again.');
  }
  const data = await res.json().catch(() => ({ ok: false, error: 'Something went wrong. Try again.' }));
  if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

/** Multipart upload with progress (fetch can't report upload progress). */
export function adminUpload<T>(path: string, form: FormData, onProgress: (share: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/api/admin${path}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status === 401) { location.reload(); return reject(new Error('Please log in again.')); }
      let data: { ok?: boolean; error?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 400 || data.ok === false) reject(new Error(data.error || 'Upload failed. Try again.'));
      else resolve(data as T);
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(form);
  });
}

export const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
export const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}${s % 1 ? `.${Math.round((s % 1) * 10)}` : ''}`;

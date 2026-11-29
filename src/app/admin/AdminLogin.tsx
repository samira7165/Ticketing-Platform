'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export function AdminLogin({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/admin/login', { password });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={login} className="card" style={{ maxWidth: 420, margin: '40px auto 0', padding: 28, display: 'grid', gap: 18 }}>
      <div>
        <p className="eyebrow" style={{ color: 'var(--muted-2)' }}>Organisers only</p>
        <h1 className="display" style={{ fontSize: 34, marginTop: 8 }}>Admin login</h1>
      </div>
      {!enabled && (
        <p className="error">Admin is turned off. Add <code>ADMIN_PASSWORD=…</code> to <code>.env.local</code> and restart the server.</p>
      )}
      <label className="field">
        Password
        <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!enabled} autoFocus />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-gp" type="submit" disabled={!enabled || busy || !password}>{busy ? 'Checking…' : 'Log in'}</button>
    </form>
  );
}

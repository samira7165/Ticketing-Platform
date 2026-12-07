'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { adminRoles, type AdminAccount, type AdminRole } from '@/lib/admin-roles';
import { adminApi } from './adminFetch';

type AccountsResponse = { accounts: AdminAccount[] };

function Roles({ value, onChange }: { value: AdminRole; onChange: (role: AdminRole) => void }) {
  return (
    <label className="field">
      Role
      <select className="input" value={value} onChange={(event) => onChange(event.target.value as AdminRole)}>
        {Object.entries(adminRoles).map(([role, item]) => <option key={role} value={role}>{item.label}</option>)}
      </select>
      <small>{adminRoles[value].description}</small>
    </label>
  );
}

function EditAccount({ account, onSave }: { account: AdminAccount; onSave: (response: AccountsResponse, username: string) => void }) {
  const [role, setRole] = useState(account.role);
  const [enabled, setEnabled] = useState(account.enabled);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changed = role !== account.role || enabled !== account.enabled || Boolean(password);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await adminApi<AccountsResponse>('/accounts', {
        method: 'PATCH',
        body: { username: account.username, role, enabled, ...(password ? { password } : {}) },
      });
      setPassword('');
      onSave(response, account.username);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={save} style={{ display: 'grid', gap: 14, padding: 20 }}>
      <h3 style={{ margin: 0 }}>{account.username}</h3>
      <Roles value={role} onChange={setRole} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Enabled
      </label>
      <label className="field">
        New password (optional)
        <input className="input" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-ghost" disabled={!changed || busy}>Save account</button>
    </form>
  );
}

export function AdminAccounts({ username, setup }: { username: string; setup: boolean }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null);
  const [newName, setNewName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('operations');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    adminApi<AccountsResponse>('/accounts')
      .then((data) => { if (active) setAccounts(data.accounts); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, []);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await adminApi<AccountsResponse>('/accounts', { body: { username: newName, password, role: setup ? 'owner' : role } });
      setAccounts(response.accounts);
      setNewName('');
      setPassword('');
      setNotice('Account created.');
      if (setup) router.refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ display: 'grid', gap: 20 }}>
      <form className="card" onSubmit={add} style={{ display: 'grid', gap: 14, padding: 20, maxWidth: 520 }}>
        <h2 className="display" style={{ margin: 0 }}>{setup ? 'Create the first owner' : 'Add an administrator'}</h2>
        {setup && <p style={{ margin: 0 }}>After you create this account, sign in with its username and password.</p>}
        <label className="field">
          Username
          <input className="input" autoComplete="off" value={newName} onChange={(event) => setNewName(event.target.value)} minLength={3} maxLength={40} required />
        </label>
        {!setup && <Roles value={role} onChange={setRole} />}
        <label className="field">
          Password (12 characters minimum)
          <input className="input" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <button type="submit" className="btn btn-gp" disabled={busy}>Create account</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {accounts === null && !error && <p role="status">Loading accounts…</p>}
      <div className="grid-auto">
        {accounts?.map((account) => (
          <EditAccount
            key={account.username}
            account={account}
            onSave={(response, savedUsername) => {
              setAccounts(response.accounts);
              setNotice('Account updated.');
              if (savedUsername === username) router.refresh();
            }}
          />
        ))}
      </div>
    </section>
  );
}

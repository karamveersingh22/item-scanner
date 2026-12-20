'use client';

import { useEffect, useState } from 'react';
type Account = { username: string; role: 'OWNER' | 'CLIENT' | 'EMPLOYEE'; status: string };
export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CLIENT' | 'EMPLOYEE'>('CLIENT');
  const [resetUser, setResetUser] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch('/api/admin/users'); const json = await response.json();
    if (response.ok && json.success) setAccounts(json.data as Account[]); else setError(json.error || 'Could not load accounts.');
  }
  useEffect(() => { void load(); }, []);
  async function submit(method: 'POST' | 'PATCH', body: Record<string, string>) {
    setBusy(true); setError(''); setMessage('');
    try { const response = await fetch('/api/admin/users', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const json = await response.json(); if (!response.ok || !json.success) throw new Error(json.error || 'Request failed.'); setMessage(method === 'POST' ? `Created ${body.role.toLowerCase()} account ${body.username}.` : `Reset password for ${body.username}.`); setPassword(''); setResetPassword(''); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); } finally { setBusy(false); }
  }
  return <section className="space-y-6"><header><h1 className="text-2xl font-bold">Account management</h1><p className="mt-2 text-sm text-white/60">Only you can create client or employee logins and reset their passwords.</p></header>
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={e => { e.preventDefault(); void submit('POST', { username, password, role }); }} className="space-y-4 rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-5"><h2 className="font-bold">Create account</h2><input required value={username} onChange={e => setUsername(e.target.value)} placeholder="Username" className="w-full rounded-lg border border-white/10 bg-[#0D0D1A] p-3" /><input required type="password" minLength={10} value={password} onChange={e => setPassword(e.target.value)} placeholder="Temporary password (10+ characters)" className="w-full rounded-lg border border-white/10 bg-[#0D0D1A] p-3" /><select value={role} onChange={e => setRole(e.target.value as 'CLIENT' | 'EMPLOYEE')} className="w-full rounded-lg border border-white/10 bg-[#0D0D1A] p-3"><option value="CLIENT">Client uploader</option><option value="EMPLOYEE">Employee app login</option></select><button disabled={busy} className="rounded-lg bg-orange-500 px-4 py-2 font-semibold disabled:opacity-50">Create account</button></form>
      <form onSubmit={e => { e.preventDefault(); void submit('PATCH', { username: resetUser, password: resetPassword }); }} className="space-y-4 rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-5"><h2 className="font-bold">Reset password</h2><select required value={resetUser} onChange={e => setResetUser(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#0D0D1A] p-3"><option value="">Choose account</option>{accounts.filter(a => a.role !== 'OWNER').map(a => <option key={a.username} value={a.username}>{a.username} ({a.role})</option>)}</select><input required type="password" minLength={10} value={resetPassword} onChange={e => setResetPassword(e.target.value)} placeholder="New password (10+ characters)" className="w-full rounded-lg border border-white/10 bg-[#0D0D1A] p-3" /><button disabled={busy || !resetUser} className="rounded-lg bg-orange-500 px-4 py-2 font-semibold disabled:opacity-50">Reset password</button></form>
    </div>{message && <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}{error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    <div className="rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-5"><h2 className="mb-3 font-bold">Accounts</h2><ul className="divide-y divide-white/10">{accounts.map(a => <li key={a.username} className="flex justify-between py-3 text-sm"><span>{a.username}</span><span className="text-white/50">{a.role} · {a.status}</span></li>)}</ul></div>
  </section>;
}

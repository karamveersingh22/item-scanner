'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function AdminDashboardPage() {
  const [company, setCompany] = useState<{ item_count: number; last_sync_at: string | null } | null>(null);
  useEffect(() => { fetch('/api/auth/me').then(r => r.json()).then(j => { if (j.success) setCompany(j.data.company); }).catch(() => {}); }, []);
  return <section className="space-y-6">
    <header><h1 className="text-2xl font-bold">ItemScanner dashboard</h1><p className="mt-2 text-sm text-white/60">One shared catalog is used by all signed-in employee phones.</p></header>
    <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-6"><p className="text-sm text-white/50">Published items</p><p className="mt-2 text-3xl font-bold">{company?.item_count ?? '—'}</p></div><div className="rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-6"><p className="text-sm text-white/50">Last publication</p><p className="mt-2 text-lg font-semibold">{company?.last_sync_at ? new Date(company.last_sync_at).toLocaleString() : 'No workbook published yet'}</p></div></div>
    <Link href="/admin/upload" className="inline-flex rounded-xl bg-gradient-to-r from-[#FF8C00] to-[#E53935] px-5 py-3 font-bold">Upload workbook and publish</Link>
    <p className="text-xs text-white/40">Render Free may sleep while idle, so the first request can take longer while the backend wakes.</p>
  </section>;
}

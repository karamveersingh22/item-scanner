'use client';

import { useState } from 'react';

type Preview = { preview_id: string; filename: string; item_count: number; duplicate_count: number; sample_rows: Record<string, unknown>[] };
export default function CatalogUploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function createPreview() {
    if (!file) return;
    setBusy(true); setError(''); setMessage(''); setPreview(null);
    try {
      const form = new FormData(); form.append('file', file);
      const response = await fetch('/api/catalog/preview', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Preview failed.');
      setPreview(result.data as Preview);
      setMessage(`${result.data.item_count} rows passed validation. Review the sample below, then publish.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not preview workbook.'); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!preview) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/catalog/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preview_id: preview.preview_id }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Publish failed.');
      setMessage(result.data.message); setPreview(null); setFile(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not publish workbook.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-6">
    <div><h1 className="text-2xl font-bold">Upload item workbook</h1><p className="mt-2 text-sm text-white/60">Choose an .xlsx file, review the parsed rows, then publish the shared catalog.</p></div>
    <div className="rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-6 space-y-4">
      <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { setFile(e.target.files?.[0] || null); setPreview(null); setError(''); }} className="block w-full text-sm text-white/70 file:mr-4 file:rounded-lg file:border-0 file:bg-orange-500 file:px-4 file:py-2 file:font-semibold file:text-white" />
      <button disabled={!file || busy} onClick={createPreview} className="rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-bold disabled:opacity-50">{busy ? 'Working…' : 'Check workbook'}</button>
      {message && <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
      {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    </div>
    {preview && <div className="rounded-2xl border border-[#2A2A4A] bg-[#14142B] p-6 space-y-4">
      <div><h2 className="text-lg font-bold">Preview: {preview.filename}</h2><p className="text-sm text-white/60">{preview.item_count} item rows · duplicate codes: {preview.duplicate_count} · preview expires in 24 hours</p></div>
      <div className="overflow-auto rounded-lg border border-white/10"><table className="min-w-full text-left text-xs"><thead className="bg-white/5"><tr>{Object.keys(preview.sample_rows[0] || {}).map(key => <th key={key} className="px-3 py-2">{key}</th>)}</tr></thead><tbody>{preview.sample_rows.map((row, i) => <tr key={i} className="border-t border-white/5">{Object.keys(preview.sample_rows[0] || {}).map(key => <td key={key} className="max-w-56 truncate px-3 py-2">{String(row[key] ?? '')}</td>)}</tr>)}</tbody></table></div>
      <button disabled={busy} onClick={publish} className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold disabled:opacity-50">Publish catalog</button>
      <p className="text-xs text-white/45">The currently published catalog remains available until this publish succeeds.</p>
    </div>}
  </section>;
}

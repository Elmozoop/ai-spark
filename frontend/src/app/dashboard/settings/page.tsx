'use client';

import { useState } from 'react';
import ErrorNotice from '@/components/dashboard/ErrorNotice';
import { useLanguage } from '@/components/LanguageContext';
import { API_URL, request, useApi, type Health, type Stats } from '@/lib/api';

const CARD = 'rounded-2xl border border-stone-200 bg-surface p-6 shadow-sm';
const BUTTON = 'rounded-lg border px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40';

export default function SettingsPage() {
  const { language, setLanguage } = useLanguage();
  const { data: health, error, reload } = useApi<Health>('/api/health');
  const { data: stats, reload: reloadStats } = useApi<Stats>('/api/stats');
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const clearHistory = async () => {
    setConfirming(false);
    try {
      const { deleted } = await request<{ deleted: number }>('/api/scans', { method: 'DELETE' });
      setMessage(`Deleted ${deleted} ${deleted === 1 ? 'record' : 'records'}.`);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'The history could not be deleted.');
    }
    reloadStats();
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-stone-900">Settings</h1>
      <section className={CARD}>
        <h2 className="mb-4 font-bold text-stone-800">Verification server</h2>
        {error ? <ErrorNotice message={error} onRetry={reload} /> : (
          <dl className="space-y-2 text-sm">
            {[
              ['Address', API_URL],
              ['Status', health ? `Online, version ${health.version}` : 'Checking…'],
              ['Text recognition', health ? (health.ocr ? 'Available' : 'Not installed, so text checks are skipped') : 'Checking…'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4"><dt className="text-stone-500">{label}</dt><dd className="break-all text-right font-medium text-stone-800">{value}</dd></div>
            ))}
          </dl>
        )}
      </section>
      <section className={CARD}>
        <h2 className="mb-1 font-bold text-stone-800">Language</h2>
        <p className="mb-4 text-sm text-stone-500">Applies to the home page. The dashboard is in English.</p>
        <div className="flex gap-2">
          {([['en', 'English'], ['hi', 'हिन्दी']] as const).map(([id, label]) => (
            <button key={id} aria-pressed={language === id} onClick={() => setLanguage(id)} className={`${BUTTON} ${language === id ? 'border-orange-200 bg-orange-100 text-orange-800' : 'border-stone-200 text-stone-600 hover:bg-stone-50'}`}>{label}</button>
          ))}
        </div>
      </section>
      <section className={CARD}>
        <h2 className="mb-1 font-bold text-stone-800">Scan history</h2>
        <p className="mb-4 text-sm text-stone-500">{stats ? `${stats.total} saved ${stats.total === 1 ? 'record' : 'records'}. ` : ''}Records hold outcomes only, with no images or personal details.</p>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-stone-800">Delete all records? This cannot be undone.</span>
            <button onClick={clearHistory} className={`${BUTTON} border-transparent bg-[#b91c1c] text-white hover:bg-[#991b1b]`}>Delete all</button>
            <button onClick={() => setConfirming(false)} className={`${BUTTON} border-stone-200 text-stone-600 hover:bg-stone-50`}>Keep them</button>
          </div>
        ) : (
          <button disabled={!stats?.total} onClick={() => { setMessage(null); setConfirming(true); }} className={`${BUTTON} border-red-200 text-red-700 hover:bg-red-50`}>Delete history</button>
        )}
        {message && <p role="status" className="mt-3 text-sm text-stone-600">{message}</p>}
      </section>
    </div>
  );
}

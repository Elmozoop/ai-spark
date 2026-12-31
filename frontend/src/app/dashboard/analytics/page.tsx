'use client';

import Link from 'next/link';
import { Activity, AlertTriangle, PieChart, ShieldCheck, Zap } from 'lucide-react';
import ErrorNotice from '@/components/dashboard/ErrorNotice';
import { useApi, type Stats } from '@/lib/api';
import { SIGNAL_LABELS, VERDICTS, VERDICT_ORDER, formatSeconds, percent } from '@/lib/display';

const CARD = 'rounded-2xl border border-stone-200 bg-surface p-6 shadow-sm';

export default function AnalyticsPage() {
  const { data: stats, error, reload } = useApi<Stats>('/api/stats');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-stone-900">Risk analytics</h1>
        <p className="text-sm text-stone-500">Calculated from the scan history on this server.</p>
      </div>
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!error && !stats && <p role="status" className="text-sm text-stone-500">Loading…</p>}
      {stats?.total === 0 && (
        <div className={`${CARD} py-12 text-center`}>
          <PieChart className="mx-auto mb-3 h-8 w-8 text-stone-300" />
          <p className="font-semibold text-stone-800">There is nothing to analyse yet</p>
          <Link href="/dashboard" className="mt-2 inline-block text-sm font-semibold text-orange-700 underline underline-offset-4">Scan a document</Link>
        </div>
      )}
      {stats && stats.total > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Genuine', value: `${percent(stats.verdicts.genuine, stats.total)}%`, icon: ShieldCheck },
              { label: 'Flagged', value: `${percent(stats.verdicts.suspicious + stats.verdicts.forged, stats.total)}%`, icon: AlertTriangle },
              { label: 'Average risk score', value: stats.average_score, icon: Activity },
              { label: 'Average scan time', value: formatSeconds(stats.average_duration_ms), icon: Zap },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-stone-200 bg-surface p-5 shadow-sm">
                <Icon className="mb-4 h-5 w-5 text-orange-500" />
                <p className="mb-1 text-3xl font-black tabular-nums text-stone-900">{value}</p>
                <p className="text-xs font-medium text-stone-500">{label}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className={CARD}>
              <h2 className="mb-5 text-sm font-bold text-stone-800">Verdicts across {stats.total} {stats.total === 1 ? 'scan' : 'scans'}</h2>
              <div className="mb-5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-stone-100">
                {VERDICT_ORDER.map((v) => <div key={v} className={VERDICTS[v].bar} style={{ width: `${(stats.verdicts[v] / stats.total) * 100}%` }} />)}
              </div>
              <dl className="space-y-3">
                {VERDICT_ORDER.map((v) => (
                  <div key={v} className="flex items-center gap-3 text-sm">
                    <span className={`h-2.5 w-2.5 rounded-full ${VERDICTS[v].bar}`} />
                    <dt className="flex-1 text-stone-700">{VERDICTS[v].label}</dt>
                    <dd className="font-semibold tabular-nums text-stone-900">{stats.verdicts[v]} <span className="font-normal text-stone-500">({percent(stats.verdicts[v], stats.total)}%)</span></dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className={CARD}>
              <h2 className="mb-5 text-sm font-bold text-stone-800">How often each check finds a problem</h2>
              <div className="space-y-5">
                {Object.entries(stats.signals).map(([id, signal]) => (
                  <div key={id}>
                    <div className="mb-2 flex justify-between gap-4 text-sm">
                      <span className="font-medium text-stone-800">{SIGNAL_LABELS[id] ?? id}</span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-stone-500">{signal.ran ? `${signal.flagged} of ${signal.ran} runs` : 'Has not run'}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${percent(signal.flagged, signal.ran)}%` }} /></div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

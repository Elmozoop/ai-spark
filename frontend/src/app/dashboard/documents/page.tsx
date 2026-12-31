'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Clock, FileText } from 'lucide-react';
import ErrorNotice from '@/components/dashboard/ErrorNotice';
import { useApi, type DocType, type ScanRecord, type Verdict } from '@/lib/api';
import { DOC_LABELS, VERDICTS, VERDICT_ORDER, formatDate } from '@/lib/display';

const PAGE_SIZE = 20;
const SELECT = 'rounded-xl border border-stone-200 bg-surface px-3 py-2.5 text-sm text-stone-700 shadow-sm';
const PAGER = 'rounded-lg border border-stone-200 bg-surface px-3 py-1.5 font-medium hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40';

export default function DocumentsPage() {
  const [verdict, setVerdict] = useState<Verdict | ''>('');
  const [docType, setDocType] = useState<DocType | ''>('');
  const [page, setPage] = useState(0);
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
  if (verdict) query.set('verdict', verdict);
  if (docType) query.set('doc_type', docType);
  const { data, error, reload } = useApi<{ total: number; items: ScanRecord[] }>(`/api/scans?${query}`);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-stone-900">Scan history</h1>
          <p className="text-sm text-stone-500">Every document checked by this server.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select aria-label="Filter by verdict" value={verdict} onChange={(e) => { setVerdict(e.target.value as Verdict | ''); setPage(0); }} className={SELECT}>
            <option value="">All verdicts</option>
            {VERDICT_ORDER.map((v) => <option key={v} value={v}>{VERDICTS[v].label}</option>)}
          </select>
          <select aria-label="Filter by document type" value={docType} onChange={(e) => { setDocType(e.target.value as DocType | ''); setPage(0); }} className={SELECT}>
            <option value="">All types</option>
            {Object.entries(DOC_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} />}

      {!error && (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-sm">
          {!data && <p role="status" className="p-10 text-center text-sm text-stone-500">Loading…</p>}
          {data?.items.length === 0 && (
            <div className="p-12 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-stone-300" />
              <p className="font-semibold text-stone-800">{verdict || docType ? 'No scans match these filters' : 'No documents scanned yet'}</p>
              {!verdict && !docType && <Link href="/dashboard" className="mt-2 inline-block text-sm font-semibold text-orange-700 underline underline-offset-4">Scan your first document</Link>}
            </div>
          )}
          <ul className="divide-y divide-stone-100">
            {data?.items.map((scan) => {
              const config = VERDICTS[scan.verdict];
              const Icon = config.icon;
              return (
                <li key={scan.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 hover:bg-stone-50">
                  <div>
                    <p className="text-sm font-medium text-stone-900">{DOC_LABELS[scan.doc_type]} <span className="ml-1 font-mono text-xs text-stone-500">#{scan.id.slice(0, 6)}</span></p>
                    <p className="text-xs text-stone-500">{formatDate(scan.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm tabular-nums text-stone-500">Risk <b className={config.text}>{scan.score}</b>/100</span>
                    <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${config.badge}`}><Icon className="h-3.5 w-3.5" /> {config.label}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-stone-600">
          <button className={PAGER} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} of {pages}</span>
          <button className={PAGER} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      <p className="flex items-center gap-2 text-xs text-stone-500">
        <Clock className="h-3.5 w-3.5 flex-shrink-0" /> Only outcomes are saved. Images, file names, names and ID numbers are never stored.
      </p>
    </div>
  );
}

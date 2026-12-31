'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, FileText } from 'lucide-react';
import ErrorNotice from '@/components/dashboard/ErrorNotice';
import ReviewDecision from '@/components/dashboard/ReviewDecision';
import { useApi, type DocType, type ScanRecord, type Verdict } from '@/lib/api';
import { DECISIONS, DOC_LABELS, SIGNAL_LABELS, STATUS_LABELS, VERDICTS, VERDICT_ORDER, formatDate } from '@/lib/display';

const PAGE_SIZE = 20;
const SELECT = 'rounded-xl glass-1 px-4 py-2 text-sm text-stone-700';
const PAGER = 'rounded-lg border border-stone-200 bg-surface px-4 py-1 font-medium hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40';

export default function DocumentsPage() {
  const [verdict, setVerdict] = useState<Verdict | ''>('');
  const [docType, setDocType] = useState<DocType | ''>('');
  const [review, setReview] = useState('');
  const [page, setPage] = useState(0);
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
  if (verdict) query.set('verdict', verdict);
  if (review) query.set('review', review);
  if (docType) query.set('doc_type', docType);
  const { data, error, reload } = useApi<{ total: number; items: ScanRecord[] }>(`/api/scans?${query}`);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="mb-1 type-display text-3xl text-stone-900">Scan history</h1>
          <p className="text-sm text-stone-500">Every document checked by this server.</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <select aria-label="Filter by verdict" value={verdict} onChange={(e) => { setVerdict(e.target.value as Verdict | ''); setPage(0); }} className={SELECT}>
            <option value="">All verdicts</option>
            {VERDICT_ORDER.map((v) => <option key={v} value={v}>{VERDICTS[v].label}</option>)}
          </select>
          <select aria-label="Filter by review" value={review} onChange={(e) => { setReview(e.target.value); setPage(0); }} className={SELECT}>
            <option value="">Any review</option>
            <option value="awaiting">Awaiting review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <select aria-label="Filter by document type" value={docType} onChange={(e) => { setDocType(e.target.value as DocType | ''); setPage(0); }} className={SELECT}>
            <option value="">All types</option>
            {Object.entries(DOC_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} />}

      {!error && (
        <div className="overflow-hidden rounded-2xl glass-1">
          {!data && <p role="status" className="p-10 text-center text-sm text-stone-500">Loading…</p>}
          {data?.items.length === 0 && (
            <div className="p-12 text-center">
              <FileText className="mx-auto mb-4 h-8 w-8 text-stone-300" />
              <p className="font-semibold text-stone-800">{verdict || docType || review ? 'No scans match these filters' : 'No documents scanned yet'}</p>
              {!verdict && !docType && !review && <Link href="/dashboard" className="mt-2 inline-block text-sm font-semibold text-orange-700 underline underline-offset-4">Scan your first document</Link>}
            </div>
          )}
          <ul className="divide-y divide-stone-100">
            {data?.items.map((scan) => {
              const config = VERDICTS[scan.verdict];
              const Icon = config.icon;
              return (
                <li key={scan.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                      <div className="flex items-center gap-4">
                        <ChevronRight className="h-4 w-4 flex-shrink-0 text-stone-500 transition-transform duration-200 group-open:rotate-90" />
                        <div>
                          <p className="text-sm font-medium text-stone-900">{DOC_LABELS[scan.doc_type]} <span className="ml-1 text-xs tabular-nums text-stone-500">#{scan.id.slice(0, 6)}</span></p>
                          <p className="text-xs text-stone-500">{formatDate(scan.created_at)}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-xs font-medium text-stone-600">{scan.decision ? DECISIONS[scan.decision] : scan.verdict === 'suspicious' ? 'Awaiting review' : ''}</span>
                        <span className="text-sm tabular-nums text-stone-500">Risk <b className={config.text}>{scan.score}</b>/100</span>
                        <span className={`flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-bold ${config.badge}`}><Icon className="h-4 w-4" /> {config.label}</span>
                      </div>
                    </summary>
                    <div className="grid gap-8 border-t border-stone-100 px-6 py-6 lg:grid-cols-2">
                      <dl className="space-y-1 text-sm">
                        {Object.entries(scan.signals).map(([id, status]) => (
                          <div key={id} className="flex justify-between gap-4"><dt className="text-stone-600">{SIGNAL_LABELS[id] ?? id}</dt><dd className="font-medium text-stone-900">{STATUS_LABELS[status]}</dd></div>
                        ))}
                      </dl>
                      <ReviewDecision scanId={scan.id} review={scan} onSaved={reload} />
                    </div>
                  </details>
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
        <Clock className="h-4 w-4 flex-shrink-0" /> Only outcomes and review notes are saved. Images, file names and the text on the document are never stored.
      </p>
    </div>
  );
}

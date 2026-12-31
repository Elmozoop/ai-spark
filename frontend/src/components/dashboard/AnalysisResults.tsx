'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Brain, ClipboardCheck, ChevronsLeftRight, Database, Download, Eye, FileText, Fingerprint, QrCode, RefreshCcw, ScanEye, Shield } from 'lucide-react';
import type { AnalysisResult, Review, Signal, SignalStatus } from '@/lib/api';
import { useVerdictLight } from '@/components/AmbientLight';
import { DOC_LABELS, STATUS_LABELS, VERDICTS, formatSeconds } from '@/lib/display';
import { downloadReport } from '@/lib/report';
import { Reveal, RevealItem } from '@/components/Reveal';
import ErrorNotice from './ErrorNotice';
import ReviewDecision from './ReviewDecision';

const CARD = 'rounded-2xl glass-1';

const STATUS: Record<SignalStatus, { card: string; badge: string }> = {
  pass: { card: 'border-green-200 bg-green-50', badge: 'border-green-200 bg-green-100 text-green-800' },
  info: { card: 'border-stone-200 bg-stone-50', badge: 'border-stone-200 bg-stone-100 text-stone-700' },
  warn: { card: 'border-amber-200 bg-amber-50', badge: 'border-amber-200 bg-amber-100 text-amber-800' },
  fail: { card: 'border-red-200 bg-red-50', badge: 'border-red-200 bg-red-100 text-red-800' },
  skipped: { card: 'border-dashed border-stone-300 bg-stone-50', badge: 'border-stone-200 bg-surface text-stone-600' },
};

const ICONS: Record<string, React.ElementType> = {
  integrity: Shield, document_type: ScanEye, fields: FileText, pixels: Eye, metadata: Fingerprint, qr: QrCode,
};

function HeatmapSlider({ preview, heatmap }: { preview: string; heatmap: string }) {
  const [position, setPosition] = useState(50);
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-800"><Eye className="h-4 w-4 text-orange-500" /> Error level heatmap</h3>
        <span className="text-xs text-stone-500">Drag to compare</span>
      </div>
      <div className="flex justify-center bg-stone-100">
        <div className="relative select-none">
          {/* eslint-disable @next/next/no-img-element -- data URIs gain nothing from next/image */}
          <img src={preview} alt="Uploaded document" className="block max-h-80 max-w-full" draggable={false} />
          <img src={heatmap} alt="Error level heatmap of the document" className="absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }} draggable={false} />
          {/* eslint-enable @next/next/no-img-element */}
          <div className="pointer-events-none absolute inset-y-0 w-[2px] bg-white shadow" style={{ left: `${position}%` }}>
            <div className="absolute top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-solid shadow-lg">
              <ChevronsLeftRight className="h-4 w-4 text-stone-800" />
            </div>
          </div>
          <input
            type="range" min={0} max={100} value={position}
            onChange={(event) => setPosition(Number(event.target.value))}
            aria-label="Heatmap reveal"
            className="absolute inset-0 h-full w-full cursor-col-resize opacity-0"
          />
        </div>
      </div>
      <p className="border-t border-stone-100 px-4 py-2 text-xs text-stone-500">
        Sharp edges and text are always bright. A blue box marks an area that the tampering check flagged.
      </p>
    </div>
  );
}

function SignalCard({ signal }: { signal: Signal }) {
  const Icon = ICONS[signal.id] ?? Shield;
  const status = STATUS[signal.status];
  return (
    <div className={`flex items-start gap-4 rounded-xl border p-6 shadow-sm ${status.card}`}>
      <Icon className="mt-1 h-6 w-6 flex-shrink-0 text-stone-600" />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-4">
          <h4 className="text-sm font-semibold text-stone-900">{signal.title}</h4>
          <span className={`whitespace-nowrap rounded border px-2 py-1 text-xs font-bold ${status.badge}`}>{STATUS_LABELS[signal.status]}</span>
        </div>
        <p className="text-sm text-stone-700">{signal.summary}</p>
        {signal.evidence.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-stone-500">
            {signal.evidence.map((item) => <li key={item} className="break-words">{item}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

interface Props {
  fileName: string;
  result: AnalysisResult;
  onReset: () => void;
  onReviewed?: () => void;
}

export default function AnalysisResults({ fileName, result, onReset, onReviewed }: Props) {
  useVerdictLight(result.verdict);
  const verdict = VERDICTS[result.verdict];
  const VerdictIcon = verdict.icon;
  const [review, setReview] = useState<Review>({ decision: null, note: '', decided_at: null });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const circumference = 2 * Math.PI * 80;
  const duration = Object.values(result.timings_ms).reduce((sum, ms) => sum + ms, 0);
  const fields = Object.entries(result.fields);

  const exportReport = async () => {
    setExporting(true);
    setExportError(false);
    try {
      await downloadReport(result, review);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 max-w-full">
          <h2 className={`type-display flex items-center gap-4 text-4xl sm:text-5xl ${verdict.text}`}><VerdictIcon className="h-10 w-10 flex-shrink-0" /> {verdict.label}</h2>
          <p className="mt-2 text-lg text-stone-700">{verdict.note}</p>
          <p className="mt-2 truncate text-sm text-stone-500">
            {fileName}, {DOC_LABELS[result.doc_type]}{result.doc_type_source === 'selected' && ' (as selected)'}, analysed in {formatSeconds(duration)}
          </p>
        </div>
        <div className="flex flex-shrink-0 flex-wrap gap-2">
          <button onClick={() => void exportReport()} disabled={exporting} className="press flex h-12 items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink disabled:opacity-60">
            <Download className="h-4 w-4" /> {exporting ? 'Preparing report' : 'Download report'}
          </button>
          <button onClick={onReset} className="press glass-1 flex h-12 items-center gap-2 rounded-xl px-6 text-sm font-medium text-stone-900">
            <RefreshCcw className="h-4 w-4" /> Scan another
          </button>
        </div>
      </div>

      {exportError && <ErrorNotice message="The report could not be created. Please try again." onRetry={() => void exportReport()} />}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className={`${CARD} flex flex-col items-center justify-center p-8 text-center`}>
          <p className="mb-6 text-sm font-semibold text-stone-600">Fraud risk score</p>
          <div className="relative mb-4 flex h-48 w-48 items-center justify-center">
            <svg aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 180 180">
              <circle cx="90" cy="90" r="80" fill="none" stroke="currentColor" strokeWidth="8" className="text-stone-200" />
              <motion.circle
                cx="90" cy="90" r="80" fill="none" stroke="currentColor" strokeWidth="8" className={verdict.ring}
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: circumference * (1 - result.score / 100) }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
              />
            </svg>
            <div>
              <p className={`text-6xl font-black tabular-nums ${verdict.text}`}>{result.score}</p>
              <p className="text-xs font-bold text-stone-500">out of 100</p>
            </div>
          </div>
          <p className="mt-4 text-xs text-stone-500">{Math.round(result.coverage * 100)}% of the checks could run</p>
        </div>
        <div className="space-y-4 md:col-span-2">
          {result.heatmap && <HeatmapSlider preview={result.preview} heatmap={result.heatmap} />}
        </div>
      </div>

      <section className={`${CARD} p-6`}>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-stone-800"><Brain className="h-4 w-4 text-orange-500" /> Why this result</h3>
        <p className="max-w-prose text-base text-stone-800">{result.explanation}</p>
      </section>

      <section className={`${CARD} p-6`}>
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-800"><ClipboardCheck className="h-4 w-4 text-orange-500" /> {result.verdict === 'suspicious' && !review.decision ? 'This needs your review' : 'Your review'}</h3>
        <ReviewDecision scanId={result.id} review={review} onSaved={(record) => { setReview(record); onReviewed?.(); }} />
      </section>

      {result.cross_checks.length > 0 && (
        <section className={`${CARD} overflow-x-auto p-6`}>
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-800"><Database className="h-4 w-4 text-orange-500" /> Printed text against QR code</h3>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-stone-500">
              <tr><th className="py-1 pr-4 font-medium">Field</th><th className="pr-4 font-medium">Printed</th><th className="pr-4 font-medium">QR code</th><th className="font-medium">Result</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-800">
              {result.cross_checks.map((check) => (
                <tr key={check.field}>
                  <td className="py-2 pr-4 text-stone-500">{check.field}</td>
                  <td className="pr-4">{check.printed ?? 'Not found'}</td>
                  <td className="pr-4">{check.qr ?? 'Not found'}</td>
                  <td className={check.status === 'mismatch' ? 'font-bold text-red-700' : check.status === 'match' ? 'text-green-700' : 'text-stone-500'}>
                    {{ match: 'Match', mismatch: 'Mismatch', unclear: 'Unclear' }[check.status]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <Reveal className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {result.signals.map((signal) => <RevealItem key={signal.id} className="grid"><SignalCard signal={signal} /></RevealItem>)}
      </Reveal>

      {fields.length > 0 && (
        <section className={`${CARD} p-6`}>
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-800"><FileText className="h-4 w-4 text-orange-500" /> Text read from the document</h3>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {fields.map(([label, value]) => (
              <div key={label}><dt className="text-xs text-stone-500">{label}</dt><dd className="break-words text-sm font-medium text-stone-800">{value}</dd></div>
            ))}
          </dl>
        </section>
      )}
    </motion.div>
  );
}

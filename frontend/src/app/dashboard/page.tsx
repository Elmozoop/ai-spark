'use client';

import { useState } from 'react';
import DocumentUploader from '@/components/dashboard/DocumentUploader';
import { useApi, type Stats } from '@/lib/api';

const STAGES = [
  { name: 'Intake', desc: 'Opens the file safely and rejects damaged, tiny or blurry images.' },
  { name: 'Text and type', desc: 'Reads the printed text, recognises the document and checks its ID number.' },
  { name: 'Forensics', desc: 'Looks for pasted regions and traces of editing software.' },
  { name: 'Cross-validation', desc: 'Compares the QR code with the printed name, date of birth and number.' },
  { name: 'Verdict', desc: 'Combines the findings into a 0–100 risk score with reasons.' },
];

export default function DashboardPage() {
  const [showingResult, setShowingResult] = useState(false);
  const { data: stats, reload } = useApi<Stats>('/api/stats');
  const day = stats?.last_24h;
  const activity = [
    { label: 'Scans', value: day && day.genuine + day.suspicious + day.forged, accent: 'text-stone-900' },
    { label: 'Genuine', value: day?.genuine, accent: 'text-green-700' },
    { label: 'Flagged', value: day && day.suspicious + day.forged, accent: 'text-red-700' },
    { label: 'Awaiting review', value: stats?.awaiting_review, accent: 'text-stone-900' },
  ];

  return (
    <div className="space-y-8">
      {!showingResult && (
        <div>
          <h1 className="mb-1 type-display text-3xl text-stone-900">Verify a document</h1>
          <p className="text-sm text-stone-500">Upload an Aadhaar, PAN card, passport, salary slip or utility bill to check it for tampering.</p>
        </div>
      )}
      <div className="grid w-full grid-cols-1 items-start gap-6 xl:grid-cols-4">
        <div className={`min-w-0 ${showingResult ? 'xl:col-span-4' : 'xl:col-span-3'}`}><DocumentUploader onChange={reload} onResult={setShowingResult} /></div>
        <div className={showingResult ? 'hidden' : 'space-y-6'}>
          <section className="rounded-2xl glass-1 p-6">
            <h2 className="mb-6 text-lg font-semibold text-stone-900">How it works</h2>
            <ol>
              {STAGES.map((stage, i) => (
                <li key={stage.name} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className={`mt-1 h-2 w-2 rounded-full ${i === STAGES.length - 1 ? 'bg-accent' : 'bg-stone-400'}`} />
                    {i < STAGES.length - 1 && <div className="my-1 w-px flex-1 bg-stone-200" />}
                  </div>
                  <div className={i < STAGES.length - 1 ? 'pb-6' : ''}>
                    <h3 className="mb-1 text-sm font-semibold text-stone-800">{stage.name}</h3>
                    <p className="text-xs text-stone-500">{stage.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-2xl glass-1 p-6">
            <h2 className="mb-4 text-lg font-semibold text-stone-900">Last 24 hours</h2>
            <dl className="space-y-4">
              {activity.map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-lg border border-stone-100 bg-stone-50 p-2">
                  <dt className="text-xs font-medium text-stone-500">{item.label}</dt>
                  <dd className={`text-lg font-bold tabular-nums ${item.accent}`}>{item.value ?? '–'}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

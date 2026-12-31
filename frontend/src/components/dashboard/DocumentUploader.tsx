'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { File as FileIcon, Fingerprint, GitCompareArrows, ScanEye, Shield, UploadCloud } from 'lucide-react';
import { analyzeDocument, type AnalysisResult } from '@/lib/api';
import AnalysisResults from './AnalysisResults';
import ErrorNotice from './ErrorNotice';
import SamplePicker from './SamplePicker';

const DOC_TYPES = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'aadhaar', label: 'Aadhaar' },
  { id: 'pan', label: 'PAN Card' },
  { id: 'passport', label: 'Passport' },
  { id: 'payslip', label: 'Salary Slip' },
  { id: 'utility', label: 'Utility Bill' },
];

const CHECKS = [
  { icon: Shield, label: 'File quality' },
  { icon: ScanEye, label: 'Text, numbers and checksums' },
  { icon: Fingerprint, label: 'Pixel tampering and metadata' },
  { icon: GitCompareArrows, label: 'QR code against printed text' },
];

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf';

interface Props {
  /** Called when a scan or a review was saved, so totals elsewhere can refresh. */
  onChange?: () => void;
  /** Tells the page whether a result is on screen. */
  onResult?: (showing: boolean) => void;
}

export default function DocumentUploader({ onChange, onResult }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [docType, setDocType] = useState('auto');
  const inputRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const scan = async (selected: File) => {
    setError(null);
    if (!/\.(jpe?g|png|webp|pdf)$/i.test(selected.name)) {
      setError('Please choose a JPEG, PNG, WebP or PDF file.');
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('This file is larger than 10 MB.');
      return;
    }
    const current = new AbortController();
    controller.current = current;
    setFile(selected);
    try {
      setResult(await analyzeDocument(selected, docType, current.signal));
      onResult?.(true);
      onChange?.();
    } catch (reason) {
      if (current.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : 'The analysis failed.');
      setFile(null);
    }
  };

  const reset = () => {
    controller.current?.abort();
    setFile(null);
    setResult(null);
    onResult?.(false);
    setError(null);
  };

  if (result) return <AnalysisResults fileName={file?.name ?? 'Document'} result={result} onReset={reset} onReviewed={onChange} />;

  return (
    <motion.div
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const dropped = event.dataTransfer.files[0];
        if (dropped && !file) void scan(dropped);
      }}
      onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`flex min-h-[520px] w-full flex-col items-center justify-center rounded-3xl border-2 px-6 py-10 shadow-sm transition-colors duration-300 ${
        isDragging ? 'border-orange-500 bg-orange-50' : 'border-dashed border-stone-300 bg-surface hover:border-orange-400'
      }`}
    >
      {file ? (
        <div role="status" className="flex w-full max-w-md flex-col items-center">
          <div className="relative mb-8 flex h-20 w-20 items-center justify-center">
            <div className="absolute inset-0 animate-spin rounded-full border-[3px] border-stone-100 border-t-orange-500" />
            <FileIcon className="h-8 w-8 text-orange-500" />
          </div>
          <h3 className="mb-1 text-xl font-bold text-stone-900">Analysing your document</h3>
          <p className="mb-6 max-w-full truncate text-sm text-stone-500">{file.name}</p>
          <ul className="mb-8 w-full space-y-2">
            {CHECKS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-4 rounded-xl border border-stone-100 bg-stone-50 px-4 py-2 text-sm text-stone-600">
                <Icon className="h-6 w-6 text-orange-500" /> {label}
              </li>
            ))}
          </ul>
          <button onClick={reset} className="text-sm font-semibold text-stone-500 underline underline-offset-4 hover:text-stone-900">Cancel</button>
        </div>
      ) : (
        <>
          <motion.div animate={{ y: isDragging ? -8 : 0, scale: isDragging ? 1.08 : 1 }} transition={{ type: 'spring', stiffness: 320, damping: 20 }} className={`mb-8 flex h-24 w-24 items-center justify-center rounded-2xl border transition-colors ${isDragging ? 'border-orange-200 bg-orange-100 text-orange-500' : 'border-stone-100 bg-stone-50 text-stone-400'}`}>
            <UploadCloud className="h-12 w-12" />
          </motion.div>
          <h3 className="mb-2 text-center text-2xl font-bold tracking-tight text-stone-900">{isDragging ? 'Release to scan' : 'Drop a KYC document here'}</h3>
          <p className="mb-6 max-w-sm text-center text-sm text-stone-500">
            JPEG, PNG, WebP or PDF, up to 10 MB. Send the original file if you can, because screenshots hide signs of editing.
          </p>
          <div role="group" aria-label="Document type" className="mb-8 flex flex-wrap justify-center gap-2">
            {DOC_TYPES.map((type) => (
              <button
                key={type.id}
                onClick={() => setDocType(type.id)}
                aria-pressed={docType === type.id}
                className={`press rounded-lg border px-4 py-1 text-xs font-semibold ${
                  docType === type.id ? 'border-orange-200 bg-orange-100 text-orange-700' : 'border-stone-200 bg-surface text-stone-500 hover:border-stone-300 hover:text-stone-800'
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>
          <button onClick={() => inputRef.current?.click()} className="press flex h-14 items-center gap-2 rounded-xl bg-accent px-8 text-lg font-semibold text-accent-ink">
            <UploadCloud className="h-6 w-6" /> Browse files
          </button>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            aria-label="Choose a document"
            accept={ACCEPT}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = ''; // lets the same file be chosen again
              if (chosen) void scan(chosen);
            }}
          />
          <SamplePicker onPick={(sample) => void scan(sample)} onError={setError} />
          {error && <div className="mt-6 w-full max-w-lg"><ErrorNotice message={error} /></div>}
        </>
      )}
    </motion.div>
  );
}

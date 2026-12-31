import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { Decision, DocType, SignalStatus, Verdict } from './api';

export const DOC_LABELS: Record<DocType, string> = {
  aadhaar: 'Aadhaar',
  pan: 'PAN Card',
  passport: 'Passport',
  payslip: 'Salary Slip',
  utility: 'Utility Bill',
  unknown: 'Unrecognised document',
};

export const SIGNAL_LABELS: Record<string, string> = {
  integrity: 'Image quality',
  document_type: 'Document type',
  fields: 'Number and field rules',
  pixels: 'Pixel tampering',
  metadata: 'File metadata',
  qr: 'QR code vs printed text',
};

export const STATUS_LABELS: Record<SignalStatus, string> = { pass: 'Passed', info: 'Inconclusive', warn: 'Warning', fail: 'Failed', skipped: 'Not checked' };

export const DECISIONS: Record<Decision, string> = { approved: 'Approved', rejected: 'Rejected' };

export const VERDICTS = {
  genuine: { label: 'Genuine', note: 'No signs of tampering', text: 'text-green-700', badge: 'bg-green-50 border-green-200 text-green-700', bar: 'bg-green-500', ring: 'text-green-500', icon: CheckCircle2 },
  suspicious: { label: 'Suspicious', note: 'Needs a manual review', text: 'text-amber-700', badge: 'bg-amber-50 border-amber-200 text-amber-700', bar: 'bg-amber-500', ring: 'text-amber-500', icon: AlertTriangle },
  forged: { label: 'Forged', note: 'Strong evidence of a problem', text: 'text-red-700', badge: 'bg-red-50 border-red-200 text-red-700', bar: 'bg-red-500', ring: 'text-red-500', icon: XCircle },
} satisfies Record<Verdict, object>;

export const VERDICT_ORDER: Verdict[] = ['genuine', 'suspicious', 'forged'];

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

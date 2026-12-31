'use client';

import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { request, type Decision, type Review, type ScanRecord } from '@/lib/api';
import { DECISIONS, formatDate } from '@/lib/display';
import ErrorNotice from './ErrorNotice';

const MAX_NOTE = 280;
const BUTTON = 'press flex h-10 items-center gap-2 rounded-lg border border-stone-300 px-4 text-sm font-semibold text-stone-900 hover:bg-stone-100 disabled:opacity-50';

interface Props {
  scanId: string;
  review: Review;
  onSaved: (record: ScanRecord) => void;
}

/** Records what a person concluded. The verdict from the checks stays as it was. */
export default function ReviewDecision({ scanId, review, onSaved }: Props) {
  const noteId = useId();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(review.note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (decision: Decision) => {
    setSaving(true);
    setError(null);
    try {
      const record = await request<ScanRecord>(`/api/scans/${scanId}/decision`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note }),
      });
      setNote(record.note);
      setEditing(false);
      onSaved(record);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The decision could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const decided = review.decision && !editing ? DECISIONS[review.decision] : null;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {decided ? (
        <motion.div key="decided" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} role="status" className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-stone-900 text-page">
              {review.decision === 'approved' ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            </motion.span>
            <div className="min-w-0">
              <p className="text-base font-semibold text-stone-900">{decided} by a reviewer</p>
              {review.decided_at && <p className="text-xs text-stone-500">{formatDate(review.decided_at)}</p>}
              {review.note && <p className="mt-2 max-w-prose break-words text-sm text-stone-700">{review.note}</p>}
            </div>
          </div>
          <button onClick={() => setEditing(true)} className="text-sm font-semibold text-stone-600 underline underline-offset-4 hover:text-stone-900">Change decision</button>
        </motion.div>
      ) : (
        <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <label htmlFor={noteId} className="mb-2 block text-sm font-medium text-stone-700">Reason (optional)</label>
          <textarea
            id={noteId}
            value={note}
            maxLength={MAX_NOTE}
            rows={2}
            onChange={(event) => setNote(event.target.value)}
            className="block w-full max-w-prose resize-y rounded-lg border border-stone-300 bg-stone-50 px-4 py-2 text-sm text-stone-900"
          />
          <p className="mb-4 mt-1 text-xs text-stone-500">Saved in the history, so leave out names and ID numbers. {MAX_NOTE - note.length} characters left.</p>
          <div className="flex flex-wrap gap-2">
            <button disabled={saving} onClick={() => void save('approved')} className={BUTTON}><Check className="h-4 w-4" /> Approve</button>
            <button disabled={saving} onClick={() => void save('rejected')} className={BUTTON}><X className="h-4 w-4" /> Reject</button>
            {editing && <button disabled={saving} onClick={() => { setEditing(false); setNote(review.note); }} className="px-4 text-sm font-semibold text-stone-600 hover:text-stone-900">Cancel</button>}
          </div>
          {error && <div className="mt-4"><ErrorNotice message={error} /></div>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

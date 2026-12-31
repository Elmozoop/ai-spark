'use client';

import { useCallback, useEffect, useState } from 'react';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

/* These types mirror backend/execution/models.py */
export type Verdict = 'genuine' | 'suspicious' | 'forged';
export type DocType = 'aadhaar' | 'pan' | 'passport' | 'payslip' | 'utility' | 'unknown';
export type Decision = 'approved' | 'rejected';
export type SignalStatus = 'pass' | 'info' | 'warn' | 'fail' | 'skipped';

export interface Signal {
  id: string;
  title: string;
  status: SignalStatus;
  summary: string;
  evidence: string[];
}

export interface AnalysisResult {
  id: string;
  created_at: string;
  doc_type: DocType;
  doc_type_source: 'detected' | 'selected' | 'none';
  verdict: Verdict;
  score: number;
  coverage: number;
  explanation: string;
  signals: Signal[];
  fields: Record<string, string>;
  cross_checks: { field: string; printed: string | null; qr: string | null; status: 'match' | 'mismatch' | 'unclear' }[];
  preview: string;
  heatmap: string | null;
  timings_ms: Record<string, number>;
  page_count: number;
}

/** What a person decided about a scan. */
export interface Review {
  decision: Decision | null;
  note: string;
  decided_at: string | null;
}

export interface ScanRecord extends Review {
  id: string;
  created_at: string;
  doc_type: DocType;
  verdict: Verdict;
  score: number;
  duration_ms: number;
  signals: Record<string, SignalStatus>;
}

export interface Stats {
  total: number;
  average_score: number;
  average_duration_ms: number;
  verdicts: Record<Verdict, number>;
  last_24h: Record<Verdict, number>;
  awaiting_review: number;
  signals: Record<string, { ran: number; flagged: number }>;
}

export interface Health {
  status: string;
  version: string;
  ocr: boolean;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error(`Cannot reach the verification server at ${API_URL}. Check that the backend is running.`);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : `The server returned an error (${response.status}).`);
  }
  return response.json();
}

export function analyzeDocument(file: File, docType: string, signal: AbortSignal) {
  const body = new FormData();
  body.append('file', file);
  body.append('doc_type', docType);
  return request<AnalysisResult>('/api/analyze', { method: 'POST', body, signal });
}

interface ApiState<T> {
  key: string;
  data: T | null;
  error: string | null;
}

/** Loads JSON from the API. The previous data stays visible while a new request is running. */
export function useApi<T>(path: string) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<ApiState<T>>({ key: '', data: null, error: null });
  const key = `${path}#${version}`;

  useEffect(() => {
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal })
      .then((data) => setState({ key, data, error: null }))
      .catch((error: Error) => {
        if (!controller.signal.aborted) setState({ key, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [path, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== key, reload };
}

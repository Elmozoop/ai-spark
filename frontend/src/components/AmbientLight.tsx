'use client';

import { useEffect } from 'react';
import type { Verdict } from '@/lib/api';

/** The light behind every page. Its colours live in globals.css. */
export default function AmbientLight() {
  return <div aria-hidden="true" className="ambient" />;
}

/** Tints the ambient light with a verdict for as long as the calling component is on screen. */
export function useVerdictLight(verdict: Verdict) {
  useEffect(() => {
    document.documentElement.dataset.verdict = verdict;
    return () => {
      delete document.documentElement.dataset.verdict;
    };
  }, [verdict]);
}

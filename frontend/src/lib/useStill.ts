'use client';

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(listener: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

/**
 * True when the visitor asked for less motion. Unlike framer-motion's useReducedMotion it is always
 * false in the first render, so the page matches the server's HTML and React does not rebuild it.
 */
export const useStill = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);

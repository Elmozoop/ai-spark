'use client';

import { useSyncExternalStore } from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';

type Theme = 'dark' | 'light';

/* The theme lives on <html data-theme>. The script in app/layout.tsx restores it before first paint. */
function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

const readTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'dark' as Theme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <button
      onClick={() => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem('satya_theme', next);
      }}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="press flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
    >
      <motion.span key={theme} initial={{ rotate: -90, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ duration: 0.3 }}><Icon className="h-4 w-4" /></motion.span>
    </button>
  );
}

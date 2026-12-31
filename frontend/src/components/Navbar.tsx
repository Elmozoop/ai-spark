'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import BrandName from './BrandName';
import { useLanguage } from './LanguageContext';
import ThemeToggle from './ThemeToggle';

export default function Navbar() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <header className="fixed inset-x-0 top-0 z-50 p-2 sm:p-4">
      <nav aria-label="Main" className="glass-3 flex h-16 items-center justify-between gap-4 rounded-2xl px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent"><Sparkles className="h-4 w-4 text-accent-ink" /></span>
          <BrandName className="whitespace-nowrap text-lg font-semibold text-stone-900" />
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="hidden items-center gap-8 pr-4 text-sm font-medium text-stone-700 md:flex">
            <a href="#features" className="hover:text-stone-900">{t.navbar.features}</a>
            <a href="#preview" className="hover:text-stone-900">{t.navbar.preview}</a>
          </div>
          <div role="group" aria-label="Language" className="flex rounded-lg border border-stone-200 text-sm font-medium">
            {([['en', 'EN'], ['hi', 'हि']] as const).map(([id, label]) => (
              <button key={id} aria-pressed={language === id} onClick={() => setLanguage(id)}
                className={`h-10 w-10 rounded-lg transition-colors ${language === id ? 'bg-stone-100 text-stone-900' : 'text-stone-500 hover:text-stone-900'}`}>
                {label}
              </button>
            ))}
          </div>
          <ThemeToggle />
          <Link href="/dashboard" className="press hidden h-10 items-center rounded-lg bg-stone-900 px-4 text-sm font-semibold text-page sm:flex">
            {t.navbar.startFree}
          </Link>
        </div>
      </nav>
    </header>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import BrandName from '@/components/BrandName';
import { DASHBOARD_LINKS } from './links';

/** A sidebar on large screens and a bottom tab bar on small ones. */
export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-surface lg:static lg:flex lg:w-64 lg:flex-shrink-0 lg:flex-col lg:border-r lg:border-t-0 lg:py-6">
      <Link href="/" className="mb-8 mt-2 hidden items-center gap-3 px-6 lg:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-red-500"><Sparkles className="h-4 w-4 text-white" /></span>
        <BrandName className="text-xl font-semibold tracking-tight text-stone-900" />
      </Link>
      <nav aria-label="Dashboard" className="flex justify-around px-2 py-1.5 lg:flex-col lg:justify-start lg:gap-1 lg:px-4 lg:py-0">
        {DASHBOARD_LINKS.map(({ name, href, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-center text-[11px] font-medium transition-colors lg:flex-none lg:flex-row lg:gap-3 lg:px-3 lg:py-2.5 lg:text-sm ${
                active ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-transparent text-stone-600 hover:bg-stone-50 hover:text-stone-900'
              }`}
            >
              <Icon className="h-5 w-5" /> {name}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

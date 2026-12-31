'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import BrandName from '@/components/BrandName';
import { DASHBOARD_LINKS } from './links';

/** A sidebar on large screens and a bottom tab bar on small ones. */
export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="glass-3 fixed inset-x-2 bottom-2 z-30 rounded-2xl lg:static lg:my-4 lg:ml-4 lg:flex lg:w-64 lg:flex-shrink-0 lg:flex-col lg:py-6">
      <Link href="/" className="mb-8 mt-2 hidden items-center gap-4 px-6 lg:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent"><Sparkles className="h-4 w-4 text-accent-ink" /></span>
        <BrandName className="text-xl font-semibold tracking-tight text-stone-900" />
      </Link>
      <nav aria-label="Dashboard" className="flex justify-around px-2 py-1 lg:flex-col lg:justify-start lg:gap-1 lg:px-4 lg:py-0">
        {DASHBOARD_LINKS.map(({ name, href, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`press relative flex flex-1 flex-col items-center gap-1 rounded-lg px-1 py-1 text-center text-xs font-medium transition-colors lg:flex-none lg:flex-row lg:gap-4 lg:px-4 lg:py-2 lg:text-sm ${
                active ? 'text-orange-700' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {active && <motion.span layoutId="current-page" transition={{ type: 'spring', stiffness: 480, damping: 40 }} className="absolute inset-0 rounded-lg border border-orange-200 bg-orange-50" />}
              <Icon className="relative h-6 w-6" /> <span className="relative">{name}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

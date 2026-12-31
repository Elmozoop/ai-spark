'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import ThemeToggle from '@/components/ThemeToggle';
import { useApi, type Health } from '@/lib/api';
import { DASHBOARD_LINKS } from './links';

export default function Topbar() {
  const pathname = usePathname();
  const { data, error } = useApi<Health>('/api/health');
  const title = DASHBOARD_LINKS.find((link) => link.href === pathname)?.name ?? 'Dashboard';
  return (
    <header className="flex h-16 flex-shrink-0 items-center justify-between border-b border-stone-200 bg-surface px-6">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Link href="/" className="text-stone-500 hover:text-stone-900">Satya KYC</Link>
        <span className="text-stone-300">/</span>
        <span className="text-stone-900">{title}</span>
      </div>
      <div className="flex items-center gap-4">
      <p role="status" className="flex items-center gap-2 text-xs font-medium text-stone-600">
        <span className={`h-2 w-2 rounded-full ${error ? 'bg-red-500' : data ? 'bg-green-500' : 'bg-stone-300'}`} />
        {error ? 'Server offline' : data ? 'Server online' : 'Connecting…'}
      </p>
      <ThemeToggle />
      </div>
    </header>
  );
}

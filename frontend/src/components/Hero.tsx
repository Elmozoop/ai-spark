'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useStill } from '@/lib/useStill';
import LightTable from './hero/LightTable';
import { useLanguage } from './LanguageContext';

function HeroView({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, still ? 0 : -96]);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, still ? 1 : 0]);

  return (
    <section ref={ref} className="relative flex min-h-svh w-full flex-col justify-end overflow-hidden">
      <LightTable />
      {/* Keeps the words readable where the picture passes behind them */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-page via-page/50 to-transparent lg:bg-gradient-to-r lg:from-page/90 lg:via-page/40 lg:via-40%" />
      <motion.div style={{ y, opacity }} className="relative w-full px-6 pb-8 pt-72 sm:px-8 sm:pb-16 lg:px-16 lg:pb-24 lg:pt-32">
        <h1 className="rise type-display max-w-3xl text-4xl text-stone-900 sm:text-5xl lg:text-6xl xl:text-7xl">{t.hero.headline}</h1>
        <p className="rise mt-6 max-w-lg text-lg text-stone-700 [animation-delay:120ms]">{t.hero.subheadline}</p>
        <div className="rise mt-8 flex flex-wrap gap-4 [animation-delay:240ms]">
          <Link href="/dashboard" className="press flex h-14 items-center rounded-xl bg-accent px-8 text-lg font-semibold text-accent-ink">
            {t.hero.ctaPrimary}
          </Link>
          <a href="#features" className="press glass-2 flex h-14 items-center rounded-xl px-8 text-lg font-medium text-stone-900">
            {t.hero.ctaSecondary}
          </a>
        </div>
      </motion.div>
    </section>
  );
}

export default function Hero() {
  const still = useStill();
  // The key remounts it, because useTransform keeps the ranges from its first render.
  return <HeroView key={String(still)} still={still} />;
}

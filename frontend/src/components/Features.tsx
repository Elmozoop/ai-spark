'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { useStill } from '@/lib/useStill';
import { useLanguage } from './LanguageContext';
import { Reveal, RevealItem } from './Reveal';

/* Positions in translations.features.items */
const [QUALITY, TYPE, TAMPERING, QR, RULES, REASONS] = [0, 1, 2, 3, 4, 5];
const COLUMNS = 18;

/* Blocks on an 18 by 6 grid. The lit patch stands for a pasted-in name. */
const isPasted = (i: number) => i % COLUMNS >= 6 && i % COLUMNS <= 14 && Math.floor(i / COLUMNS) >= 2 && Math.floor(i / COLUMNS) <= 3;

const block = (i: number) => ({ x: (i % COLUMNS) * 16 + 1, y: Math.floor(i / COLUMNS) * 16 + 1, width: 14, height: 14, rx: 2 });

/** A pasted block lights up once the scan line has passed its column. */
function PastedBlock({ i, scan }: { i: number; scan: MotionValue<number> }) {
  const column = (i % COLUMNS) / COLUMNS;
  const opacity = useTransform(scan, [column, column + 0.08], [0.12, 1]);
  return <motion.rect {...block(i)} fill="var(--color-accent)" style={{ opacity }} />;
}

function TamperScan({ scan }: { scan: MotionValue<number> }) {
  const x = useTransform(scan, [0, 1], [0, COLUMNS * 16]);
  const line = useTransform(scan, [0, 0.04, 0.96, 1], [0, 1, 1, 0]);
  return (
    <svg viewBox="0 0 288 96" aria-hidden="true" className="mb-8 w-full text-stone-900">
      {Array.from({ length: COLUMNS * 6 }, (_, i) =>
        isPasted(i) ? <PastedBlock key={i} i={i} scan={scan} /> : <rect key={i} {...block(i)} fill="currentColor" opacity={0.08 + ((i * 5) % 7) / 60} />,
      )}
      <motion.rect y="0" width="2" height="96" fill="var(--color-accent)" style={{ x, opacity: line }} />
    </svg>
  );
}

function FeaturesView({ still }: { still: boolean }) {
  const { t } = useLanguage();
  const { items, example } = t.features;
  const panels = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: panels, offset: ['start 0.8', 'end 0.9'] });
  const scan = useTransform(scrollYProgress, (value) => (still ? 1 : value));
  const mismatch = useTransform(scan, [0.7, 0.95], [0, 1]);

  return (
    <section id="features" className="w-full scroll-mt-16 px-6 py-24 sm:px-8 lg:px-16 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <Reveal>
          <RevealItem><h2 className="type-display max-w-2xl text-3xl text-stone-900 lg:text-4xl">{t.features.title}</h2></RevealItem>
          <RevealItem><p className="mt-4 max-w-xl text-lg text-stone-600">{t.features.description}</p></RevealItem>
        </Reveal>

        {/* The two checks that can prove an edit on their own get the space. Scrolling runs the scan. */}
        <div ref={panels} className="mt-16 grid gap-8 lg:grid-cols-2">
          <article className="glass-1 flex flex-col rounded-3xl p-8 lg:p-12">
            <TamperScan scan={scan} />
            <h3 className="mt-auto text-xl font-semibold text-stone-900">{items[TAMPERING].title}</h3>
            <p className="mt-2 text-base text-stone-600">{items[TAMPERING].description}</p>
          </article>
          <article className="glass-1 flex flex-col rounded-3xl p-8 lg:p-12">
            <div className="mb-8">
              <dl className="space-y-2">
                {[[example.printed, 'Meera Nair'], [example.qr, 'Asha Verma']].map(([label, value]) => (
                  <div key={label} className="glass-2 flex items-center justify-between gap-4 rounded-xl px-6 py-4">
                    <dt className="text-sm text-stone-600">{label}</dt>
                    <dd className="text-lg font-semibold text-stone-900">{value}</dd>
                  </div>
                ))}
              </dl>
              <motion.p style={{ opacity: mismatch }} className="mt-4 text-sm font-semibold text-red-700">{example.mismatch}</motion.p>
            </div>
            <h3 className="mt-auto text-xl font-semibold text-stone-900">{items[QR].title}</h3>
            <p className="mt-2 text-base text-stone-600">{items[QR].description}</p>
          </article>
        </div>

        <Reveal className="mt-16 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {[QUALITY, TYPE, RULES, REASONS].map((i) => (
            <RevealItem key={i}>
              <h3 className="text-lg font-semibold text-stone-900">{items[i].title}</h3>
              <p className="mt-2 text-sm text-stone-600">{items[i].description}</p>
            </RevealItem>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export default function Features() {
  const still = useStill();
  // The key remounts it, because useTransform keeps the ranges from its first render.
  return <FeaturesView key={String(still)} still={still} />;
}

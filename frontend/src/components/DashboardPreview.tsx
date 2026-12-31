'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useStill } from '@/lib/useStill';
import { Reveal, RevealItem } from './Reveal';

const SCORE = 88;
const CHECKS = [
  { title: 'QR code vs printed text', note: 'The names do not match', failed: true },
  { title: 'Pixel tampering', note: 'Two areas were pasted in', failed: true },
  { title: 'Number and field rules', note: 'Aadhaar checksum is valid', failed: false },
  { title: 'Image quality', note: 'Readable, sharp and large enough', failed: false },
];

function DashboardPreviewView({ still }: { still: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center 0.6'] });
  const scale = useTransform(scrollYProgress, [0, 1], [still ? 1 : 0.92, 1]);
  const bar = useTransform(scrollYProgress, [0.4, 1], [still ? SCORE / 100 : 0, SCORE / 100]);
  const score = useTransform(bar, (value) => Math.round(value * 100));
  return (
    <motion.figure ref={ref} style={{ scale }} className="glass-1 mx-auto max-w-7xl rounded-3xl p-4 sm:p-8">
      <figcaption className="mb-8 flex items-center justify-between gap-4 px-2 text-sm text-stone-600">
        <span className="font-semibold text-stone-900">What a result looks like</span>
        <span>Sample data</span>
      </figcaption>
      <div className="grid gap-4 sm:gap-8 lg:grid-cols-5">
        <div className="glass-2 flex flex-col justify-between rounded-2xl p-8 lg:col-span-2">
          <div>
            <p className="type-display text-5xl text-red-700">Forged</p>
            <p className="mt-2 text-base text-stone-600">Strong evidence of a problem</p>
          </div>
          <div className="mt-16">
            <p className="flex items-baseline gap-2"><motion.span className="text-4xl font-semibold tabular-nums text-stone-900">{score}</motion.span><span className="text-sm text-stone-600">out of 100 risk</span></p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-stone-100"><motion.div style={{ scaleX: bar }} className="h-full origin-left rounded-full bg-red-500" /></div>
          </div>
        </div>
        <Reveal className="space-y-2 lg:col-span-3">
          {CHECKS.map(({ title, note, failed }) => (
            <RevealItem key={title} className="glass-2 flex items-center justify-between gap-4 rounded-xl px-6 py-4">
              <div>
                <p className="text-base font-semibold text-stone-900">{title}</p>
                <p className="text-sm text-stone-600">{note}</p>
              </div>
              <span className={`text-sm font-semibold ${failed ? 'text-red-700' : 'text-green-700'}`}>{failed ? 'Failed' : 'Passed'}</span>
            </RevealItem>
          ))}
        </Reveal>
      </div>
    </motion.figure>
  );
}

/** A sample result, laid out like the real one in the dashboard. */
export default function DashboardPreview() {
  const still = useStill();
  // The key remounts it, because useTransform keeps the ranges from its first render.
  return <DashboardPreviewView key={String(still)} still={still} />;
}

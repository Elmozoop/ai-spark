'use client';

import { useState } from 'react';
import Image from 'next/image';

const SAMPLES = [
  { id: 'genuine', label: 'Untouched card' },
  { id: 'suspicious', label: 'Saved in Photoshop' },
  { id: 'forged', label: 'Name and photo swapped' },
];

/** Lets someone try the scanner without a document of their own. */
export default function SamplePicker({ onPick, onError }: { onPick: (file: File) => void; onError: (message: string) => void }) {
  const [loading, setLoading] = useState<string | null>(null);

  const pick = async (id: string) => {
    setLoading(id);
    try {
      const response = await fetch(`/samples/${id}.jpg`);
      if (!response.ok) throw new Error();
      onPick(new File([await response.blob()], `sample-${id}.jpg`, { type: 'image/jpeg' }));
    } catch {
      onError('The sample could not be loaded. Please try again.');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="mt-12 w-full max-w-2xl border-t border-stone-200 pt-8">
      <p className="mb-4 text-center text-sm text-stone-600">No document at hand? Try a sample.</p>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {SAMPLES.map(({ id, label }) => (
          <button key={id} onClick={() => void pick(id)} disabled={loading !== null} className="press group rounded-xl p-2 text-left hover:bg-stone-100 disabled:opacity-60">
            <span className="block overflow-hidden rounded-lg">
              <Image src={`/samples/${id}.jpg`} alt="" width={240} height={152} className="w-full transition-transform duration-500 ease-out group-hover:scale-110" />
            </span>
            <span className="mt-2 block text-center text-xs font-medium text-stone-700">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Shown when WebGL is not available. A sample ID on a light table, with one glass sheet lifted off it for each check.
 * Drawn on a 640 by 400 canvas, so every sheet lines up with the document below it.
 */

const LINES = [
  { y: 128, w: 216 },
  { y: 176, w: 160 },
  { y: 224, w: 96 },
];

/* A fixed pattern that looks like a QR code but encodes nothing. */
const QR = ['1110111', '1010101', '1110011', '0001100', '1101011', '1010110', '1110101'];

function Sheet({ n, className = '', children }: { n: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`sheet ${className}`} style={{ '--n': n } as React.CSSProperties}>
      <svg viewBox="0 0 640 400" className="h-full w-full">{children}</svg>
    </div>
  );
}

export default function LightTableFallback() {
  return (
    <div aria-hidden="true" className="light-table relative aspect-[8/5] w-full">
      {/* The document, with the wavy line work used on security paper */}
      <Sheet n={0} className="glass-2">
        <g fill="none" stroke="var(--lamp)" strokeOpacity="0.28">
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M0 ${280 + i * 8} C 160 ${200 + i * 14}, 320 ${392 - i * 10}, 640 ${248 + i * 10}`} />
          ))}
        </g>
        <rect x="40" y="40" width="224" height="16" rx="8" fill="currentColor" opacity="0.7" />
        <rect x="40" y="104" width="136" height="168" rx="16" fill="currentColor" opacity="0.14" />
        <circle cx="108" cy="168" r="32" fill="currentColor" opacity="0.4" />
        <path d="M56 272 a52 48 0 0 1 104 0z" fill="currentColor" opacity="0.4" />
        {LINES.map(({ y, w }) => <rect key={y} x="208" y={y} width={w} height="16" rx="8" fill="currentColor" opacity="0.5" />)}
        <g fill="currentColor" opacity="0.8">
          {QR.flatMap((row, r) => [...row].map((on, c) => on === '1' && <rect key={`${r}-${c}`} x={472 + c * 16} y={232 + r * 16} width="16" height="16" />))}
        </g>
      </Sheet>
      {/* Text and QR code: what the reader found */}
      <Sheet n={1} className="glass-1">
        <g fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2">
          {LINES.map(({ y, w }) => <rect key={y} x="200" y={y - 8} width={w + 16} height="32" rx="8" />)}
          <rect x="464" y="224" width="128" height="128" rx="8" />
        </g>
        <path d="M424 136 H528 V224" fill="none" stroke="var(--lamp)" strokeWidth="2" strokeDasharray="8 8" />
      </Sheet>
      {/* Pixels: the blocks that do not share the document's history */}
      <Sheet n={2} className="glass-1">
        {Array.from({ length: 14 * 3 }, (_, i) => (
          <rect key={i} x={200 + (i % 14) * 16} y={112 + Math.floor(i / 14) * 16} width="14" height="14" rx="2" fill="var(--lamp)" opacity={0.35 + ((i * 7) % 11) / 18} />
        ))}
        <rect x="192" y="104" width="240" height="64" rx="8" fill="none" stroke="var(--lamp)" strokeWidth="2" />
      </Sheet>
    </div>
  );
}

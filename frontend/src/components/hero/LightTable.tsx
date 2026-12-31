'use client';

import { useEffect, useRef, useState } from 'react';
import { createRenderer, type Frame } from './renderer';
import LightTableFallback from './LightTableFallback';

/* Where the lamp rests: over the edited name, so the idle picture already tells the story. */
const REST = { wide: { x: 0.68, y: 0.36 }, narrow: { x: 0.52, y: 0.2 } };

/**
 * The hero picture. The pointer is a lamp: moving it over the ID makes the edited part glow.
 * Scrolling pulls the sheets apart. It draws only while something is moving and it is on screen.
 */
export default function LightTable() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: ReturnType<typeof createRenderer>;
    try {
      renderer = createRenderer(canvas);
    } catch {
      // Set after this effect, because the fallback replaces the canvas.
      const timer = setTimeout(() => setFailed(true));
      return () => clearTimeout(timer);
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const readTheme = (): Frame['theme'] => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    const rest = () => (canvas.clientWidth < canvas.clientHeight ? REST.narrow : REST.wide);
    const start = rest();
    const target: Frame = { lampX: start.x, lampY: start.y, lift: 1, turnX: 0, turnY: 0, fade: 1, theme: readTheme() };
    const current: Frame = still ? { ...target } : { ...target, lift: 0, fade: 0 };
    let frame = 0;
    let visible = true;
    let last = 0;

    const tick = (now: number) => {
      frame = 0;
      const elapsed = Math.min(now - last, 50);
      last = now;
      let moving = false;
      for (const key of ['lampX', 'lampY', 'lift', 'turnX', 'turnY', 'fade'] as const) {
        const gap = target[key] - current[key];
        if (still || Math.abs(gap) < 0.0005) current[key] = target[key];
        else {
          // Same speed at any refresh rate. The sheets lift slower than the lamp moves.
          current[key] += gap * (1 - Math.exp(-elapsed / (key === 'lift' ? 320 : 140)));
          moving = true;
        }
      }
      current.theme = target.theme;
      renderer.draw(current);
      if (moving && visible) request();
    };
    const request = () => {
      if (frame || !visible) return;
      if (performance.now() - last > 100) last = performance.now() - 16;
      frame = requestAnimationFrame(tick);
    };

    const onPointer = (event: PointerEvent) => {
      if (still || event.pointerType === 'touch') return;
      const box = canvas.getBoundingClientRect();
      if (event.clientY > box.bottom) return;
      target.lampX = (event.clientX - box.left) / box.width;
      target.lampY = (event.clientY - box.top) / box.height;
      target.turnX = target.lampX - 0.5;
      target.turnY = target.lampY - 0.5;
      request();
    };
    const onLeave = () => {
      const { x, y } = rest();
      Object.assign(target, { lampX: x, lampY: y, turnX: 0, turnY: 0 });
      request();
    };
    const onScroll = () => {
      if (still) return;
      const progress = Math.min(Math.max(window.scrollY / canvas.clientHeight, 0), 1);
      target.lift = 1 + progress * 2.4;
      target.fade = 1 - progress * 0.5;
      request();
    };
    const onLost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };

    const theme = new MutationObserver(() => { target.theme = readTheme(); request(); });
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    const size = new ResizeObserver(() => { onLeave(); });
    size.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; request(); });
    seen.observe(canvas);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('webglcontextlost', onLost);
    onScroll();
    request();

    return () => {
      cancelAnimationFrame(frame);
      theme.disconnect();
      size.disconnect();
      seen.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('webglcontextlost', onLost);
      renderer.destroy();
    };
  }, []);

  if (failed) {
    return (
      <div className="absolute -right-24 top-32 w-[32rem] sm:-right-16 sm:w-[40rem] lg:-right-24 lg:top-48 lg:w-[56rem] xl:-right-16 xl:w-[64rem]">
        <LightTableFallback />
      </div>
    );
  }
  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

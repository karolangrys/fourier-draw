import { useEffect, useRef } from 'react';
import { drawSpectrum, SPECTRUM_K_MAX } from '@/renderer/drawSpectrum';
import { useFourierStore } from '@/store/useFourierStore';

const HEIGHT = 92;

/** Amplitude spectrum (log scale) with the N terms in use highlighted. */
export function SpectrumChart() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spectrum = useFourierStore((s) => s.spectrum);
  const mode = useFourierStore((s) => s.mode);
  const n = useFourierStore((s) => s.epicycleCount);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !spectrum) return;
    const width = canvas.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(HEIGHT * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSpectrum(ctx, width, HEIGHT, spectrum, mode, n);
  }, [spectrum, mode, n]);

  if (!spectrum) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Spectrum</h2>
        <span className="text-[11px] text-slate-500">
          |amplitude|, log · {mode === 'complex' ? `|k| ≤ ${SPECTRUM_K_MAX}` : (
            <>
              <span className="text-sky-400">x</span> / <span className="text-orange-400">y</span>, k ≤ {SPECTRUM_K_MAX}
            </>
          )}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="w-full"
        style={{ height: HEIGHT }}
        role="img"
        aria-label={`Amplitude spectrum with ${n} terms in use`}
      />
    </section>
  );
}

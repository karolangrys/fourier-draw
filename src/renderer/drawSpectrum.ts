import type { Epicycle, RenderMode, Spectrum } from '@/domain/types';
import { theme } from './theme';

/** Highest |k| shown in the chart. */
export const SPECTRUM_K_MAX = 64;
const DYNAMIC_RANGE = 1e-4;

const COLORS = {
  axis: 'rgba(148, 163, 184, 0.35)',
  label: 'rgba(148, 163, 184, 0.8)',
  unused: 'rgba(100, 116, 139, 0.45)',
  complex: theme.trail,
  dualX: 'rgba(56, 189, 248, 0.95)',
  dualY: 'rgba(249, 115, 22, 0.85)',
};

/**
 * Amplitude spectrum on a log scale for frequencies |k| ≤ 64, with the N terms currently in use highlighted.
 * Complex mode: k = −64..64. Dual X/Y: k = 1..64 with the X (cyan) and Y (orange) spectra side by side.
 */
export function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spectrum: Spectrum,
  mode: RenderMode,
  epicycleCount: number,
): void {
  ctx.clearRect(0, 0, width, height);
  const labelHeight = 12;
  const plotHeight = height - labelHeight - 2;
  const baseline = plotHeight;

  const all = mode === 'complex' ? spectrum.complex : [...spectrum.dualX, ...spectrum.dualY];
  const maxAmp = all.reduce((m, e) => Math.max(m, e.amp), 0) || 1;
  const minLog = Math.log10(maxAmp * DYNAMIC_RANGE);
  const range = Math.log10(maxAmp) - minLog;
  const barHeight = (amp: number) => (amp <= 0 ? 0 : Math.max(0, ((Math.log10(amp) - minLog) / range) * plotHeight));

  ctx.fillStyle = COLORS.axis;
  ctx.fillRect(0, baseline, width, 1);

  if (mode === 'complex') {
    const slots = SPECTRUM_K_MAX * 2 + 1;
    const slot = width / slots;
    drawBars(ctx, spectrum.complex, epicycleCount, (k) => (k + SPECTRUM_K_MAX) * slot, Math.max(1, slot - 0.6), baseline, barHeight, COLORS.complex);
    labels(ctx, width, height, [`−${SPECTRUM_K_MAX}`, '0', `${SPECTRUM_K_MAX}`]);
  } else {
    const slot = width / SPECTRUM_K_MAX;
    const bar = Math.max(1, slot / 2 - 0.4);
    drawBars(ctx, spectrum.dualX, Math.ceil(epicycleCount / 2), (k) => (k - 1) * slot, bar, baseline, barHeight, COLORS.dualX);
    drawBars(ctx, spectrum.dualY, Math.floor(epicycleCount / 2), (k) => (k - 1) * slot + slot / 2, bar, baseline, barHeight, COLORS.dualY);
    labels(ctx, width, height, ['1', `${SPECTRUM_K_MAX / 2}`, `${SPECTRUM_K_MAX}`]);
  }
}

function drawBars(
  ctx: CanvasRenderingContext2D,
  terms: readonly Epicycle[],
  selectedCount: number,
  xOf: (k: number) => number,
  barWidth: number,
  baseline: number,
  barHeight: (amp: number) => number,
  color: string,
): void {
  // terms are sorted by amplitude, so rank < selectedCount ⇔ the term is in use.
  terms.forEach((term, rank) => {
    if (Math.abs(term.freq) > SPECTRUM_K_MAX) return;
    const h = barHeight(term.amp);
    if (h <= 0) return;
    ctx.fillStyle = rank < selectedCount ? color : COLORS.unused;
    ctx.fillRect(xOf(term.freq), baseline - h, barWidth, h);
  });
}

function labels(ctx: CanvasRenderingContext2D, width: number, height: number, [left, middle, right]: string[]): void {
  ctx.fillStyle = COLORS.label;
  ctx.font = `10px ${theme.uiFont}`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText(left, 0, height);
  ctx.textAlign = 'center';
  ctx.fillText(middle, width / 2, height);
  ctx.textAlign = 'right';
  ctx.fillText(right, width, height);
  ctx.textAlign = 'left';
}

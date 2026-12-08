import { argumentText, decimal, type FormulaModel, type FormulaTerm } from '@/domain/formula';
import { theme } from './theme';

interface Run {
  text: string;
  script?: 'sup';
  muted?: boolean;
}

/** Up to this many leading terms per line; a series of at most PREVIEW_TERMS + 1 terms is shown whole. */
const PREVIEW_TERMS = 3;

/**
 * Bottom-left overlay: the N readout and the leading terms of the explicit series, with real coefficients
 * (y up, as in the Formula panel). Drawn on the canvas so that it is part of exported videos.
 * `unit` scales all sizes (1 for the live view); terms that do not fit in `maxWidth` are left out.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  height: number,
  formula: FormulaModel,
  epicycleCount: number,
  maxCount: number,
  unit: number,
  maxWidth: number,
): void {
  const left = 24 * unit;
  let baseline = height - 24 * unit;
  const mathSize = 19 * unit;

  const lines =
    formula.mode === 'complex'
      ? [{ lhs: 'z(t)', terms: formula.terms, kind: 'exp' as const }]
      : [
          { lhs: 'x(t)', terms: formula.termsX, kind: 'cos' as const },
          { lhs: 'y(t)', terms: formula.termsY, kind: 'cos' as const },
        ];

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  for (let i = lines.length - 1; i >= 0; i--) {
    const { lhs, terms, kind } = lines[i];
    drawRuns(ctx, fitPreview(ctx, lhs, terms, kind, mathSize, maxWidth - left), left, baseline, mathSize);
    baseline -= mathSize * 1.55;
  }
  ctx.font = `500 ${13 * unit}px ${theme.uiFont}`;
  ctx.fillStyle = theme.overlayMuted;
  ctx.fillText(`N = ${epicycleCount} / ${maxCount}`, left, baseline + 4 * unit);
  ctx.restore();
}

/** The longest preview (fewest terms dropped) that fits in `width`; always at least one term. */
function fitPreview(
  ctx: CanvasRenderingContext2D,
  lhs: string,
  terms: readonly FormulaTerm[],
  kind: 'exp' | 'cos',
  size: number,
  width: number,
): Run[] {
  let count = terms.length <= PREVIEW_TERMS + 1 ? terms.length : PREVIEW_TERMS;
  for (; ; count--) {
    const runs = previewRuns(lhs, terms, kind, count);
    if (count <= 1 || measureRuns(ctx, runs, size) <= width) return runs;
  }
}

function previewRuns(lhs: string, terms: readonly FormulaTerm[], kind: 'exp' | 'cos', count: number): Run[] {
  const runs: Run[] = [{ text: `${lhs} = ` }];
  if (terms.length === 0) {
    runs.push({ text: '0' });
    return runs;
  }
  terms.slice(0, count).forEach((term, i) => {
    const amp = `${i > 0 ? ' + ' : ''}${decimal(term.amp, 3)}`;
    const arg = argumentText(term.freq, term.phase);
    if (kind === 'exp') runs.push({ text: `${amp} e` }, { text: `i(${arg})`, script: 'sup' });
    else runs.push({ text: `${amp} cos(${arg})` });
  });
  if (count < terms.length) {
    runs.push({ text: ' + …' }, { text: `   ${terms.length} terms`, muted: true });
  }
  return runs;
}

function runFont(run: Run, size: number): { font: string; size: number } {
  const fontSize = run.script ? size * 0.66 : run.muted ? size * 0.68 : size;
  const font = run.muted ? `500 ${fontSize}px ${theme.uiFont}` : `italic ${fontSize}px ${theme.mathFont}`;
  return { font, size: fontSize };
}

function measureRuns(ctx: CanvasRenderingContext2D, runs: readonly Run[], size: number): number {
  let width = 0;
  for (const run of runs) {
    ctx.font = runFont(run, size).font;
    width += ctx.measureText(run.text).width + (run.script ? size * 0.04 : 0);
  }
  return width;
}

function drawRuns(ctx: CanvasRenderingContext2D, runs: readonly Run[], x: number, y: number, size: number): void {
  let cursor = x;
  for (const run of runs) {
    const dy = run.script === 'sup' ? -size * 0.42 : 0;
    ctx.font = runFont(run, size).font;
    ctx.fillStyle = run.muted ? theme.overlayMuted : theme.overlayText;
    ctx.fillText(run.text, cursor, y + dy);
    cursor += ctx.measureText(run.text).width + (run.script ? size * 0.04 : 0);
  }
}

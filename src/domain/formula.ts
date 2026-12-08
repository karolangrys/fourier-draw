import type { EpicycleSelection, Point2D } from './types';

/**
 * The explicit Fourier series of the current shape, in the usual math convention: y axis pointing UP
 * (the canvas uses y down). With y up, a positive frequency is a counter-clockwise rotation on screen,
 * matching the usual intuition.
 *
 *   complex:  z(t) = c₀ + Σ A·e^{i(kt + φ)}
 *   dual-xy:  x(t) = x₀ + Σ A·cos(kt + φ),   y(t) = y₀ + Σ B·cos(kt + ψ)
 *
 * The shape is normalized to [−1, 1] and t runs over [0, 2π).
 */
export interface FormulaTerm {
  amp: number;
  freq: number;
  phase: number;
}

export type FormulaModel =
  | { mode: 'complex'; dc: Point2D; terms: FormulaTerm[] }
  | { mode: 'dual-xy'; dc: Point2D; termsX: FormulaTerm[]; termsY: FormulaTerm[] };

export function buildFormula(selection: EpicycleSelection, dc: Point2D): FormulaModel {
  const mathDc = { x: dc.x, y: -dc.y };
  if (selection.mode === 'complex') {
    // Flipping y conjugates the curve: c·e^{ikt} → conj(c)·e^{-ikt}.
    return {
      mode: 'complex',
      dc: mathDc,
      terms: selection.terms.map((e) => ({ amp: e.amp, freq: -e.freq, phase: wrapPhase(-e.phase) })),
    };
  }
  return {
    mode: 'dual-xy',
    dc: mathDc,
    termsX: selection.termsX.map((e) => ({ amp: e.amp, freq: e.freq, phase: wrapPhase(e.phase) })),
    // −B·cos(θ) = B·cos(θ + π)
    termsY: selection.termsY.map((e) => ({ amp: e.amp, freq: e.freq, phase: wrapPhase(e.phase + Math.PI) })),
  };
}

/** Evaluates the formula (y up). Used to check that what is shown is exactly what is drawn. */
export function evaluateFormula(model: FormulaModel, t: number): Point2D {
  let x = model.dc.x;
  let y = model.dc.y;
  if (model.mode === 'complex') {
    for (const { amp, freq, phase } of model.terms) {
      x += amp * Math.cos(freq * t + phase);
      y += amp * Math.sin(freq * t + phase);
    }
  } else {
    for (const { amp, freq, phase } of model.termsX) x += amp * Math.cos(freq * t + phase);
    for (const { amp, freq, phase } of model.termsY) y += amp * Math.cos(freq * t + phase);
  }
  return { x, y };
}

export function wrapPhase(phase: number): number {
  const wrapped = phase - 2 * Math.PI * Math.round(phase / (2 * Math.PI));
  return wrapped <= -Math.PI ? wrapped + 2 * Math.PI : wrapped;
}

/** Fixed-point decimal with `significant` significant digits, never in exponent notation. */
export function decimal(value: number, significant: number): string {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-15) return '0';
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const digits = Math.min(20, Math.max(0, significant - 1 - magnitude));
  const text = value.toFixed(digits);
  return digits > 0 ? text.replace(/\.?0+$/, '') : text;
}

const UNICODE_MINUS = '−';

/** "3t + 1.20", "−t − 0.41", "5t" — the argument kt + φ for display. */
export function argumentText(freq: number, phase: number, phaseDecimals = 2, minus = UNICODE_MINUS): string {
  const k = Math.abs(freq) === 1 ? '' : String(Math.abs(freq));
  const head = `${freq < 0 ? minus : ''}${k}t`;
  const rounded = Number(phase.toFixed(phaseDecimals));
  if (rounded === 0) return head;
  return `${head} ${rounded < 0 ? minus : '+'} ${Math.abs(rounded).toFixed(phaseDecimals)}`;
}

export function termCount(model: FormulaModel): number {
  return model.mode === 'complex' ? model.terms.length : model.termsX.length + model.termsY.length;
}

const LATEX_TERMS_PER_LINE = 4;
/** DC parts below this are rounding noise (the shape is centered on its mean). */
export const DC_EPSILON = 1e-9;

/** LaTeX (amsmath `aligned`), four terms per line. */
export function toLatex(model: FormulaModel): string {
  const amp = (a: number) => decimal(a, 4);
  const arg = (f: FormulaTerm) => argumentText(f.freq, f.phase, 3, '-');
  if (model.mode === 'complex') {
    const dc = Math.hypot(model.dc.x, model.dc.y) > DC_EPSILON ? [`(${decimal(model.dc.x, 4)} ${model.dc.y < 0 ? '-' : '+'} ${decimal(Math.abs(model.dc.y), 4)}i)`] : [];
    const terms = [...dc, ...model.terms.map((f) => `${amp(f.amp)}\\,e^{i(${arg(f)})}`)];
    return `\\begin{aligned}\n${latexLines('z(t)', terms)}\n\\end{aligned}`;
  }
  const xs = [...dcTerm(model.dc.x), ...model.termsX.map((f) => `${amp(f.amp)}\\cos(${arg(f)})`)];
  const ys = [...dcTerm(model.dc.y), ...model.termsY.map((f) => `${amp(f.amp)}\\cos(${arg(f)})`)];
  return `\\begin{aligned}\n${latexLines('x(t)', xs)} \\\\\n${latexLines('y(t)', ys)}\n\\end{aligned}`;
}

function dcTerm(value: number): string[] {
  return Math.abs(value) > DC_EPSILON ? [decimal(value, 4)] : [];
}

function latexLines(lhs: string, terms: string[]): string {
  if (terms.length === 0) return `${lhs} &= 0`;
  const lines: string[] = [];
  for (let i = 0; i < terms.length; i += LATEX_TERMS_PER_LINE) {
    const chunk = terms.slice(i, i + LATEX_TERMS_PER_LINE).join(' + ');
    lines.push(i === 0 ? `${lhs} &= ${chunk}` : `&\\quad + ${chunk}`);
  }
  return lines.join(' \\\\\n').replace(/\+ -/g, '- ');
}

/**
 * Desmos rejects long explicit sums (somewhere past ~600 terms, depending on the digits), so above this
 * many terms per coordinate a sum is written as Σ over lists: total(A·cos(2πt·K + P)).
 */
export const DESMOS_EXPLICIT_MAX_TERMS = 150;

/**
 * Desmos parametric curve (paste into desmos.com/calculator). Uses 2πt so the default parameter range
 * 0 ≤ t ≤ 1 draws exactly one loop.
 */
export function toDesmos(model: FormulaModel): string {
  const [x, y] =
    model.mode === 'complex'
      ? [desmosSum(model.dc.x, model.terms, 'cos'), desmosSum(model.dc.y, model.terms, 'sin')]
      : [desmosSum(model.dc.x, model.termsX, 'cos'), desmosSum(model.dc.y, model.termsY, 'cos')];
  return `\\left(${x},${y}\\right)`;
}

function desmosSum(dc: number, terms: readonly FormulaTerm[], fn: 'cos' | 'sin'): string {
  const parts = Math.abs(dc) > DC_EPSILON ? [decimal(dc, 5)] : [];
  if (terms.length > DESMOS_EXPLICIT_MAX_TERMS) parts.push(desmosListSum(terms, fn));
  else parts.push(...terms.map((f) => desmosTerm(f, fn)));
  return parts.length === 0 ? '0' : parts.join('+');
}

function desmosTerm(f: FormulaTerm, fn: 'cos' | 'sin'): string {
  const k = f.freq === 1 ? '' : f.freq === -1 ? '-' : `${f.freq}\\cdot`;
  const phase = decimal(f.phase, 5);
  const shift = phase === '0' ? '' : phase.startsWith('-') ? phase : `+${phase}`;
  return `${decimal(f.amp, 5)}\\${fn}\\left(${k}2\\pi t${shift}\\right)`;
}

/** Σ over lists; Desmos broadcasts cos over the lists and total() adds them up. */
function desmosListSum(terms: readonly FormulaTerm[], fn: 'cos' | 'sin'): string {
  const list = (values: string[]) => `\\left[${values.join(',')}\\right]`;
  const amps = list(terms.map((f) => decimal(f.amp, 5)));
  const freqs = list(terms.map((f) => String(f.freq)));
  const phases = list(terms.map((f) => decimal(f.phase, 5)));
  return `\\operatorname{total}\\left(${amps}\\${fn}\\left(2\\pi t\\cdot${freqs}+${phases}\\right)\\right)`;
}

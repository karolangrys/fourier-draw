import { fft, isPowerOfTwo } from './fft';
import type { Epicycle, EpicycleSelection, Point2D, RenderMode, Spectrum } from './types';

/** Largest valid N for a spectrum: M - 2 in both modes. */
export function maxEpicycleCount(spectrum: Spectrum): number {
  return spectrum.complex.length;
}

/**
 * N is the total number of circles on screen. Complex mode takes the N largest terms;
 * Dual X/Y gives ⌈N/2⌉ terms to the X chain and ⌊N/2⌋ to the Y chain.
 */
export function selectEpicycles(spectrum: Spectrum, mode: RenderMode, n: number): EpicycleSelection {
  const count = clampCount(n, maxEpicycleCount(spectrum));
  if (mode === 'complex') return { mode, terms: spectrum.complex.slice(0, count) };
  return {
    mode,
    termsX: spectrum.dualX.slice(0, Math.ceil(count / 2)),
    termsY: spectrum.dualY.slice(0, Math.floor(count / 2)),
  };
}

export function clampCount(n: number, max: number): number {
  return Math.max(1, Math.min(max, Math.round(n)));
}

/**
 * Joint positions of an epicycle chain at time t, relative to the chain origin:
 * [x0, y0, x1, y1, …], starting at (0, 0), one joint per term plus the origin.
 * With `quarterTurn` every phasor is multiplied by i (rotated by +π/2), which is how the
 * Dual X/Y "Y" chain is drawn: its tip's vertical coordinate equals Σ amp·cos(kt + φ).
 */
export function chainJoints(
  terms: readonly Epicycle[],
  t: number,
  quarterTurn = false,
  out?: Float64Array,
): Float64Array {
  const size = (terms.length + 1) * 2;
  const joints = out && out.length >= size ? out : new Float64Array(size);
  let x = 0;
  let y = 0;
  joints[0] = 0;
  joints[1] = 0;
  for (let i = 0; i < terms.length; i++) {
    const { freq, amp, phase } = terms[i];
    const angle = freq * t + phase;
    const c = amp * Math.cos(angle);
    const s = amp * Math.sin(angle);
    if (quarterTurn) {
      x -= s;
      y += c;
    } else {
      x += c;
      y += s;
    }
    joints[2 * i + 2] = x;
    joints[2 * i + 3] = y;
  }
  return joints;
}

/** The pen position (reconstructed shape point) at time t. */
export function evaluatePen(selection: EpicycleSelection, dc: Point2D, t: number): Point2D {
  if (selection.mode === 'complex') {
    let x = dc.x;
    let y = dc.y;
    for (const { freq, amp, phase } of selection.terms) {
      const angle = freq * t + phase;
      x += amp * Math.cos(angle);
      y += amp * Math.sin(angle);
    }
    return { x, y };
  }
  return {
    x: dc.x + cosineSum(selection.termsX, t),
    y: dc.y + cosineSum(selection.termsY, t),
  };
}

function cosineSum(terms: readonly Epicycle[], t: number): number {
  let sum = 0;
  for (const { freq, amp, phase } of terms) sum += amp * Math.cos(freq * t + phase);
  return sum;
}

/**
 * Evaluates w(t_r) = Σ amp·e^(i(k·t_r + φ)) at t_r = 2πr/R for r = 0..R-1 with one inverse FFT
 * (zero-padded spectrum). R must be a power of two larger than 2·max|k|.
 */
export function phasorSum(terms: readonly Epicycle[], resolution: number): { re: Float64Array; im: Float64Array } {
  if (!isPowerOfTwo(resolution)) throw new Error(`phasorSum: resolution ${resolution} is not a power of two`);
  const re = new Float64Array(resolution);
  const im = new Float64Array(resolution);
  for (const { freq, amp, phase } of terms) {
    if (Math.abs(freq) * 2 >= resolution) throw new Error('phasorSum: resolution too low for frequency');
    const index = ((freq % resolution) + resolution) % resolution;
    re[index] += amp * Math.cos(phase);
    im[index] += amp * Math.sin(phase);
  }
  fft(re, im, true);
  return { re, im };
}

/** The reconstructed loop for the selected epicycles, sampled at R uniformly spaced values of t. */
export function trailCurve(
  selection: EpicycleSelection,
  dc: Point2D,
  resolution: number,
): { xs: Float64Array; ys: Float64Array } {
  if (selection.mode === 'complex') {
    const { re, im } = phasorSum(selection.terms, resolution);
    for (let r = 0; r < resolution; r++) {
      re[r] += dc.x;
      im[r] += dc.y;
    }
    return { xs: re, ys: im };
  }
  const xs = phasorSum(selection.termsX, resolution).re;
  const ys = phasorSum(selection.termsY, resolution).re;
  for (let r = 0; r < resolution; r++) {
    xs[r] += dc.x;
    ys[r] += dc.y;
  }
  return { xs, ys };
}

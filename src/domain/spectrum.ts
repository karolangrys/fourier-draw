import { fft, isPowerOfTwo } from './fft';
import type { Epicycle, Point2D, Spectrum } from './types';

/**
 * Computes both the complex spectrum and the one-sided Dual X/Y spectra of a closed loop of M points
 * (M a power of two) with a single complex FFT.
 *
 * Normalization: C_k = (1/M) Σ s[n] e^(-2πi·kn/M).
 * The real-signal spectra are recovered from Z = FFT(x + i·y):
 *   X_k = (Z_k + conj(Z_{M-k})) / 2,   Y_k = (Z_k - conj(Z_{M-k})) / (2i)
 */
export function computeSpectrum(points: readonly Point2D[]): Spectrum {
  const m = points.length;
  if (m < 4 || !isPowerOfTwo(m)) throw new Error(`computeSpectrum: M=${m} must be a power of two ≥ 4`);

  const re = new Float64Array(m);
  const im = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    re[i] = points[i].x;
    im[i] = points[i].y;
  }
  fft(re, im);
  const inv = 1 / m;
  for (let i = 0; i < m; i++) {
    re[i] *= inv;
    im[i] *= inv;
  }

  const half = m / 2;
  const complex: Epicycle[] = [];
  for (let k = 1; k < m; k++) {
    if (k === half) continue; // Nyquist: direction-ambiguous, negligible for smooth curves
    complex.push(toEpicycle(k < half ? k : k - m, re[k], im[k], 1));
  }

  const dualX: Epicycle[] = [];
  const dualY: Epicycle[] = [];
  for (let k = 1; k < half; k++) {
    const aRe = re[k];
    const aIm = im[k];
    const bRe = re[m - k];
    const bIm = -im[m - k]; // conj(Z_{M-k})
    dualX.push(toEpicycle(k, (aRe + bRe) / 2, (aIm + bIm) / 2, 2));
    // (a - b) / (2i) = ((aIm - bIm) - i(aRe - bRe)) / 2
    dualY.push(toEpicycle(k, (aIm - bIm) / 2, -(aRe - bRe) / 2, 2));
  }

  return {
    complex: complex.sort(byAmplitude),
    dualX: dualX.sort(byAmplitude),
    dualY: dualY.sort(byAmplitude),
    dc: { x: re[0], y: im[0] },
    sampleCount: m,
  };
}

function toEpicycle(freq: number, cRe: number, cIm: number, gain: number): Epicycle {
  return { freq, amp: gain * Math.hypot(cRe, cIm), phase: Math.atan2(cIm, cRe) };
}

function byAmplitude(a: Epicycle, b: Epicycle): number {
  return b.amp - a.amp || Math.abs(a.freq) - Math.abs(b.freq) || a.freq - b.freq;
}

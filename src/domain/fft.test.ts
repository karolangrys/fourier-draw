import { describe, expect, it } from 'vitest';
import { fft, naiveDft } from './fft';

function randomArray(n: number, seed: number): Float64Array {
  let s = seed;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    out[i] = s / 4294967296 - 0.5;
  }
  return out;
}

describe('fft', () => {
  it('matches the naive DFT', () => {
    for (const n of [4, 8, 64, 256]) {
      const re = randomArray(n, n);
      const im = randomArray(n, n + 1);
      const expected = naiveDft(re, im);
      fft(re, im);
      for (let k = 0; k < n; k++) {
        expect(re[k]).toBeCloseTo(expected.re[k], 9);
        expect(im[k]).toBeCloseTo(expected.im[k], 9);
      }
    }
  });

  it('inverse FFT restores the signal (after 1/N scaling)', () => {
    const n = 1024;
    const re = randomArray(n, 7);
    const im = randomArray(n, 8);
    const originalRe = re.slice();
    const originalIm = im.slice();
    fft(re, im);
    fft(re, im, true);
    for (let i = 0; i < n; i++) {
      expect(re[i] / n).toBeCloseTo(originalRe[i], 12);
      expect(im[i] / n).toBeCloseTo(originalIm[i], 12);
    }
  });

  it('rejects lengths that are not powers of two', () => {
    expect(() => fft(new Float64Array(6), new Float64Array(6))).toThrow();
  });
});

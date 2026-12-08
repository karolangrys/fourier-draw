/**
 * In-place iterative radix-2 FFT on split real/imaginary arrays.
 *
 * Forward: X[k] = Σ x[n] · e^(-2πi·kn/N)
 * Inverse: x[n] = Σ X[k] · e^(+2πi·kn/N)   (no 1/N factor; callers normalize)
 */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  if (im.length !== n) throw new Error('fft: re and im must have equal length');
  if (!isPowerOfTwo(n)) throw new Error(`fft: length ${n} is not a power of two`);

  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = (sign * 2 * Math.PI) / len;
    for (let j = 0; j < half; j++) {
      // Twiddles computed directly (not by recurrence) to avoid accumulating rounding error.
      const wRe = Math.cos(step * j);
      const wIm = Math.sin(step * j);
      for (let i = j; i < n; i += len) {
        const k = i + half;
        const vRe = re[k] * wRe - im[k] * wIm;
        const vIm = re[k] * wIm + im[k] * wRe;
        re[k] = re[i] - vRe;
        im[k] = im[i] - vIm;
        re[i] += vRe;
        im[i] += vIm;
      }
    }
  }
}

/** Naive O(N²) DFT with the same convention as {@link fft}. Used as a test oracle. */
export function naiveDft(
  re: Float64Array,
  im: Float64Array,
  inverse = false,
): { re: Float64Array; im: Float64Array } {
  const n = re.length;
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  const sign = inverse ? 1 : -1;
  for (let k = 0; k < n; k++) {
    let sumRe = 0;
    let sumIm = 0;
    for (let t = 0; t < n; t++) {
      const angle = (sign * 2 * Math.PI * ((k * t) % n)) / n;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      sumRe += re[t] * c - im[t] * s;
      sumIm += re[t] * s + im[t] * c;
    }
    outRe[k] = sumRe;
    outIm[k] = sumIm;
  }
  return { re: outRe, im: outIm };
}

export function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

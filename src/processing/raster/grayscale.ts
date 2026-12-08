import type { RasterImage } from './types';

/**
 * Per-pixel "lightness" in 0..255 where dark = foreground candidate.
 * Images with meaningful transparency use 255 − alpha, so a logo on a transparent background is detected
 * regardless of its color; opaque images use Rec. 601 luma.
 */
export function toLuminance(image: RasterImage): Uint8Array {
  const { width, height, data } = image;
  const count = width * height;
  const out = new Uint8Array(count);
  const useAlpha = transparentFraction(image) > 0.05;
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    out[i] = useAlpha ? 255 - data[o + 3] : Math.round(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]);
  }
  return out;
}

function transparentFraction(image: RasterImage): number {
  const count = image.width * image.height;
  if (count === 0) return 0;
  let transparent = 0;
  for (let i = 3; i < image.data.length; i += 4) if (image.data[i] < 250) transparent++;
  return transparent / count;
}

/** Otsu's method: the threshold that maximizes between-class variance of the histogram. */
export function otsuThreshold(luminance: Uint8Array): number {
  const histogram = new Float64Array(256);
  for (const v of luminance) histogram[v]++;
  const total = luminance.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * histogram[i];

  let sumBackground = 0;
  let weightBackground = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    weightBackground += histogram[t];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += t * histogram[t];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;
    const between = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (between > best) {
      best = between;
      threshold = t + 1; // values < threshold are "dark"
    }
  }
  return threshold;
}

/**
 * Suggests whether to invert: if the image border is mostly dark, the background is probably dark and the
 * shape light, so foreground should be the light pixels.
 */
export function suggestInvert(luminance: Uint8Array, width: number, height: number, threshold: number): boolean {
  let dark = 0;
  let total = 0;
  const visit = (x: number, y: number) => {
    total++;
    if (luminance[y * width + x] < threshold) dark++;
  };
  for (let x = 0; x < width; x++) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    visit(0, y);
    visit(width - 1, y);
  }
  return total > 0 && dark / total > 0.5;
}

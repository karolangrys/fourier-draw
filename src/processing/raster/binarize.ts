import type { BinaryImage } from './types';

/**
 * Foreground = luminance below the threshold (dark), or above it when inverted.
 * The result is padded with a 1-pixel background border so tracers never leave the image.
 */
export function binarize(
  luminance: Uint8Array,
  width: number,
  height: number,
  threshold: number,
  invert: boolean,
): BinaryImage {
  const paddedWidth = width + 2;
  const paddedHeight = height + 2;
  const data = new Uint8Array(paddedWidth * paddedHeight);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = luminance[y * width + x] < threshold;
      data[(y + 1) * paddedWidth + (x + 1)] = dark !== invert ? 1 : 0;
    }
  }
  return { width: paddedWidth, height: paddedHeight, data };
}

/** Plain RGBA image data, structurally compatible with the DOM ImageData. */
export interface RasterImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** One byte per pixel: 1 = foreground, 0 = background. */
export interface BinaryImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export type RasterInterpretation = 'silhouette' | 'lines';

export interface RasterParams {
  threshold: number;
  invert: boolean;
  interpretation: RasterInterpretation;
  /** Fragments smaller than this fraction of the image area (silhouette) or diagonal-scaled length (lines) are dropped. */
  minFragmentRatio: number;
}

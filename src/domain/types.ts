export interface Point2D {
  x: number;
  y: number;
}

/** One input fragment before resampling: a stroke, an SVG subpath or a traced contour. */
export interface RawPath {
  points: Point2D[];
  /** True for contours and SVG subpaths ending in Z: the last point connects back to the first. */
  closed: boolean;
}

/**
 * Fragments joined into a single closed loop. Segment i runs from points[i] to points[(i + 1) % n];
 * segmentInk[i] tells whether that segment is visible ink (true) or hidden pen-up travel (false).
 */
export interface JoinedPath {
  points: Point2D[];
  segmentInk: boolean[];
}

/** The closed loop consumed by the Fourier transform. */
export interface SampledPath {
  /** Exactly M points, uniform by arc length, centered on the mean, max(|x|, |y|) = 1. */
  points: Point2D[];
  /** Length M; 1 = the segment starting at this sample is ink, 0 = hidden travel. */
  penDown: Uint8Array;
}

export interface Epicycle {
  /** Integer frequency k; negative values occur in complex mode. */
  freq: number;
  /** Radius. */
  amp: number;
  /** Initial angle in radians. */
  phase: number;
}

export type RenderMode = 'dual-xy' | 'complex';

export interface Spectrum {
  /** Sorted by amp descending; DC and Nyquist excluded (M - 2 terms). */
  complex: Epicycle[];
  /** One-sided spectrum of x, k = 1..M/2-1, amplitude doubled, sorted by amp descending. */
  dualX: Epicycle[];
  /** One-sided spectrum of y, k = 1..M/2-1, amplitude doubled, sorted by amp descending. */
  dualY: Epicycle[];
  /** Mean of the samples (≈ 0 after centering), kept for exact reconstruction. */
  dc: Point2D;
  sampleCount: number;
}

/** The epicycles shown for a given N. */
export type EpicycleSelection =
  | { mode: 'complex'; terms: Epicycle[] }
  | { mode: 'dual-xy'; termsX: Epicycle[]; termsY: Epicycle[] };

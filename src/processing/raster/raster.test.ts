import { describe, expect, it } from 'vitest';
import { polylineLength } from '@/domain/geometry';
import { binarize } from './binarize';
import { otsuThreshold, suggestInvert, toLuminance } from './grayscale';
import { traceContours } from './mooreTracer';
import { analyzeRaster, rasterToPaths } from './rasterPipeline';
import { thin, walkSkeleton } from './skeleton';
import type { RasterImage } from './types';

/** Builds a luminance map (0 = black ink, 255 = white paper) from a predicate. */
function lum(width: number, height: number, ink: (x: number, y: number) => boolean): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[y * width + x] = ink(x, y) ? 0 : 255;
  return out;
}

function rgba(width: number, height: number, ink: (x: number, y: number) => boolean, alphaMode = false): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const on = ink(x, y);
      if (alphaMode) {
        data.set([255, 255, 255, on ? 255 : 0], o); // white shape on transparent background
      } else {
        const v = on ? 10 : 245;
        data.set([v, v, v, 255], o);
      }
    }
  }
  return { width, height, data };
}

describe('grayscale', () => {
  it('finds a threshold between the two modes', () => {
    const image = rgba(20, 20, (x) => x < 10);
    const t = otsuThreshold(toLuminance(image));
    expect(t).toBeGreaterThan(10);
    expect(t).toBeLessThanOrEqual(245);
  });

  it('uses alpha for transparent images so white-on-transparent shapes are found', () => {
    const image = rgba(10, 10, (x, y) => x > 2 && x < 7 && y > 2 && y < 7, true);
    const l = toLuminance(image);
    expect(l[5 * 10 + 5]).toBe(0);
    expect(l[0]).toBe(255);
  });

  it('suggests inverting when the border is dark', () => {
    const dark = lum(10, 10, (x, y) => !(x > 2 && x < 7 && y > 2 && y < 7));
    expect(suggestInvert(dark, 10, 10, 128)).toBe(true);
    const light = lum(10, 10, (x, y) => x > 2 && x < 7 && y > 2 && y < 7);
    expect(suggestInvert(light, 10, 10, 128)).toBe(false);
  });
});

describe('traceContours', () => {
  it('traces a filled square as one closed contour around its border pixels', () => {
    const binary = binarize(lum(12, 12, (x, y) => x >= 2 && x <= 9 && y >= 2 && y <= 9), 12, 12, 128, false);
    const contours = traceContours(binary, 1);
    expect(contours).toHaveLength(1);
    // 8×8 square: 28 border pixels
    expect(contours[0].points).toHaveLength(28);
    expect(contours[0].points[0]).toEqual({ x: 2.5, y: 2.5 });
  });

  it('finds the hole of a ring', () => {
    const ring = (x: number, y: number) => {
      const d = Math.hypot(x - 15, y - 15);
      return d <= 12 && d >= 6;
    };
    const contours = traceContours(binarize(lum(31, 31, ring), 31, 31, 128, false), 4);
    expect(contours.filter((c) => !c.isHole)).toHaveLength(1);
    expect(contours.filter((c) => c.isHole)).toHaveLength(1);
  });

  it('separates two blobs and drops ones below the minimum area', () => {
    const image = lum(30, 10, (x, y) => (x >= 1 && x <= 8 && y >= 1 && y <= 8) || (x >= 20 && x <= 21 && y >= 4 && y <= 5));
    expect(traceContours(binarize(image, 30, 10, 128, false), 1)).toHaveLength(2);
    expect(traceContours(binarize(image, 30, 10, 128, false), 10)).toHaveLength(1);
  });
});

describe('skeleton', () => {
  it('thins a thick "L" into one open polyline', () => {
    const image = lum(30, 30, (x, y) => (x >= 4 && x <= 8 && y >= 3 && y <= 26) || (x >= 4 && x <= 25 && y >= 22 && y <= 26));
    const paths = walkSkeleton(thin(binarize(image, 30, 30, 128, false))).filter((p) => p.points.length > 3);
    expect(paths.length).toBeGreaterThanOrEqual(1);
    const longest = Math.max(...paths.map((p) => polylineLength(p.points, false)));
    expect(longest).toBeGreaterThan(30);
  });

  it('walks a cross into several branches meeting at the center', () => {
    const image = lum(31, 31, (x, y) => (Math.abs(x - 15) <= 1 && y >= 2 && y <= 28) || (Math.abs(y - 15) <= 1 && x >= 2 && x <= 28));
    const paths = walkSkeleton(thin(binarize(image, 31, 31, 128, false)));
    const total = paths.reduce((s, p) => s + polylineLength(p.points, false), 0);
    expect(paths.length).toBeGreaterThanOrEqual(2);
    expect(total).toBeGreaterThan(40);
  });
});

describe('rasterToPaths', () => {
  const image = rgba(40, 40, (x, y) => {
    const d = Math.hypot(x - 20, y - 20);
    return d <= 15 && d >= 8;
  });
  const analysis = analyzeRaster(image);

  it('silhouette mode yields outer contour and hole, smoothed and closed', () => {
    const paths = rasterToPaths(analysis, { threshold: analysis.threshold, invert: analysis.invert, interpretation: 'silhouette', minFragmentRatio: 0.001 });
    expect(paths).toHaveLength(2);
    expect(paths.every((p) => p.closed)).toBe(true);
  });

  it('lines mode yields a centerline loop', () => {
    const paths = rasterToPaths(analysis, { threshold: analysis.threshold, invert: analysis.invert, interpretation: 'lines', minFragmentRatio: 0.001 });
    expect(paths.length).toBeGreaterThanOrEqual(1);
    const total = paths.reduce((s, p) => s + polylineLength(p.points, p.closed), 0);
    // centerline radius ≈ 11.5 → circumference ≈ 72
    expect(total).toBeGreaterThan(55);
    expect(total).toBeLessThan(95);
  });
});

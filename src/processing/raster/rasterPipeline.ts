import { polylineLength } from '@/domain/geometry';
import { gaussianSmooth } from '@/domain/smoothing';
import type { RawPath } from '@/domain/types';
import { binarize } from './binarize';
import { otsuThreshold, suggestInvert, toLuminance } from './grayscale';
import { traceContours } from './mooreTracer';
import { thin, walkSkeleton } from './skeleton';
import type { RasterImage, RasterParams } from './types';

const SMOOTHING_SIGMA = 1.5;
const SPUR_LENGTH = 6;
const DOT_RADIUS = 1.5;

export interface RasterAnalysis {
  luminance: Uint8Array;
  width: number;
  height: number;
  threshold: number;
  invert: boolean;
}

/** Luminance plus suggested defaults (Otsu threshold, auto-invert for dark backgrounds). */
export function analyzeRaster(image: RasterImage): RasterAnalysis {
  const luminance = toLuminance(image);
  const threshold = otsuThreshold(luminance);
  return {
    luminance,
    width: image.width,
    height: image.height,
    threshold,
    invert: suggestInvert(luminance, image.width, image.height, threshold),
  };
}

/** Binarizes and converts the image to RawPaths using the selected interpretation. */
export function rasterToPaths(analysis: RasterAnalysis, params: RasterParams): RawPath[] {
  const { luminance, width, height } = analysis;
  const binary = binarize(luminance, width, height, params.threshold, params.invert);

  if (params.interpretation === 'silhouette') {
    const minArea = Math.max(4, params.minFragmentRatio * width * height);
    return traceContours(binary, minArea).map((contour) => ({
      closed: true,
      points: gaussianSmooth(contour.points, true, SMOOTHING_SIGMA),
    }));
  }

  const minLength = Math.max(2, params.minFragmentRatio * (width + height) * 4);
  const paths: RawPath[] = [];
  for (const path of walkSkeleton(thin(binary))) {
    if (path.points.length === 1) {
      if (!path.branch) paths.push(dot(path.points[0].x, path.points[0].y));
      continue;
    }
    const length = polylineLength(path.points, path.closed);
    if (path.branch ? length < Math.max(SPUR_LENGTH, minLength) : length < minLength) continue;
    paths.push({ closed: path.closed, points: gaussianSmooth(path.points, path.closed, SMOOTHING_SIGMA) });
  }
  return paths;
}

function dot(x: number, y: number): RawPath {
  return {
    closed: true,
    points: Array.from({ length: 8 }, (_, i) => ({
      x: x + DOT_RADIUS * Math.cos((i / 8) * Math.PI * 2),
      y: y + DOT_RADIUS * Math.sin((i / 8) * Math.PI * 2),
    })),
  };
}

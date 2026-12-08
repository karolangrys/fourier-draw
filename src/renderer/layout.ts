import { TRAIL_RESOLUTION } from '@/domain/constants';
import { boundsOf, type Bounds } from '@/domain/geometry';
import { phasorSum } from '@/domain/reconstruct';
import type { Epicycle, Point2D, RenderMode, SampledPath, Spectrum } from '@/domain/types';

/** Where the epicycle chains are anchored and how much space the scene needs. */
export interface SceneLayout {
  mode: RenderMode;
  /** Everything that should be visible after "fit to scene". */
  bounds: Bounds;
  shapeBounds: Bounds;
  /** Complex mode: the single chain's origin. */
  chainOrigin: Point2D;
  /** Dual X/Y: origin of the horizontal (X) chain above the drawing. */
  xChainOrigin: Point2D;
  /** Dual X/Y: origin of the rotated (Y) chain left of the drawing. */
  yChainOrigin: Point2D;
}

const CHAIN_GAP = 0.25;

/**
 * Computes the layout once per (shape, mode) — not per N — so nothing jumps while N changes.
 * Chain reach is taken from the full spectrum.
 */
export function computeLayout(spectrum: Spectrum, path: SampledPath, mode: RenderMode): SceneLayout {
  const shapeBounds = boundsOf(path.points) ?? { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const dc = spectrum.dc;

  if (mode === 'complex') {
    const radius = spectrum.complex[0]?.amp ?? 0;
    return {
      mode,
      shapeBounds,
      bounds: union(shapeBounds, { minX: dc.x - radius, minY: dc.y - radius, maxX: dc.x + radius, maxY: dc.y + radius }),
      chainOrigin: dc,
      xChainOrigin: dc,
      yChainOrigin: dc,
    };
  }

  const reachX = perpendicularReach(spectrum.dualX);
  const reachY = perpendicularReach(spectrum.dualY);
  const xChainOrigin = { x: dc.x, y: shapeBounds.minY - CHAIN_GAP - reachX };
  const yChainOrigin = { x: shapeBounds.minX - CHAIN_GAP - reachY, y: dc.y };
  const firstX = spectrum.dualX[0]?.amp ?? 0;
  const firstY = spectrum.dualY[0]?.amp ?? 0;

  let bounds = union(shapeBounds, {
    minX: Math.min(shapeBounds.minX, dc.x - firstX),
    maxX: Math.max(shapeBounds.maxX, dc.x + firstX),
    minY: xChainOrigin.y - reachX,
    maxY: xChainOrigin.y + reachX,
  });
  bounds = union(bounds, {
    minX: yChainOrigin.x - reachY,
    maxX: yChainOrigin.x + reachY,
    minY: Math.min(shapeBounds.minY, dc.y - firstY),
    maxY: Math.max(shapeBounds.maxY, dc.y + firstY),
  });
  return { mode, shapeBounds, bounds, chainOrigin: dc, xChainOrigin, yChainOrigin };
}

/** Max distance of the chain tip from its origin perpendicular to the projection axis. */
function perpendicularReach(terms: readonly Epicycle[]): number {
  if (terms.length === 0) return 0;
  const { im } = phasorSum(terms, TRAIL_RESOLUTION);
  let reach = 0;
  for (const v of im) reach = Math.max(reach, Math.abs(v));
  return Math.max(reach, terms[0].amp) * 1.05;
}

function union(a: Bounds, b: Bounds): Bounds {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

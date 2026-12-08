import { MAX_EPICYCLES, TRAIL_RESOLUTION } from '@/domain/constants';
import { buildFormula, type FormulaModel } from '@/domain/formula';
import { chainJoints, evaluatePen, selectEpicycles } from '@/domain/reconstruct';
import type { EpicycleSelection, Point2D, RenderMode, SampledPath, Spectrum } from '@/domain/types';
import type { ScreenTransform } from './camera';
import { drawChain, drawPen, drawProjection } from './drawEpicycles';
import { drawOverlay } from './drawOverlay';
import { buildTrail, drawComet, drawGhost, drawTrailBase, type TrailCurve } from './drawTrail';
import { computeLayout, type SceneLayout } from './layout';
import type { StaticLayer } from './staticLayer';
import { theme } from './theme';

let nextSceneId = 1;

/** Everything derived from (shape, mode, N), cached between frames. */
export interface SceneData {
  /** Changes whenever any derived data changes (used as a cache key). */
  id: number;
  spectrum: Spectrum;
  path: SampledPath;
  mode: RenderMode;
  epicycleCount: number;
  selection: EpicycleSelection;
  /** The explicit series shown in the overlay and the Formula panel (y up). */
  formula: FormulaModel;
  trail: TrailCurve;
  layout: SceneLayout;
}

export interface FrameOptions {
  t: number;
  completedLoop: boolean;
  showCircles: boolean;
  showGhost: boolean;
  showOverlay: boolean;
  /** Size multiplier for overlay text and strokes (1 = live view). */
  unit: number;
  /** Horizontal room for the overlay formula, from the left edge (excludes a panel covering the canvas). */
  overlayWidth: number;
}

/**
 * Builds or updates scene data. The layout is reused while only N changes; the trail is recomputed
 * (one inverse FFT) whenever N, mode or shape change.
 */
export function prepareScene(
  previous: SceneData | null,
  spectrum: Spectrum,
  path: SampledPath,
  mode: RenderMode,
  epicycleCount: number,
): SceneData {
  if (
    previous &&
    previous.spectrum === spectrum &&
    previous.mode === mode &&
    previous.epicycleCount === epicycleCount
  ) {
    return previous;
  }
  const layout =
    previous && previous.spectrum === spectrum && previous.mode === mode
      ? previous.layout
      : computeLayout(spectrum, path, mode);
  const selection = selectEpicycles(spectrum, mode, epicycleCount);
  const trail = buildTrail(selection, spectrum.dc, path.penDown, TRAIL_RESOLUTION);
  const formula = buildFormula(selection, spectrum.dc);
  return { id: nextSceneId++, spectrum, path, mode, epicycleCount, selection, formula, trail, layout };
}

/** Optional off-screen cache for the ghost and the completed trail. */
export interface StaticLayerTarget {
  layer: StaticLayer;
  /** Device pixels per logical unit of `ctx` (DPR, or the export's supersampling factor). */
  pixelRatio: number;
}

const jointsA = new Float64Array((MAX_EPICYCLES + 2) * 2);
const jointsB = new Float64Array((MAX_EPICYCLES + 2) * 2);

/** Renders one frame of the animation and returns the pen position (world coordinates). */
export function renderScene(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  options: FrameOptions,
  tf: ScreenTransform,
  width: number,
  height: number,
  cache?: StaticLayerTarget,
): Point2D {
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, width, height);

  const { selection, spectrum, layout } = scene;
  const t = options.t;
  const pen = evaluatePen(selection, spectrum.dc, t);

  if (cache) {
    // Ghost + (completed) trail are static between frames: paint them once, then blit.
    const key = [
      scene.id,
      tf.scale,
      tf.offsetX,
      tf.offsetY,
      width,
      height,
      cache.pixelRatio,
      options.showGhost,
      options.completedLoop,
    ].join('|');
    cache.layer.draw(ctx, key, Math.round(width * cache.pixelRatio), Math.round(height * cache.pixelRatio), cache.pixelRatio, (layerCtx) => {
      if (options.showGhost) drawGhost(layerCtx, tf, scene.path);
      if (options.completedLoop) drawTrailBase(layerCtx, tf, scene.trail, t, true, pen);
    });
    if (!options.completedLoop) drawTrailBase(ctx, tf, scene.trail, t, false, pen);
  } else {
    if (options.showGhost) drawGhost(ctx, tf, scene.path);
    drawTrailBase(ctx, tf, scene.trail, t, options.completedLoop, pen);
  }
  drawComet(ctx, tf, scene.trail, t, options.completedLoop, pen);

  if (selection.mode === 'complex') {
    const joints = chainJoints(selection.terms, t, false, jointsA);
    drawChain(ctx, tf, layout.chainOrigin, selection.terms, joints, options.showCircles);
  } else {
    const xJoints = chainJoints(selection.termsX, t, false, jointsA);
    const yJoints = chainJoints(selection.termsY, t, true, jointsB);
    const xTip = {
      x: layout.xChainOrigin.x + xJoints[selection.termsX.length * 2],
      y: layout.xChainOrigin.y + xJoints[selection.termsX.length * 2 + 1],
    };
    const yTip = {
      x: layout.yChainOrigin.x + yJoints[selection.termsY.length * 2],
      y: layout.yChainOrigin.y + yJoints[selection.termsY.length * 2 + 1],
    };
    drawProjection(ctx, tf, xTip, pen);
    drawProjection(ctx, tf, yTip, pen);
    drawChain(ctx, tf, layout.xChainOrigin, selection.termsX, xJoints, options.showCircles);
    drawChain(ctx, tf, layout.yChainOrigin, selection.termsY, yJoints, options.showCircles);
  }
  drawPen(ctx, tf, pen);

  if (options.showOverlay) {
    drawOverlay(ctx, height, scene.formula, scene.epicycleCount, spectrum.complex.length, options.unit, options.overlayWidth);
  }
  return pen;
}

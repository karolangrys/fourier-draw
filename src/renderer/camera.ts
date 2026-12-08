import type { Bounds } from '@/domain/geometry';
import type { Point2D } from '@/domain/types';

/** Camera: the world point shown at the center of the usable viewport, and pixels per world unit. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
}

/**
 * Viewport in CSS pixels. `insetLeft` / `insetRight` are covered by floating panels (Formula window,
 * controls) and excluded when fitting and centering.
 */
export interface Viewport {
  width: number;
  height: number;
  insetLeft: number;
  insetRight: number;
}

function usableCenterX(viewport: Viewport): number {
  return viewport.insetLeft + (viewport.width - viewport.insetLeft - viewport.insetRight) / 2;
}

/** Affine world → screen mapping: sx = x·scale + offsetX, sy = y·scale + offsetY. */
export interface ScreenTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function screenTransform(camera: Camera, viewport: Viewport): ScreenTransform {
  const centerX = usableCenterX(viewport);
  const centerY = viewport.height / 2;
  return {
    scale: camera.scale,
    offsetX: centerX - camera.x * camera.scale,
    offsetY: centerY - camera.y * camera.scale,
  };
}

export function screenToWorld(camera: Camera, viewport: Viewport, sx: number, sy: number): Point2D {
  const tf = screenTransform(camera, viewport);
  return { x: (sx - tf.offsetX) / tf.scale, y: (sy - tf.offsetY) / tf.scale };
}

export function fitCamera(bounds: Bounds, viewport: Viewport, margin = 0.08): Camera {
  const width = Math.max(1, viewport.width - viewport.insetLeft - viewport.insetRight);
  const height = Math.max(1, viewport.height);
  const bw = Math.max(1e-6, bounds.maxX - bounds.minX);
  const bh = Math.max(1e-6, bounds.maxY - bounds.minY);
  const scale = Math.min((width * (1 - 2 * margin)) / bw, (height * (1 - 2 * margin)) / bh);
  return { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, scale };
}

/** Zooms by `factor` keeping the world point under (sx, sy) fixed. */
export function zoomAt(camera: Camera, viewport: Viewport, sx: number, sy: number, factor: number): Camera {
  const anchor = screenToWorld(camera, viewport, sx, sy);
  const scale = camera.scale * factor;
  const centerX = usableCenterX(viewport);
  const centerY = viewport.height / 2;
  return { scale, x: anchor.x - (sx - centerX) / scale, y: anchor.y - (sy - centerY) / scale };
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x - dx / camera.scale, y: camera.y - dy / camera.scale };
}

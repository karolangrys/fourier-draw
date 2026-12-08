import type { Point2D } from '@/domain/types';
import type { BinaryImage } from './types';

/** Clockwise neighbor order (y down) starting at West. */
const DX = [-1, -1, 0, 1, 1, 1, 0, -1];
const DY = [0, -1, -1, -1, 0, 1, 1, 1];

export interface Contour {
  points: Point2D[];
  area: number;
  isHole: boolean;
}

/**
 * Traces every outer contour (8-connected foreground components) and every hole (4-connected background
 * components not touching the border) whose area is at least `minArea` pixels.
 * The image must have a 1-pixel background border (see binarize()). Returned coordinates are pixel centers
 * in the unpadded image.
 */
export function traceContours(image: BinaryImage, minArea: number): Contour[] {
  const { width, height, data } = image;
  const contours: Contour[] = [];

  const foreground = labelComponents(width, height, (i) => data[i] === 1, true);
  for (const component of foreground.components) {
    if (component.area < minArea) continue;
    const points = mooreTrace(width, height, foreground.labels, component.label, component.start);
    if (points.length >= 3) contours.push({ points, area: component.area, isHole: false });
  }

  const background = labelComponents(width, height, (i) => data[i] === 0, false);
  const outerLabel = background.labels[0]; // (0,0) is padding, always background
  for (const component of background.components) {
    if (component.label === outerLabel || component.area < minArea) continue;
    const points = mooreTrace(width, height, background.labels, component.label, component.start);
    if (points.length >= 3) contours.push({ points, area: component.area, isHole: true });
  }
  return contours;
}

interface Component {
  label: number;
  area: number;
  /** First pixel in raster order (top-most, then left-most). */
  start: number;
}

function labelComponents(
  width: number,
  height: number,
  member: (index: number) => boolean,
  eightConnected: boolean,
): { labels: Int32Array; components: Component[] } {
  const labels = new Int32Array(width * height);
  const components: Component[] = [];
  const stack = new Int32Array(width * height);
  let next = 1;
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== 0 || !member(start)) continue;
    const label = next++;
    let area = 0;
    let top = 0;
    labels[start] = label;
    stack[top++] = start;
    while (top > 0) {
      const i = stack[--top];
      area++;
      const x = i % width;
      const y = (i - x) / width;
      for (let d = 0; d < 8; d++) {
        if (!eightConnected && d % 2 === 1) continue; // diagonals
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        if (labels[j] === 0 && member(j)) {
          labels[j] = label;
          stack[top++] = j;
        }
      }
    }
    components.push({ label, area, start });
  }
  return { labels, components };
}

/** Moore-neighbor boundary tracing of one labeled region, stopping when the first move repeats. */
function mooreTrace(width: number, height: number, labels: Int32Array, label: number, start: number): Point2D[] {
  const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && labels[y * width + x] === label;
  const sx = start % width;
  const sy = (start - sx) / width;
  const points: Point2D[] = [{ x: sx - 1 + 0.5, y: sy - 1 + 0.5 }]; // remove padding, use pixel centers

  let cx = sx;
  let cy = sy;
  let back = 0; // West of the start pixel is outside (raster order)
  let firstX = -1;
  let firstY = -1;
  const maxSteps = 8 * width * height;

  for (let step = 0; step < maxSteps; step++) {
    let found = -1;
    for (let i = 1; i <= 8; i++) {
      const d = (back + i) % 8;
      if (inRegion(cx + DX[d], cy + DY[d])) {
        found = d;
        break;
      }
    }
    if (found < 0) return points; // isolated pixel

    const nx = cx + DX[found];
    const ny = cy + DY[found];
    const prev = (found + 7) % 8; // last background neighbor checked before `found`
    const bx = cx + DX[prev];
    const by = cy + DY[prev];

    if (step === 0) {
      firstX = nx;
      firstY = ny;
    } else if (cx === sx && cy === sy && nx === firstX && ny === firstY) {
      break;
    }

    points.push({ x: nx - 1 + 0.5, y: ny - 1 + 0.5 });
    back = directionIndex(bx - nx, by - ny);
    cx = nx;
    cy = ny;
  }

  // The loop ends after returning to the start; drop the duplicated start point.
  const last = points[points.length - 1];
  if (points.length > 1 && last.x === points[0].x && last.y === points[0].y) points.pop();
  return points;
}

function directionIndex(dx: number, dy: number): number {
  for (let d = 0; d < 8; d++) if (DX[d] === dx && DY[d] === dy) return d;
  return 0;
}

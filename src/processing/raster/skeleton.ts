import type { Point2D } from '@/domain/types';
import type { BinaryImage } from './types';

/** Zhang-Suen thinning. Works in place on a copy; the input must have a 1-pixel background border. */
export function thin(image: BinaryImage): BinaryImage {
  const { width, height } = image;
  const data = image.data.slice();
  const marked: number[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      marked.length = 0;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          if (!data[i]) continue;
          const p2 = data[i - width];
          const p3 = data[i - width + 1];
          const p4 = data[i + 1];
          const p5 = data[i + width + 1];
          const p6 = data[i + width];
          const p7 = data[i + width - 1];
          const p8 = data[i - 1];
          const p9 = data[i - width - 1];
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          const a =
            Number(!p2 && p3) + Number(!p3 && p4) + Number(!p4 && p5) + Number(!p5 && p6) +
            Number(!p6 && p7) + Number(!p7 && p8) + Number(!p8 && p9) + Number(!p9 && p2);
          if (a !== 1) continue;
          if (pass === 0 ? p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0 : p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) {
            marked.push(i);
          }
        }
      }
      for (const i of marked) data[i] = 0;
      if (marked.length > 0) changed = true;
    }
  }
  return { width, height, data };
}

/** 4-neighbors first, then diagonals: walking prefers orthogonal steps, which avoids skipping pixels. */
const NEIGHBORS: readonly [number, number][] = [
  [1, 0], [0, 1], [-1, 0], [0, -1],
  [1, 1], [-1, 1], [-1, -1], [1, -1],
];

export interface SkeletonPath {
  points: Point2D[];
  closed: boolean;
  /** True for branches that start at an already-walked junction (candidates for spur pruning). */
  branch: boolean;
}

/**
 * Walks a 1-pixel-wide skeleton into polylines: first from endpoints, then branches leaving junctions,
 * then pure cycles. Coordinates are pixel centers in the unpadded image.
 */
export function walkSkeleton(skeleton: BinaryImage): SkeletonPath[] {
  const { width, height, data } = skeleton;
  const visited = new Uint8Array(data.length);
  const paths: SkeletonPath[] = [];
  const toPoint = (i: number): Point2D => {
    const x = i % width;
    return { x: x - 1 + 0.5, y: (i - x) / width - 1 + 0.5 };
  };
  const neighbors = (i: number): number[] => {
    const x = i % width;
    const y = (i - x) / width;
    const out: number[] = [];
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = ny * width + nx;
      if (data[j]) out.push(j);
    }
    return out;
  };
  const walk = (start: number): number[] => {
    const path = [start];
    visited[start] = 1;
    let current = start;
    for (;;) {
      const next = neighbors(current).find((j) => !visited[j]);
      if (next === undefined) return path;
      visited[next] = 1;
      path.push(next);
      current = next;
    }
  };
  const isAdjacent = (a: number, b: number) => neighbors(a).includes(b);

  for (let i = 0; i < data.length; i++) {
    if (data[i] && !visited[i] && neighbors(i).length === 1) {
      paths.push({ points: walk(i).map(toPoint), closed: false, branch: false });
    }
  }

  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < data.length; i++) {
      if (!data[i] || visited[i]) continue;
      const junction = neighbors(i).find((j) => visited[j]);
      if (junction === undefined) continue;
      paths.push({ points: [junction, ...walk(i)].map(toPoint), closed: false, branch: true });
      progress = true;
    }
  }

  for (let i = 0; i < data.length; i++) {
    if (!data[i] || visited[i]) continue;
    const loop = walk(i);
    const closed = loop.length > 2 && isAdjacent(loop[loop.length - 1], loop[0]);
    paths.push({ points: loop.map(toPoint), closed, branch: false });
  }
  return paths;
}

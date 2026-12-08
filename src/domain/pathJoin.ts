import { distanceSq, polylineLength } from './geometry';
import type { JoinedPath, Point2D, RawPath } from './types';

/**
 * Joins input fragments into one closed loop (pen-up model).
 *
 * Fragments are ordered greedily: start with the longest one, then repeatedly take the fragment whose
 * nearest entry point is closest to the current exit point. Open fragments may be reversed; closed
 * fragments may be entered at any vertex (rotated) and are traversed back to their entry vertex.
 * Straight travel segments (segmentInk = false) connect consecutive fragments and close the loop.
 */
export function joinPaths(fragments: readonly RawPath[]): JoinedPath | null {
  const pending = fragments.map(cleanFragment).filter((f): f is RawPath => f !== null);
  if (pending.length === 0) return null;

  let startIndex = 0;
  let longest = -1;
  pending.forEach((f, i) => {
    const length = polylineLength(f.points, f.closed);
    if (length > longest) {
      longest = length;
      startIndex = i;
    }
  });

  const ordered: RawPath[] = [pending[startIndex]];
  const remaining = new Set(pending.keys());
  remaining.delete(startIndex);
  let exit = exitPoint(pending[startIndex]);

  while (remaining.size > 0) {
    let best = { index: -1, distance: Infinity, vertex: 0, reverse: false };
    for (const index of remaining) {
      const { points, closed } = pending[index];
      if (closed) {
        for (let v = 0; v < points.length; v++) {
          const d = distanceSq(exit, points[v]);
          if (d < best.distance) best = { index, distance: d, vertex: v, reverse: false };
        }
      } else {
        const dStart = distanceSq(exit, points[0]);
        const dEnd = distanceSq(exit, points[points.length - 1]);
        if (dStart < best.distance) best = { index, distance: dStart, vertex: 0, reverse: false };
        if (dEnd < best.distance) best = { index, distance: dEnd, vertex: 0, reverse: true };
      }
    }
    const fragment = orient(pending[best.index], best.vertex, best.reverse);
    ordered.push(fragment);
    remaining.delete(best.index);
    exit = exitPoint(fragment);
  }

  const points: Point2D[] = [];
  const segmentInk: boolean[] = [];
  for (const fragment of ordered) {
    fragment.points.forEach((p, i) => {
      // Segment from the previous point to p: travel when entering a new fragment, ink otherwise.
      if (points.length > 0) segmentInk.push(i > 0);
      points.push(p);
    });
    if (fragment.closed) {
      segmentInk.push(true);
      points.push(fragment.points[0]);
    }
  }
  segmentInk.push(false); // closing travel segment back to the start
  return { points, segmentInk };
}

function cleanFragment(fragment: RawPath): RawPath | null {
  const points: Point2D[] = [];
  for (const p of fragment.points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const last = points[points.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) points.push(p);
  }
  let closed = fragment.closed;
  if (closed && points.length > 1) {
    const first = points[0];
    const last = points[points.length - 1];
    if (first.x === last.x && first.y === last.y) points.pop();
  }
  if (points.length < 2) return null;
  if (closed && points.length < 3) closed = false;
  return { points, closed };
}

function orient(fragment: RawPath, vertex: number, reverse: boolean): RawPath {
  if (fragment.closed) {
    return { closed: true, points: [...fragment.points.slice(vertex), ...fragment.points.slice(0, vertex)] };
  }
  return { closed: false, points: reverse ? [...fragment.points].reverse() : fragment.points };
}

function exitPoint(fragment: RawPath): Point2D {
  return fragment.closed ? fragment.points[0] : fragment.points[fragment.points.length - 1];
}

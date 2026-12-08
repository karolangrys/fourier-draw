import { describe, expect, it } from 'vitest';
import { distance } from './geometry';
import { buildSampledPath } from './pipeline';
import { normalizePoints, resampleLoop } from './resample';
import { gaussianSmooth } from './smoothing';

describe('resampleLoop', () => {
  it('spaces samples uniformly by arc length', () => {
    const sampled = resampleLoop(
      {
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        segmentInk: [true, true, true, true],
      },
      16,
    );
    if (!sampled) throw new Error('resample failed');
    for (let i = 0; i < 16; i++) {
      expect(distance(sampled.points[i], sampled.points[(i + 1) % 16])).toBeCloseTo(0.25, 12);
    }
    expect([...sampled.penDown].every((v) => v === 1)).toBe(true);
  });

  it('carries the ink flag of each segment into the pen mask', () => {
    const sampled = resampleLoop(
      {
        points: [
          { x: 0, y: 0 },
          { x: 3, y: 0 },
        ],
        segmentInk: [true, false],
      },
      12,
    );
    expect([...(sampled?.penDown ?? [])]).toEqual([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
  });

  it('returns null for a zero-length loop', () => {
    expect(
      resampleLoop(
        {
          points: [
            { x: 1, y: 1 },
            { x: 1, y: 1 },
          ],
          segmentInk: [true, true],
        },
        8,
      ),
    ).toBeNull();
  });
});

describe('normalizePoints', () => {
  it('centers on the mean and scales the max extent to 1', () => {
    const out = normalizePoints([
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 50 },
      { x: 10, y: 50 },
    ]);
    if (!out) throw new Error('normalize failed');
    const meanX = out.reduce((s, p) => s + p.x, 0) / out.length;
    const meanY = out.reduce((s, p) => s + p.y, 0) / out.length;
    expect(meanX).toBeCloseTo(0, 12);
    expect(meanY).toBeCloseTo(0, 12);
    expect(Math.max(...out.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))))).toBeCloseTo(1, 12);
  });
});

describe('buildSampledPath', () => {
  it('produces M points with a mixed pen mask for disjoint strokes', () => {
    const path = buildSampledPath(
      [
        {
          closed: false,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
        },
        {
          closed: false,
          points: [
            { x: 0, y: 50 },
            { x: 100, y: 50 },
          ],
        },
      ],
      256,
    );
    if (!path) throw new Error('build failed');
    expect(path.points).toHaveLength(256);
    const ink = path.penDown.reduce((s, v) => s + v, 0);
    // 200 units of ink; the second stroke is reversed, so travel is 50 + 50 units → 2/3 ink
    expect(ink / 256).toBeGreaterThan(0.63);
    expect(ink / 256).toBeLessThan(0.7);
  });
});

describe('gaussianSmooth', () => {
  it('keeps open endpoints fixed and smooths a zig-zag', () => {
    const zigzag = Array.from({ length: 21 }, (_, i) => ({ x: i, y: i % 2 === 0 ? 0 : 1 }));
    const smoothed = gaussianSmooth(zigzag, false, 2);
    expect(smoothed[0]).toEqual(zigzag[0]);
    expect(smoothed[20]).toEqual(zigzag[20]);
    for (let i = 5; i < 16; i++) expect(Math.abs(smoothed[i].y - 0.5)).toBeLessThan(0.05);
  });
});

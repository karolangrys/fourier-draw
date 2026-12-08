import { describe, expect, it } from 'vitest';
import { buildSampledPath } from './pipeline';
import { buildShareHash, decodeSampledPath, encodeSampledPath, parseShareHash } from './shareCodec';
import type { Point2D } from './types';

function star(spikes: number, inner: number): Point2D[] {
  return Array.from({ length: spikes * 2 }, (_, i) => {
    const r = i % 2 === 0 ? 1 : inner;
    const a = (Math.PI * i) / spikes;
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
}

describe('shareCodec', () => {
  const path = buildSampledPath([
    { closed: true, points: star(9, 0.35) },
    {
      closed: false,
      points: [
        { x: -0.2, y: 1.4 },
        { x: 0.2, y: 1.5 },
      ],
    },
  ]);
  if (!path) throw new Error('path failed');

  it('round-trips a path within quantization error and keeps the pen mask', async () => {
    const encoded = await encodeSampledPath(path);
    const decoded = await decodeSampledPath(encoded);
    if (!decoded) throw new Error('decode failed');
    expect(decoded.points).toHaveLength(path.points.length);
    let worst = 0;
    path.points.forEach((p, i) => {
      worst = Math.max(worst, Math.abs(p.x - decoded.points[i].x), Math.abs(p.y - decoded.points[i].y));
    });
    expect(worst).toBeLessThan(2e-3);
    expect([...decoded.penDown]).toEqual([...path.penDown]);
  });

  it('keeps a 1024-point path under 3 KB', async () => {
    const encoded = await encodeSampledPath(path);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded.length).toBeLessThan(3000);
  });

  it('builds and parses share hashes', async () => {
    const presetHash = await buildShareHash({ mode: 'complex', n: 150, source: { kind: 'preset', id: 'poland' } });
    expect(presetHash).toBe('#v=1&mode=complex&n=150&p=poland');
    expect(await parseShareHash(presetHash)).toEqual({ mode: 'complex', n: 150, source: { kind: 'preset', id: 'poland' } });

    const pathHash = await buildShareHash({ mode: 'dual-xy', n: 40, source: { kind: 'path', path } });
    const parsed = await parseShareHash(pathHash);
    expect(parsed?.mode).toBe('dual-xy');
    expect(parsed?.source.kind).toBe('path');
  });

  it('rejects malformed input', async () => {
    expect(await parseShareHash('#v=2&mode=complex&n=3&p=x')).toBeNull();
    expect(await parseShareHash('#v=1&mode=nope&n=3&p=x')).toBeNull();
    expect(await decodeSampledPath('not-valid-data')).toBeNull();
  });
});

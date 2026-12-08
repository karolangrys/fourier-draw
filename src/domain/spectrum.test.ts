import { describe, expect, it } from 'vitest';
import { buildSampledPath } from './pipeline';
import { chainJoints, evaluatePen, maxEpicycleCount, selectEpicycles, trailCurve } from './reconstruct';
import { computeSpectrum } from './spectrum';
import type { Point2D } from './types';

const TAU = Math.PI * 2;

/** z(t) = e^{it} + 0.3e^{-3it} + 0.1e^{5it} + 0.05e^{-7it}: band-limited, mean 0. */
const TERMS = [
  { freq: 1, amp: 1, phase: 0 },
  { freq: -3, amp: 0.3, phase: 0.4 },
  { freq: 5, amp: 0.1, phase: -1.2 },
  { freq: -7, amp: 0.05, phase: 2.5 },
];

function analytic(t: number): Point2D {
  let x = 0;
  let y = 0;
  for (const { freq, amp, phase } of TERMS) {
    x += amp * Math.cos(freq * t + phase);
    y += amp * Math.sin(freq * t + phase);
  }
  return { x, y };
}

function sampleAnalytic(m: number): Point2D[] {
  return Array.from({ length: m }, (_, n) => analytic((TAU * n) / m));
}

describe('computeSpectrum', () => {
  const spectrum = computeSpectrum(sampleAnalytic(64));

  it('recovers the complex terms sorted by amplitude', () => {
    expect(spectrum.complex).toHaveLength(62);
    TERMS.forEach((term, i) => {
      expect(spectrum.complex[i].freq).toBe(term.freq);
      expect(spectrum.complex[i].amp).toBeCloseTo(term.amp, 10);
      expect(spectrum.complex[i].phase).toBeCloseTo(term.phase, 10);
    });
    expect(spectrum.complex[4].amp).toBeLessThan(1e-12);
    expect(spectrum.dc.x).toBeCloseTo(0, 12);
    expect(spectrum.dc.y).toBeCloseTo(0, 12);
  });

  it('produces one-sided dual spectra with M/2 - 1 terms per chain', () => {
    expect(spectrum.dualX).toHaveLength(31);
    expect(spectrum.dualY).toHaveLength(31);
    expect(spectrum.dualX.slice(0, 4).map((e) => e.freq)).toEqual([1, 3, 5, 7]);
    expect(spectrum.dualX[0].amp).toBeCloseTo(1, 10);
    expect(maxEpicycleCount(spectrum)).toBe(62);
  });

  it('reconstructs the curve exactly between samples in complex mode', () => {
    const selection = selectEpicycles(spectrum, 'complex', 4);
    for (const t of [0.123, 1.7, 4.2, 6.1]) {
      const pen = evaluatePen(selection, spectrum.dc, t);
      const expected = analytic(t);
      expect(pen.x).toBeCloseTo(expected.x, 10);
      expect(pen.y).toBeCloseTo(expected.y, 10);
    }
  });

  it('reconstructs the curve exactly between samples in dual-xy mode', () => {
    const selection = selectEpicycles(spectrum, 'dual-xy', 8);
    if (selection.mode !== 'dual-xy') throw new Error('unexpected mode');
    expect(selection.termsX).toHaveLength(4);
    expect(selection.termsY).toHaveLength(4);
    for (const t of [0.123, 1.7, 4.2, 6.1]) {
      const pen = evaluatePen(selection, spectrum.dc, t);
      const expected = analytic(t);
      expect(pen.x).toBeCloseTo(expected.x, 10);
      expect(pen.y).toBeCloseTo(expected.y, 10);
    }
  });

  it('chain tips agree with the pen position', () => {
    const t = 2.34;
    const complex = selectEpicycles(spectrum, 'complex', 10);
    if (complex.mode !== 'complex') throw new Error('unexpected mode');
    const joints = chainJoints(complex.terms, t);
    const pen = evaluatePen(complex, spectrum.dc, t);
    expect(joints[joints.length - 2] + spectrum.dc.x).toBeCloseTo(pen.x, 12);
    expect(joints[joints.length - 1] + spectrum.dc.y).toBeCloseTo(pen.y, 12);

    const dual = selectEpicycles(spectrum, 'dual-xy', 10);
    if (dual.mode !== 'dual-xy') throw new Error('unexpected mode');
    const dualPen = evaluatePen(dual, spectrum.dc, t);
    const xJoints = chainJoints(dual.termsX, t);
    const yJoints = chainJoints(dual.termsY, t, true);
    expect(xJoints[xJoints.length - 2] + spectrum.dc.x).toBeCloseTo(dualPen.x, 12);
    expect(yJoints[yJoints.length - 1] + spectrum.dc.y).toBeCloseTo(dualPen.y, 12);
  });

  it('trail curve matches the pen at every trail sample', () => {
    const resolution = 256;
    for (const mode of ['complex', 'dual-xy'] as const) {
      const selection = selectEpicycles(spectrum, mode, 6);
      const { xs, ys } = trailCurve(selection, spectrum.dc, resolution);
      for (const r of [0, 17, 100, 255]) {
        const pen = evaluatePen(selection, spectrum.dc, (TAU * r) / resolution);
        expect(xs[r]).toBeCloseTo(pen.x, 10);
        expect(ys[r]).toBeCloseTo(pen.y, 10);
      }
    }
  });

  it('splits N between the dual chains as ceil/floor and clamps N', () => {
    const odd = selectEpicycles(spectrum, 'dual-xy', 5);
    if (odd.mode !== 'dual-xy') throw new Error('unexpected mode');
    expect([odd.termsX.length, odd.termsY.length]).toEqual([3, 2]);
    const huge = selectEpicycles(spectrum, 'complex', 10_000);
    if (huge.mode !== 'complex') throw new Error('unexpected mode');
    expect(huge.terms).toHaveLength(62);
  });
});

describe('square reconstruction', () => {
  const square = buildSampledPath([
    {
      closed: true,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    },
  ]);
  if (!square) throw new Error('square failed to build');
  const spectrum = computeSpectrum(square.points);
  const m = square.points.length;

  for (const mode of ['complex', 'dual-xy'] as const) {
    it(`matches the input samples at full N (${mode})`, () => {
      const selection = selectEpicycles(spectrum, mode, maxEpicycleCount(spectrum));
      let worst = 0;
      for (let n = 0; n < m; n += 7) {
        const pen = evaluatePen(selection, spectrum.dc, (TAU * n) / m);
        worst = Math.max(worst, Math.hypot(pen.x - square.points[n].x, pen.y - square.points[n].y));
      }
      // Only the dropped Nyquist bin separates this from an exact match.
      expect(worst).toBeLessThan(2e-3);
    });
  }

  it('a single term approximates the square by a circle', () => {
    const selection = selectEpicycles(spectrum, 'complex', 1);
    if (selection.mode !== 'complex') throw new Error('unexpected mode');
    expect(Math.abs(selection.terms[0].freq)).toBe(1);
    expect(selection.terms[0].amp).toBeGreaterThan(0.9);
    expect(selection.terms[0].amp).toBeLessThan(1.3);
  });
});

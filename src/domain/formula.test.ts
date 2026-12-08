import { describe, expect, it } from 'vitest';
import {
  argumentText,
  buildFormula,
  decimal,
  DESMOS_EXPLICIT_MAX_TERMS,
  evaluateFormula,
  termCount,
  toDesmos,
  toLatex,
  wrapPhase,
} from './formula';
import { evaluatePen, selectEpicycles } from './reconstruct';
import { computeSpectrum } from './spectrum';
import type { Point2D } from './types';

const TAU = Math.PI * 2;

/** An asymmetric closed curve with a small offset, so every term and the DC part matter. */
function sampleShape(m: number): Point2D[] {
  return Array.from({ length: m }, (_, n) => {
    const t = (TAU * n) / m;
    return {
      x: 0.05 + Math.cos(t) + 0.3 * Math.cos(3 * t + 0.4) + 0.1 * Math.sin(5 * t),
      y: -0.02 + 0.8 * Math.sin(t) + 0.25 * Math.sin(-2 * t + 1.1) + 0.07 * Math.cos(7 * t - 0.3),
    };
  });
}

/** Turns the Desmos string back into a function, to prove it draws exactly what the app draws. */
function evaluateDesmos(latex: string): (t: number) => Point2D {
  const listSum =
    /\\operatorname\{total\}\\left\(\\left\[([-0-9.,]*)\\right\]\\(cos|sin)\\left\(2\\pi t\\cdot\\left\[([-0-9,]*)\\right\]\+\\left\[([-0-9.,]*)\\right\]\\right\)\\right\)/g;
  const js = latex
    .replace(listSum, "total('$2',[$1],[$3],[$4],t)")
    .replace(/\\left\(/g, '(')
    .replace(/\\right\)/g, ')')
    .replace(/\\(cos|sin)/g, '*Math.$1')
    .replace(/\\cdot/g, '*')
    .replace(/2\\pi t/g, '2*Math.PI*t');
  expect(js).not.toMatch(/\\/);
  const inner = js.slice(1, -1);
  const fn = new Function('t', 'total', `return [${inner}];`) as (t: number, total: typeof listTotal) => [number, number];
  return (t) => {
    const [x, y] = fn(t, listTotal);
    return { x, y };
  };
}

/** Desmos' total(A·f(2πt·K + P)), with the lists broadcast element by element. */
function listTotal(fn: 'cos' | 'sin', amps: number[], freqs: number[], phases: number[], t: number): number {
  return amps.reduce((sum, a, i) => sum + a * Math[fn](2 * Math.PI * t * freqs[i] + phases[i]), 0);
}

const spectrum = computeSpectrum(sampleShape(64));

describe('buildFormula', () => {
  for (const mode of ['complex', 'dual-xy'] as const) {
    it(`matches the drawn pen, mirrored to y-up (${mode})`, () => {
      const selection = selectEpicycles(spectrum, mode, 9);
      const model = buildFormula(selection, spectrum.dc);
      expect(termCount(model)).toBe(9);
      for (const t of [0, 0.3, 1.7, 4.2, 6.1]) {
        const pen = evaluatePen(selection, spectrum.dc, t);
        const shown = evaluateFormula(model, t);
        expect(shown.x).toBeCloseTo(pen.x, 12);
        expect(shown.y).toBeCloseTo(-pen.y, 12);
      }
    });

    it(`exports a Desmos curve equal to the formula over 0 ≤ t ≤ 1 (${mode})`, () => {
      const model = buildFormula(selectEpicycles(spectrum, mode, 12), spectrum.dc);
      const desmos = evaluateDesmos(toDesmos(model));
      for (const u of [0, 0.1, 0.25, 0.5, 0.77, 0.99]) {
        const expected = evaluateFormula(model, TAU * u);
        const actual = desmos(u);
        // 5 significant digits per coefficient
        expect(actual.x).toBeCloseTo(expected.x, 3);
        expect(actual.y).toBeCloseTo(expected.y, 3);
      }
    });
  }

  it('switches Desmos to list sums above the explicit limit and stays exact', () => {
    const large = computeSpectrum(sampleShape(1024));
    for (const mode of ['complex', 'dual-xy'] as const) {
      const model = buildFormula(selectEpicycles(large, mode, 4 * DESMOS_EXPLICIT_MAX_TERMS), large.dc);
      const text = toDesmos(model);
      expect(text).toContain('\\operatorname{total}');
      const desmos = evaluateDesmos(text);
      for (const u of [0.05, 0.4, 0.9]) {
        const expected = evaluateFormula(model, TAU * u);
        expect(desmos(u).x).toBeCloseTo(expected.x, 3);
        expect(desmos(u).y).toBeCloseTo(expected.y, 3);
      }
    }
    expect(toDesmos(buildFormula(selectEpicycles(large, 'complex', 12), large.dc))).not.toContain('total');
  });

  it('keeps every phase in (−π, π]', () => {
    const model = buildFormula(selectEpicycles(spectrum, 'dual-xy', 60), spectrum.dc);
    if (model.mode !== 'dual-xy') throw new Error('mode');
    for (const term of [...model.termsX, ...model.termsY]) {
      expect(term.phase).toBeGreaterThan(-Math.PI);
      expect(term.phase).toBeLessThanOrEqual(Math.PI);
    }
  });
});

describe('number formatting', () => {
  it('wraps phases', () => {
    expect(wrapPhase(Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapPhase(-Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapPhase(3 * Math.PI + 0.5)).toBeCloseTo(-Math.PI + 0.5, 12);
  });

  it('prints significant digits without exponents', () => {
    expect(decimal(0.73149, 3)).toBe('0.731');
    expect(decimal(0.0000123456, 3)).toBe('0.0000123');
    expect(decimal(-1.5, 4)).toBe('-1.5');
    expect(decimal(12345, 3)).toBe('12345');
    expect(decimal(0, 3)).toBe('0');
  });

  it('prints the argument kt + φ', () => {
    expect(argumentText(1, 0)).toBe('t');
    expect(argumentText(-1, 1.234)).toBe('−t + 1.23');
    expect(argumentText(3, -0.4)).toBe('3t − 0.40');
    expect(argumentText(-12, 0.001)).toBe('−12t');
    expect(argumentText(2, -0.5, 3, '-')).toBe('2t - 0.500');
  });
});

describe('toLatex', () => {
  it('writes one aligned block, four terms per line', () => {
    const model = buildFormula(selectEpicycles(spectrum, 'complex', 10), { x: 0, y: 0 });
    const latex = toLatex(model);
    expect(latex.startsWith('\\begin{aligned}\nz(t) &= ')).toBe(true);
    expect(latex.endsWith('\\end{aligned}')).toBe(true);
    expect(latex.match(/e\^\{i\(/g)).toHaveLength(10);
    expect(latex.split('\\\\')).toHaveLength(3);
    expect(latex).not.toContain('−');
  });

  it('writes x(t) and y(t) in Dual X/Y mode', () => {
    const latex = toLatex(buildFormula(selectEpicycles(spectrum, 'dual-xy', 5), spectrum.dc));
    expect(latex).toContain('x(t) &= ');
    expect(latex).toContain('y(t) &= ');
    expect(latex.match(/\\cos\(/g)).toHaveLength(5);
  });
});

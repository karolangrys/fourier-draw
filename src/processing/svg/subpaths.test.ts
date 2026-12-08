import { describe, expect, it } from 'vitest';
import { parsePathData, splitSubpaths } from './subpaths';

describe('splitSubpaths', () => {
  it('splits absolute subpaths and detects closing', () => {
    const result = splitSubpaths('M0 0 L10 0 L10 10 Z M20 20 L30 20');
    expect(result).toEqual([
      { d: 'M 0 0 L 10 0 L 10 10 Z', closed: true },
      { d: 'M 20 20 L 30 20', closed: false },
    ]);
  });

  it('resolves a relative moveto after Z against the subpath start', () => {
    const result = splitSubpaths('m10 10 l5 0 l0 5 z m3 3 l1 0');
    expect(result[1].d).toBe('M 13 13 l 1 0');
  });

  it('turns implicit lineto pairs after a moveto into explicit L commands', () => {
    expect(splitSubpaths('m0 0 10 0 0 10')[0].d).toBe('M 0 0 L 10 0 L 10 10');
    expect(splitSubpaths('M0 0 10 0 10 10')[0].d).toBe('M 0 0 L 10 0 L 10 10');
  });

  it('tracks the current point through curves, H/V and arcs', () => {
    const result = splitSubpaths('M0 0 c1 1 2 2 3 3 h4 v5 a2 2 0 0 1 2 2 m1 1 l1 1');
    // end of the first subpath: (3,3) → h4 → (7,3) → v5 → (7,8) → arc +(2,2) → (9,10); m1 1 → (10,11)
    expect(result[1].d).toBe('M 10 11 l 1 1');
  });

  it('drops a lone moveto with nothing to draw', () => {
    expect(splitSubpaths('M5 5 M0 0 L1 1')).toEqual([{ d: 'M 0 0 L 1 1', closed: false }]);
  });
});

describe('parsePathData', () => {
  it('reads compact arc flags and signs without separators', () => {
    const [, arc] = parsePathData('M0 0a1 1 0 00 5 5');
    expect(arc).toEqual({ letter: 'a', args: [1, 1, 0, 0, 0, 5, 5] });
    expect(parsePathData('M1-2.5.5.5')[0].args).toEqual([1, -2.5, 0.5, 0.5]);
  });
});

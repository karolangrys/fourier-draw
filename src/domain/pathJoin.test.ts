import { describe, expect, it } from 'vitest';
import { joinPaths } from './pathJoin';

describe('joinPaths', () => {
  it('turns a single open stroke into stroke + hidden return segment', () => {
    const joined = joinPaths([
      {
        closed: false,
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 },
        ],
      },
    ]);
    expect(joined?.points).toHaveLength(3);
    expect(joined?.segmentInk).toEqual([true, true, false]);
  });

  it('closes a closed fragment with an ink segment', () => {
    const joined = joinPaths([
      {
        closed: true,
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 0 },
        ],
      },
    ]);
    // duplicate end point removed, start vertex appended to close the loop
    expect(joined?.points).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
    ]);
    expect(joined?.segmentInk).toEqual([true, true, true, false]);
  });

  it('starts with the longest fragment and reverses open fragments when that is closer', () => {
    const joined = joinPaths([
      {
        closed: false,
        points: [
          { x: 100, y: 0 },
          { x: 12, y: 0 },
        ],
      },
      {
        closed: false,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
      },
    ]);
    // longest first (length 88), its exit is (12,0); second stroke entered from (10,0) → reversed
    expect(joined?.points).toEqual([
      { x: 100, y: 0 },
      { x: 12, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(joined?.segmentInk).toEqual([true, false, true, false]);
  });

  it('enters a closed fragment at its nearest vertex', () => {
    const joined = joinPaths([
      {
        closed: false,
        points: [
          { x: -50, y: 5 },
          { x: 9, y: 5 },
        ],
      },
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
    // nearest vertex to (9,5) is (10,0) (tie with (10,10) resolved by order)
    expect(joined?.points.slice(2)).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(joined?.segmentInk).toEqual([true, false, true, true, true, true, false]);
  });

  it('drops degenerate fragments and returns null when nothing is left', () => {
    expect(joinPaths([{ closed: false, points: [{ x: 1, y: 1 }] }])).toBeNull();
    expect(
      joinPaths([
        {
          closed: false,
          points: [
            { x: 1, y: 1 },
            { x: 1, y: 1 },
          ],
        },
      ]),
    ).toBeNull();
  });
});

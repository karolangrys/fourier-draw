import { SAMPLE_COUNT } from './constants';
import { joinPaths } from './pathJoin';
import { normalizePoints, resampleLoop } from './resample';
import type { RawPath, SampledPath } from './types';

/** RawPath[] → pen-up join → arc-length resampling → centering & normalization. */
export function buildSampledPath(fragments: readonly RawPath[], count = SAMPLE_COUNT): SampledPath | null {
  const joined = joinPaths(fragments);
  if (!joined) return null;
  const sampled = resampleLoop(joined, count);
  if (!sampled) return null;
  const points = normalizePoints(sampled.points);
  if (!points) return null;
  if (!sampled.penDown.some((v) => v === 1)) return null;
  return { points, penDown: sampled.penDown };
}

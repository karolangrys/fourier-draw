import type { RawPath } from '@/domain/types';
import { chain, cubic, line } from '../bezier';

/**
 * Hand-drawn π in three strokes (y axis points down). Placeholder for the author's signature preset;
 * it also demonstrates the pen-up model (three separate strokes, no visible travel lines).
 */
export const piFragments: RawPath[] = [
  {
    closed: false,
    points: chain(cubic([-1.0, -0.28], [-0.97, -0.55], [-0.78, -0.63], [-0.48, -0.6]), line([-0.48, -0.6], [0.98, -0.64], 12)),
  },
  {
    closed: false,
    points: cubic([-0.4, -0.6], [-0.39, -0.05], [-0.5, 0.45], [-0.74, 0.7], 32),
  },
  {
    closed: false,
    points: chain(
      cubic([0.38, -0.62], [0.33, -0.1], [0.3, 0.42], [0.45, 0.66], 32),
      cubic([0.45, 0.66], [0.56, 0.8], [0.8, 0.73], [0.86, 0.54], 16),
    ),
  },
];

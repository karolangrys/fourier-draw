/** Logarithmic slider mapping between a 0..SLIDER_STEPS position and a value in [min, max]. */
export const SLIDER_STEPS = 1000;

export function logToPosition(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return (Math.log(value / min) / Math.log(max / min)) * SLIDER_STEPS;
}

export function positionToLog(position: number, min: number, max: number): number {
  if (max <= min) return min;
  return min * Math.pow(max / min, position / SLIDER_STEPS);
}

/** Next N one "log step" up or down (at least ±1). */
export function stepEpicycleCount(n: number, direction: 1 | -1, max: number): number {
  const next = direction > 0 ? Math.max(n + 1, Math.round(n * 1.15)) : Math.min(n - 1, Math.round(n / 1.15));
  return Math.max(1, Math.min(max, next));
}

import type { CanvasEngine } from '@/renderer/CanvasEngine';

let current: CanvasEngine | null = null;

/** The single mounted CanvasEngine (set by CanvasViewport), for UI actions that need it. */
export function registerEngine(engine: CanvasEngine | null): void {
  current = engine;
}

export function getEngine(): CanvasEngine | null {
  return current;
}

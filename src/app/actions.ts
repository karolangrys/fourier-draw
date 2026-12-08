import { toast } from 'sonner';
import { findPreset } from '@/presets/defaultPaths';
import { fourierStore } from '@/store/fourierStore';
import { getEngine } from './engineRegistry';

const store = fourierStore;

export async function loadPreset(id: string): Promise<boolean> {
  const preset = findPreset(id);
  if (!preset) return false;
  const fragments = await preset.load();
  return store.getState().setShape(fragments, { kind: 'preset', id });
}

export function startDrawing(): void {
  getEngine()?.clearDraft();
  store.getState().setInteraction('draw');
  store.getState().dismissHint();
}

/** Commits the freehand draft as the new shape (Animate / Enter). */
export function commitDrawing(): void {
  const fragments = getEngine()?.takeDraft() ?? null;
  if (!fragments) {
    store.getState().setInteraction('view');
    return;
  }
  if (!store.getState().setShape(fragments, { kind: 'freehand', strokes: fragments })) {
    toast.error('That drawing is too small to animate.');
    store.getState().setInteraction('view');
  }
}

export function cancelDrawing(): void {
  getEngine()?.clearDraft();
  store.getState().setInteraction('view');
}

export function undoStroke(): void {
  getEngine()?.undoStroke();
}

/** Dev-only: copies the current shape's source fragments as a preset module to the clipboard. */
export async function copyShapeAsPreset(): Promise<void> {
  const { source } = store.getState();
  if (source?.kind !== 'freehand') {
    toast.error('Draw something first, then copy it as a preset.');
    return;
  }
  const round = (v: number) => Math.round(v * 10) / 10;
  const fragments = source.strokes.map((f) => ({
    closed: f.closed,
    points: f.points.map((p) => ({ x: round(p.x * 1000), y: round(p.y * 1000) })),
  }));
  const code = `import type { RawPath } from '@/domain/types';\n\nexport const signatureFragments: RawPath[] = ${JSON.stringify(fragments)};\n`;
  await navigator.clipboard.writeText(code);
  toast.success('Preset code copied — paste it into src/presets/data/signature.ts');
}

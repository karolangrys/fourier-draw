import type { RawPath } from '@/domain/types';

export interface Preset {
  id: string;
  label: string;
  /** Lazily loads the preset's fragments (data files are code-split). */
  load: () => Promise<RawPath[]>;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'treble-clef',
    label: 'Treble clef',
    load: async () => (await import('./data/trebleClef')).trebleClefFragments,
  },
  {
    id: 'poland',
    label: 'Poland',
    load: async () => (await import('./data/poland')).polandFragments,
  },
  {
    // TODO(author): replace with the recorded signature (Draw → "Copy as preset" in dev mode).
    id: 'signature',
    label: 'π (signature placeholder)',
    load: async () => (await import('./data/pi')).piFragments,
  },
];

export const DEFAULT_PRESET_ID = 'treble-clef';

export function findPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

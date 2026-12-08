import { createStore } from 'zustand/vanilla';
import { MAX_EPICYCLES } from '@/domain/constants';
import { buildSampledPath } from '@/domain/pipeline';
import { clampCount } from '@/domain/reconstruct';
import { computeSpectrum } from '@/domain/spectrum';
import type { RawPath, RenderMode, SampledPath, Spectrum } from '@/domain/types';
import type { RasterImage, RasterParams } from '@/processing/raster/types';

export type InputSource =
  | { kind: 'freehand'; strokes: RawPath[] }
  | { kind: 'svg'; name: string }
  | { kind: 'raster'; name: string; image: RasterImage }
  | { kind: 'preset'; id: string }
  | { kind: 'shared' };

export type Interaction = 'view' | 'draw';

export interface ExportState {
  status: 'idle' | 'rendering' | 'error';
  progress: number;
  message?: string;
}

export interface FourierState {
  source: InputSource | null;
  sampledPath: SampledPath | null;
  spectrum: Spectrum | null;
  /** Incremented whenever the shape changes; the engine refits the camera and restarts the loop. */
  shapeVersion: number;

  mode: RenderMode;
  epicycleCount: number;
  speed: number;
  isPlaying: boolean;
  showCircles: boolean;
  showGhost: boolean;
  followPen: boolean;
  interaction: Interaction;
  /** Incremented by "Reset": restarts the loop at t = 0 with an empty trail. */
  resetToken: number;
  /** Incremented by "Fit view". */
  fitToken: number;

  rasterParams: RasterParams;
  exportState: ExportState;
  panelOpen: boolean;
  /** The floating window with the full explicit formula. */
  formulaOpen: boolean;
  hintDismissed: boolean;
  draftStrokeCount: number;
}

export interface FourierActions {
  /** Replaces the shape. Returns false (and keeps the old shape) if the input is degenerate. */
  setShape(fragments: readonly RawPath[], source: InputSource): boolean;
  setSampledShape(path: SampledPath, source: InputSource): void;
  setMode(mode: RenderMode): void;
  toggleMode(): void;
  setEpicycleCount(n: number): void;
  setSpeed(speed: number): void;
  setPlaying(playing: boolean): void;
  togglePlaying(): void;
  reset(): void;
  fitView(): void;
  setShowCircles(value: boolean): void;
  setShowGhost(value: boolean): void;
  setFollowPen(value: boolean): void;
  setInteraction(value: Interaction): void;
  setRasterParams(params: Partial<RasterParams>): void;
  setExportState(state: ExportState): void;
  setPanelOpen(open: boolean): void;
  setFormulaOpen(open: boolean): void;
  toggleFormula(): void;
  dismissHint(): void;
  setDraftStrokeCount(count: number): void;
}

export type FourierStore = FourierState & FourierActions;

export const DEFAULT_RASTER_PARAMS: RasterParams = {
  threshold: 128,
  invert: false,
  interpretation: 'silhouette',
  minFragmentRatio: 0.001,
};

export const SPEED_MIN = 0.1;
export const SPEED_MAX = 5;

export function createFourierStore() {
  return createStore<FourierStore>()((set, get) => ({
    source: null,
    sampledPath: null,
    spectrum: null,
    shapeVersion: 0,
    mode: 'complex',
    epicycleCount: 200,
    speed: 1,
    isPlaying: true,
    showCircles: true,
    showGhost: true,
    followPen: false,
    interaction: 'view',
    resetToken: 0,
    fitToken: 0,
    rasterParams: DEFAULT_RASTER_PARAMS,
    exportState: { status: 'idle', progress: 0 },
    panelOpen: true,
    formulaOpen: false,
    hintDismissed: false,
    draftStrokeCount: 0,

    setShape(fragments, source) {
      const path = buildSampledPath(fragments);
      if (!path) return false;
      get().setSampledShape(path, source);
      return true;
    },
    setSampledShape(path, source) {
      const spectrum = computeSpectrum(path.points);
      set((s) => ({
        source,
        sampledPath: path,
        spectrum,
        shapeVersion: s.shapeVersion + 1,
        epicycleCount: clampCount(s.epicycleCount, spectrum.complex.length),
        interaction: 'view',
        isPlaying: true,
      }));
    },
    setMode: (mode) => set({ mode, followPen: mode === 'complex' ? get().followPen : false }),
    toggleMode: () => get().setMode(get().mode === 'complex' ? 'dual-xy' : 'complex'),
    setEpicycleCount: (n) =>
      set({ epicycleCount: clampCount(n, get().spectrum?.complex.length ?? MAX_EPICYCLES) }),
    setSpeed: (speed) => set({ speed: Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed)) }),
    setPlaying: (isPlaying) => set({ isPlaying }),
    togglePlaying: () => set({ isPlaying: !get().isPlaying }),
    reset: () => set((s) => ({ resetToken: s.resetToken + 1 })),
    fitView: () => set((s) => ({ fitToken: s.fitToken + 1, followPen: false })),
    setShowCircles: (showCircles) => set({ showCircles }),
    setShowGhost: (showGhost) => set({ showGhost }),
    setFollowPen: (followPen) => set({ followPen: followPen && get().mode === 'complex' }),
    setInteraction: (interaction) => set({ interaction, draftStrokeCount: 0 }),
    setRasterParams: (params) => set({ rasterParams: { ...get().rasterParams, ...params } }),
    setExportState: (exportState) => set({ exportState }),
    setPanelOpen: (panelOpen) => set({ panelOpen }),
    setFormulaOpen: (formulaOpen) => set({ formulaOpen }),
    toggleFormula: () => set({ formulaOpen: !get().formulaOpen }),
    dismissHint: () => {
      if (!get().hintDismissed) set({ hintDismissed: true });
    },
    setDraftStrokeCount: (draftStrokeCount) => set({ draftStrokeCount }),
  }));
}

export type FourierStoreApi = ReturnType<typeof createFourierStore>;

/** The application-wide store instance. */
export const fourierStore = createFourierStore();

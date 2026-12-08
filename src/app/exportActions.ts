import { toast } from 'sonner';
import { fourierStore } from '@/store/fourierStore';

const store = fourierStore;
let controller: AbortController | null = null;

/** Renders one loop to MP4/WebM and downloads it. */
export async function exportVideo(): Promise<void> {
  const state = store.getState();
  if (!state.spectrum || !state.sampledPath || controller) return;
  controller = new AbortController();
  state.setExportState({ status: 'rendering', progress: 0 });
  try {
    // Loaded on demand: the encoder/muxer is the largest dependency and only needed here.
    const { exportLoopVideo } = await import('@/export/videoExporter');
    const { blob, extension } = await exportLoopVideo({
      spectrum: state.spectrum,
      path: state.sampledPath,
      mode: state.mode,
      epicycleCount: state.epicycleCount,
      speed: state.speed,
      showCircles: state.showCircles,
      showGhost: state.showGhost,
      signal: controller.signal,
      onProgress: (progress) => store.getState().setExportState({ status: 'rendering', progress }),
    });
    download(blob, `fourierdraw-${state.mode}-n${state.epicycleCount}.${extension}`);
    store.getState().setExportState({ status: 'idle', progress: 0 });
    toast.success(`Exported ${extension.toUpperCase()} (${(blob.size / 1e6).toFixed(1)} MB)`);
  } catch (error) {
    const cancelled = error instanceof DOMException && error.name === 'AbortError';
    store.getState().setExportState({ status: 'idle', progress: 0 });
    if (cancelled) toast.info('Export cancelled');
    else toast.error(error instanceof Error ? error.message : 'Export failed');
  } finally {
    controller = null;
  }
}

export function cancelExport(): void {
  controller?.abort();
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

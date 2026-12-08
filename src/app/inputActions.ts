import { toast } from 'sonner';
import { decodeImage } from '@/processing/imageDecode';
import { analyzeRaster, rasterToPaths, type RasterAnalysis } from '@/processing/raster/rasterPipeline';
import type { RasterImage, RasterParams } from '@/processing/raster/types';
import { parseSvg } from '@/processing/svg/svgParser';
import { fourierStore, type InputSource } from '@/store/fourierStore';

const store = fourierStore;
const RASTER_DEBOUNCE_MS = 50;

let rasterCache: { image: RasterImage; analysis: RasterAnalysis } | null = null;
let rasterTimer: ReturnType<typeof setTimeout> | undefined;

function isSvgFile(file: File): boolean {
  return file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
}

/** Loads a dropped, pasted or uploaded file (SVG or raster image). */
export async function loadFile(file: File): Promise<void> {
  store.getState().dismissHint();
  try {
    if (isSvgFile(file)) {
      loadSvgMarkup(await file.text(), file.name);
    } else if (file.type.startsWith('image/')) {
      loadRaster(await decodeImage(file), file.name || 'pasted image');
    } else {
      toast.error(`Unsupported file type: ${file.type || file.name}`);
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Could not read this file.');
  }
}

export function loadSvgMarkup(markup: string, name: string): void {
  store.getState().dismissHint();
  try {
    const fragments = parseSvg(markup);
    if (fragments.length === 0 || !store.getState().setShape(fragments, { kind: 'svg', name })) {
      toast.error('No drawable paths found in this SVG.');
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Could not parse this SVG.');
  }
}

function loadRaster(image: RasterImage, name: string): void {
  const analysis = analyzeRaster(image);
  rasterCache = { image, analysis };
  store.getState().setRasterParams({ threshold: analysis.threshold, invert: analysis.invert });
  const source: InputSource = { kind: 'raster', name, image };
  if (!applyRaster(source)) {
    store.setState({ source });
    toast.error('No shape found in this image — try adjusting the threshold or invert.');
  }
}

function applyRaster(source: InputSource): boolean {
  if (!rasterCache) return false;
  const start = performance.now();
  const fragments = rasterToPaths(rasterCache.analysis, store.getState().rasterParams);
  const ok = fragments.length > 0 && store.getState().setShape(fragments, source);
  if (import.meta.env.DEV) {
    console.debug(`[raster] ${fragments.length} fragments in ${(performance.now() - start).toFixed(1)} ms`);
  }
  return ok;
}

/** Updates raster parameters immediately and re-runs the pipeline debounced. */
export function updateRasterParams(params: Partial<RasterParams>): void {
  store.getState().setRasterParams(params);
  clearTimeout(rasterTimer);
  rasterTimer = setTimeout(() => {
    const { source } = store.getState();
    if (source?.kind === 'raster') applyRaster(source);
  }, RASTER_DEBOUNCE_MS);
}

/** Restores the automatically detected threshold and invert setting for the current image. */
export function resetRasterThreshold(): void {
  if (!rasterCache) return;
  updateRasterParams({ threshold: rasterCache.analysis.threshold, invert: rasterCache.analysis.invert });
}

/** Handles images or SVG markup from the clipboard (Ctrl+V). */
export function handlePaste(event: ClipboardEvent): void {
  const data = event.clipboardData;
  if (!data) return;
  const file = [...data.files].find((f) => f.type.startsWith('image/') || isSvgFile(f));
  if (file) {
    event.preventDefault();
    void loadFile(file);
    return;
  }
  const text = data.getData('image/svg+xml') || data.getData('text/plain');
  if (/<svg[\s>]/i.test(text)) {
    event.preventDefault();
    loadSvgMarkup(text, 'pasted SVG');
  } else if (text.trim()) {
    toast.info('Paste an image or SVG markup to animate it.');
  }
}

/** Handles files or SVG markup dropped onto the page. */
export function handleDrop(data: DataTransfer): void {
  const file = data.files[0];
  if (file) {
    void loadFile(file);
    return;
  }
  const text = data.getData('text/plain');
  if (/<svg[\s>]/i.test(text)) loadSvgMarkup(text, 'dropped SVG');
  else toast.error('Drop a PNG/JPG image or an SVG file.');
}

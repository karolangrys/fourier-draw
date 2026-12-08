import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  canEncodeVideo,
  type VideoCodec,
} from 'mediabunny';
import { LOOP_SECONDS, TAU } from '@/domain/constants';
import type { RenderMode, SampledPath, Spectrum } from '@/domain/types';
import { fitCamera, screenTransform } from '@/renderer/camera';
import { prepareScene, renderScene } from '@/renderer/scene';
import { StaticLayer } from '@/renderer/staticLayer';

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 60;
/** Scene is laid out on a 1280×720 logical canvas and rendered at 1.5× (like a DPR) for 1080p. */
const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;
const PIXEL_RATIO = WIDTH / LOGICAL_WIDTH;
const HOLD_SECONDS = 1;

export interface ExportRequest {
  spectrum: Spectrum;
  path: SampledPath;
  mode: RenderMode;
  epicycleCount: number;
  speed: number;
  showCircles: boolean;
  showGhost: boolean;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  extension: 'mp4' | 'webm';
}

/**
 * Renders exactly one loop (starting from an empty trail) plus a 1 s hold, frame by frame, at 1920×1080 / 60 FPS
 * with a fixed fit-to-scene camera. Encodes H.264 → MP4, falling back to VP9/VP8 → WebM.
 */
export async function exportLoopVideo(request: ExportRequest): Promise<ExportResult> {
  const format = await pickFormat();
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas unavailable for export');

  const scene = prepareScene(null, request.spectrum, request.path, request.mode, request.epicycleCount);
  const viewport = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT, insetLeft: 0, insetRight: 0 };
  const tf = screenTransform(fitCamera(scene.layout.bounds, viewport, 0.08), viewport);

  const output = new Output({
    format: format.extension === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: format.codec, quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();

  const loopFrames = Math.max(1, Math.round((LOOP_SECONDS / request.speed) * FPS));
  const totalFrames = loopFrames + HOLD_SECONDS * FPS;
  const cache = { layer: new StaticLayer(), pixelRatio: PIXEL_RATIO };
  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (request.signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      const done = frame >= loopFrames;
      const t = done ? TAU - 1e-9 : (frame / loopFrames) * TAU;
      ctx.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
      renderScene(
        ctx as unknown as CanvasRenderingContext2D,
        scene,
        { t, completedLoop: done, showCircles: request.showCircles, showGhost: request.showGhost, showOverlay: true, unit: 1, overlayWidth: LOGICAL_WIDTH - 24 },
        tf,
        LOGICAL_WIDTH,
        LOGICAL_HEIGHT,
        cache,
      );
      await source.add(frame / FPS, 1 / FPS);
      if (frame % 10 === 0) request.onProgress(frame / totalFrames);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  request.onProgress(1);

  const buffer = output.target.buffer;
  if (!buffer) throw new Error('Encoder produced no data');
  return { blob: new Blob([buffer], { type: format.extension === 'mp4' ? 'video/mp4' : 'video/webm' }), extension: format.extension };
}

async function pickFormat(): Promise<{ codec: VideoCodec; extension: 'mp4' | 'webm' }> {
  const size = { width: WIDTH, height: HEIGHT, quality: QUALITY_HIGH, frameRate: FPS };
  if (await canEncodeVideo('avc', size)) return { codec: 'avc', extension: 'mp4' };
  if (await canEncodeVideo('vp9', size)) return { codec: 'vp9', extension: 'webm' };
  if (await canEncodeVideo('vp8', size)) return { codec: 'vp8', extension: 'webm' };
  throw new Error('This browser cannot encode video (no H.264, VP9 or VP8 encoder available).');
}

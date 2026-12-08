import { LOOP_SECONDS, TAU } from '@/domain/constants';
import type { Point2D, RawPath } from '@/domain/types';
import { MIN_POINT_SPACING_PX, shouldAppendPoint, strokeToRawPath } from '@/processing/freehand';
import type { FourierState, FourierStoreApi } from '@/store/fourierStore';
import {
  fitCamera,
  panBy,
  screenToWorld,
  screenTransform,
  zoomAt,
  type Camera,
  type Viewport,
} from './camera';
import { drawDraft } from './drawTrail';
import { prepareScene, renderScene, type SceneData } from './scene';
import { StaticLayer } from './staticLayer';
import { theme } from './theme';

const MAX_FRAME_DELTA = 0.1;
const PANEL_INSET = 344;
/** Formula window: 16 px margin + 400 px wide + 8 px gap. */
const FORMULA_INSET = 424;
const FOLLOW_ZOOM = 4;
const DOT_RADIUS_PX = 3;

/**
 * Imperative Canvas 2D engine: owns the animation clock, camera, DPR scaling and freehand drafts.
 * Reads parameters from the vanilla store; never causes React renders per frame.
 */
export class CanvasEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly resizeObserver: ResizeObserver;
  private readonly unsubscribe: () => void;
  private rafId = 0;
  private lastTimestamp: number | null = null;

  private dpr = 1;
  private viewport: Viewport = { width: 1, height: 1, insetLeft: 0, insetRight: 0 };
  private camera: Camera = { x: 0, y: 0, scale: 100 };
  private fitScale = 100;

  private t = 0;
  private completedLoop = false;
  private scene: SceneData | null = null;
  private pen: Point2D | null = null;
  private readonly staticLayer = new StaticLayer();

  private draftStrokes: Point2D[][] = [];
  private activeStroke: Point2D[] | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly store: FourierStoreApi,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    this.unsubscribe = store.subscribe((state, previous) => this.onStateChange(state, previous));
    this.rafId = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.unsubscribe();
  }

  // ── Camera ───────────────────────────────────────────────────────────────

  panBy(dx: number, dy: number): void {
    if (this.store.getState().followPen) this.store.getState().setFollowPen(false);
    this.camera = panBy(this.camera, dx, dy);
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const next = zoomAt(this.camera, this.viewport, sx, sy, factor);
    const min = this.fitScale * 0.2;
    const max = this.fitScale * 400;
    if (next.scale < min || next.scale > max) return;
    this.camera = this.store.getState().followPen ? { ...this.camera, scale: next.scale } : next;
  }

  fit(): void {
    const scene = this.scene ?? this.prepare(this.store.getState());
    if (!scene) return;
    this.camera = fitCamera(scene.layout.bounds, this.viewport);
    this.fitScale = this.camera.scale;
  }

  // ── Freehand drafting ────────────────────────────────────────────────────

  beginStroke(sx: number, sy: number): void {
    this.activeStroke = [screenToWorld(this.camera, this.viewport, sx, sy)];
  }

  extendStroke(sx: number, sy: number): void {
    if (!this.activeStroke) return;
    const point = screenToWorld(this.camera, this.viewport, sx, sy);
    const last = this.activeStroke[this.activeStroke.length - 1];
    if (shouldAppendPoint(last, point, MIN_POINT_SPACING_PX / this.camera.scale)) this.activeStroke.push(point);
  }

  endStroke(): void {
    if (!this.activeStroke) return;
    this.draftStrokes.push(this.activeStroke);
    this.activeStroke = null;
    this.store.getState().setDraftStrokeCount(this.draftStrokes.length);
  }

  undoStroke(): void {
    this.draftStrokes.pop();
    this.store.getState().setDraftStrokeCount(this.draftStrokes.length);
  }

  /** Converts the draft into RawPaths (or null if empty) and clears it. */
  takeDraft(): RawPath[] | null {
    const strokes = this.draftStrokes;
    this.clearDraft();
    if (strokes.length === 0) return null;
    const dotRadius = DOT_RADIUS_PX / this.camera.scale;
    return strokes.map((s) => strokeToRawPath(s, dotRadius));
  }

  clearDraft(): void {
    this.draftStrokes = [];
    this.activeStroke = null;
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private onStateChange(state: FourierState, previous: FourierState): void {
    if (state.shapeVersion !== previous.shapeVersion) {
      this.restartLoop();
      this.scene = null;
      this.fit();
    } else if (state.mode !== previous.mode) {
      this.scene = null;
      this.fit();
    }
    if (state.resetToken !== previous.resetToken) this.restartLoop();
    if (state.fitToken !== previous.fitToken) this.fit();
    if (state.panelOpen !== previous.panelOpen || state.formulaOpen !== previous.formulaOpen) {
      this.viewport = { ...this.viewport, ...this.insetsFor(state, this.viewport.width) };
      this.fit();
    }
    if (state.followPen && !previous.followPen) {
      this.camera = { ...this.camera, scale: Math.max(this.camera.scale, this.fitScale * FOLLOW_ZOOM) };
    }
    if (state.interaction !== previous.interaction) this.clearDraft();
  }

  private restartLoop(): void {
    this.t = 0;
    this.completedLoop = false;
  }

  /** Floating panels are excluded from the fitted area only while enough canvas remains beside them. */
  private insetsFor(state: FourierState, width: number): Pick<Viewport, 'insetLeft' | 'insetRight'> {
    const insetRight = state.panelOpen && width > 720 ? PANEL_INSET : 0;
    const insetLeft = state.formulaOpen && width - insetRight - FORMULA_INSET > 400 ? FORMULA_INSET : 0;
    return { insetLeft, insetRight };
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
    const hadSize = this.viewport.width > 1;
    this.viewport = { width: rect.width, height: rect.height, ...this.insetsFor(this.store.getState(), rect.width) };
    if (!hadSize || !this.store.getState().followPen) this.fit();
  }

  private prepare(state: FourierState): SceneData | null {
    if (!state.spectrum || !state.sampledPath) return null;
    this.scene = prepareScene(this.scene, state.spectrum, state.sampledPath, state.mode, state.epicycleCount);
    return this.scene;
  }

  private readonly frame = (timestamp: number): void => {
    const state = this.store.getState();
    const delta = this.lastTimestamp === null ? 0 : Math.min(MAX_FRAME_DELTA, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;

    if (state.isPlaying && state.interaction === 'view' && state.spectrum) {
      this.t += (TAU * state.speed * delta) / LOOP_SECONDS;
      if (this.t >= TAU) {
        this.t %= TAU;
        this.completedLoop = true;
      }
    }

    this.render(state);
    this.rafId = requestAnimationFrame(this.frame);
  };

  private render(state: FourierState): void {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { width, height } = this.viewport;

    if (state.interaction === 'draw') {
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, width, height);
      const strokes = this.activeStroke ? [...this.draftStrokes, this.activeStroke] : this.draftStrokes;
      drawDraft(ctx, screenTransform(this.camera, this.viewport), strokes);
      return;
    }

    const scene = this.prepare(state);
    if (!scene) {
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, width, height);
      return;
    }

    if (state.followPen && this.pen) {
      const follow = 0.2;
      this.camera = {
        ...this.camera,
        x: this.camera.x + (this.pen.x - this.camera.x) * follow,
        y: this.camera.y + (this.pen.y - this.camera.y) * follow,
      };
    }

    this.pen = renderScene(
      ctx,
      scene,
      {
        t: this.t,
        completedLoop: this.completedLoop,
        showCircles: state.showCircles,
        showGhost: state.showGhost,
        showOverlay: true,
        unit: 1,
        overlayWidth: width - this.viewport.insetRight - 24,
      },
      screenTransform(this.camera, this.viewport),
      width,
      height,
      // While following the pen the camera moves every frame, so a cache would never hit.
      state.followPen ? undefined : { layer: this.staticLayer, pixelRatio: this.dpr },
    );
  }
}

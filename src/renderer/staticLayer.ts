type LayerContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

/**
 * Off-screen cache for parts of the frame that only change with the shape, N, camera or size — the ghost
 * and the completed trail (thousands of stroked segments). Repainted only when its key changes.
 */
export class StaticLayer {
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  private ctx: LayerContext | null = null;
  private key = '';

  /** Blits the cached layer onto `target`, repainting it first if `key` changed. */
  draw(
    target: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    key: string,
    pixelWidth: number,
    pixelHeight: number,
    pixelRatio: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    if (!this.canvas || this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas = createCanvas(pixelWidth, pixelHeight);
      this.ctx = this.canvas.getContext('2d') as LayerContext | null;
      this.key = '';
    }
    const ctx = this.ctx;
    if (!ctx) return;
    if (key !== this.key) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixelWidth, pixelHeight);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      paint(ctx as CanvasRenderingContext2D);
      this.key = key;
    }
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.drawImage(this.canvas, 0, 0);
    target.restore();
  }

  invalidate(): void {
    this.key = '';
  }
}

function createCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

import { useEffect, useRef } from 'react';
import { registerEngine, getEngine } from '@/app/engineRegistry';
import { CanvasEngine } from '@/renderer/CanvasEngine';
import { fourierStore } from '@/store/fourierStore';
import { useFourierStore } from '@/store/useFourierStore';

type DragState = { kind: 'pan'; x: number; y: number } | { kind: 'draw' } | null;

/** Mounts the canvas and the engine, and routes pointer/wheel input according to the View/Draw mode. */
export function CanvasViewport() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState>(null);
  const interaction = useFourierStore((s) => s.interaction);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new CanvasEngine(canvas, fourierStore);
    registerEngine(engine);

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015));
      engine.zoomAt(event.clientX - rect.left, event.clientY - rect.top, factor);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('wheel', onWheel);
      engine.dispose();
      registerEngine(null);
    };
  }, []);

  const local = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    fourierStore.getState().dismissHint();
    const engine = getEngine();
    if (!engine) return;
    const p = local(event);
    if (interaction === 'draw' && event.button === 0) {
      event.currentTarget.setPointerCapture(event.pointerId);
      engine.beginStroke(p.x, p.y);
      dragRef.current = { kind: 'draw' };
    } else if (event.button === 0 || event.button === 1) {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind: 'pan', x: event.clientX, y: event.clientY };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const engine = getEngine();
    if (!drag || !engine) return;
    if (drag.kind === 'draw') {
      const rect = event.currentTarget.getBoundingClientRect();
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent];
      for (const sample of samples) engine.extendStroke(sample.clientX - rect.left, sample.clientY - rect.top);
    } else {
      engine.panBy(event.clientX - drag.x, event.clientY - drag.y);
      dragRef.current = { kind: 'pan', x: event.clientX, y: event.clientY };
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.kind === 'draw') getEngine()?.endStroke();
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 h-full w-full touch-none ${interaction === 'draw' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => interaction === 'view' && fourierStore.getState().fitView()}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Fourier epicycle animation canvas"
    />
  );
}

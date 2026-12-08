import { useFourierStore } from '@/store/useFourierStore';

/** Subtle hint at the bottom of the canvas; disappears after the first interaction. */
export function EmptyHint() {
  const interaction = useFourierStore((s) => s.interaction);
  const dismissed = useFourierStore((s) => s.hintDismissed);
  const draftStrokeCount = useFourierStore((s) => s.draftStrokeCount);

  const text =
    interaction === 'draw'
      ? draftStrokeCount === 0
        ? 'Draw one or more strokes on the canvas'
        : 'Enter to animate · Ctrl+Z to undo a stroke · Esc to cancel'
      : 'Paste an image (Ctrl+V), drop an SVG/PNG, or press D to draw';
  const visible = interaction === 'draw' || !dismissed;

  return (
    <div
      className={`glass pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-xs text-slate-300 transition-opacity duration-700 ${visible ? 'opacity-100' : 'opacity-0'}`}
      role="status"
    >
      {text}
    </div>
  );
}

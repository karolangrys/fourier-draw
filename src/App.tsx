import { useEffect } from 'react';
import { bootstrap } from '@/app/bootstrap';
import { CanvasViewport } from '@/components/CanvasViewport';
import { ControlPanel } from '@/components/ControlPanel';
import { EmptyHint } from '@/components/EmptyHint';
import { FormulaPanel } from '@/components/FormulaPanel';
import { InputModeBar } from '@/components/InputModeBar';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useGlobalInput } from '@/components/useGlobalInput';
import { useKeyboardShortcuts } from '@/components/useKeyboardShortcuts';

export function App() {
  useKeyboardShortcuts();
  const dragging = useGlobalInput();
  useEffect(() => {
    void bootstrap();
  }, []);

  return (
    <TooltipProvider>
      <main className="relative h-screen w-screen overflow-hidden bg-[#0b0f14] text-slate-200 select-none">
        <CanvasViewport />
        <InputModeBar />
        <ControlPanel />
        <FormulaPanel />
        <EmptyHint />
        {dragging && (
          <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-3xl border-2 border-dashed border-orange-400/60 bg-orange-500/5">
            <p className="glass rounded-full px-5 py-2.5 text-sm text-slate-100">Drop a PNG, JPG or SVG to animate it</p>
          </div>
        )}
        <Toaster position="bottom-left" />
      </main>
    </TooltipProvider>
  );
}

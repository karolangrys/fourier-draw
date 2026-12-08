import { Film, Link2, Sigma, X } from 'lucide-react';
import { cancelExport, exportVideo } from '@/app/exportActions';
import { copyShareLink } from '@/app/shareActions';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { isVideoExportSupported } from '@/export/support';
import { useFourierStore } from '@/store/useFourierStore';

const exportSupported = isVideoExportSupported();

/** Formula window, share link and one-loop video export. */
export function ExportSection() {
  const hasShape = useFourierStore((s) => s.spectrum !== null);
  const exportState = useFourierStore((s) => s.exportState);
  const rendering = exportState.status === 'rendering';
  const formulaOpen = useFourierStore((s) => s.formulaOpen);
  const toggleFormula = useFourierStore((s) => s.toggleFormula);

  return (
    <section className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={formulaOpen ? 'outline' : 'secondary'}
          size="sm"
          disabled={!hasShape}
          aria-pressed={formulaOpen}
          onClick={toggleFormula}
          title="Show the full formula with its coefficients (E)"
        >
          <Sigma /> Formula
        </Button>
        <Button variant="secondary" size="sm" disabled={!hasShape} onClick={() => void copyShareLink()} title="Copy a link to this shape, mode and N">
          <Link2 /> Share link
        </Button>
        <Button
          size="sm"
          className="col-span-2"
          disabled={!hasShape || rendering || !exportSupported}
          onClick={() => void exportVideo()}
          title={exportSupported ? 'Render one loop at 1080p60 and download it' : 'Video export needs WebCodecs (current Chrome, Edge, Safari or Firefox)'}
        >
          <Film /> Export loop
        </Button>
      </div>
      {rendering && (
        <div className="flex items-center gap-2">
          <Progress value={exportState.progress * 100} className="flex-1" />
          <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">{Math.round(exportState.progress * 100)}%</span>
          <Button variant="ghost" size="icon-xs" onClick={cancelExport} aria-label="Cancel export">
            <X />
          </Button>
        </div>
      )}
      {!exportSupported && <p className="text-xs text-slate-500">Video export isn't available in this browser.</p>}
    </section>
  );
}

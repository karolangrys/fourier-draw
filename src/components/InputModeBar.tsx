import { useRef } from 'react';
import { ClipboardCopy, Hand, Pencil, Play, Undo2, Upload, X } from 'lucide-react';
import { cancelDrawing, commitDrawing, copyShapeAsPreset, loadPreset, startDrawing, undoStroke } from '@/app/actions';
import { loadFile } from '@/app/inputActions';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PRESETS } from '@/presets/defaultPaths';
import { fourierStore } from '@/store/fourierStore';
import { useFourierStore } from '@/store/useFourierStore';

export const ACCEPTED_FILES = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,.svg';

/** Top toolbar: View | Draw | Upload | Presets, plus drawing actions while in Draw mode. */
export function InputModeBar() {
  const interaction = useFourierStore((s) => s.interaction);
  const source = useFourierStore((s) => s.source);
  const draftStrokeCount = useFourierStore((s) => s.draftStrokeCount);
  const fileInput = useRef<HTMLInputElement>(null);
  const presetValue = source?.kind === 'preset' ? source.id : '';

  return (
    <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-2">
      <div className="glass pointer-events-auto flex items-center gap-1 rounded-xl p-1">
        <Button
          variant={interaction === 'view' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={cancelDrawing}
          title="View: drag to pan, wheel to zoom (V)"
        >
          <Hand /> View
        </Button>
        <Button
          variant={interaction === 'draw' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={startDrawing}
          title="Draw your own shape (D)"
        >
          <Pencil /> Draw
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => fileInput.current?.click()}
          title="Upload a PNG/JPG or SVG (or paste with Ctrl+V)"
        >
          <Upload /> Upload
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_FILES}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadFile(file);
            e.target.value = '';
          }}
        />
        <Select
          value={presetValue}
          onValueChange={(id) => {
            fourierStore.getState().dismissHint();
            void loadPreset(id);
          }}
        >
          <SelectTrigger size="sm" className="h-7 w-40 border-0 bg-transparent" aria-label="Presets">
            <SelectValue placeholder="Presets" />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                {preset.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {interaction === 'draw' && (
        <div className="glass pointer-events-auto flex items-center gap-1 rounded-xl p-1">
          <Button variant="ghost" size="sm" onClick={undoStroke} disabled={draftStrokeCount === 0} title="Undo stroke (Ctrl+Z)">
            <Undo2 /> Undo
          </Button>
          <Button variant="ghost" size="sm" onClick={cancelDrawing} title="Cancel (Esc)">
            <X /> Cancel
          </Button>
          <Button size="sm" onClick={commitDrawing} disabled={draftStrokeCount === 0} title="Animate (Enter)">
            <Play /> Animate
          </Button>
        </div>
      )}

      {import.meta.env.DEV && interaction === 'view' && source?.kind === 'freehand' && (
        <div className="glass pointer-events-auto rounded-xl p-1">
          <Button variant="ghost" size="sm" onClick={() => void copyShapeAsPreset()} title="Dev only">
            <ClipboardCopy /> Copy as preset
          </Button>
        </div>
      )}
    </div>
  );
}

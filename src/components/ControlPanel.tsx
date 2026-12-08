import { useEffect, useState } from 'react';
import { Maximize, PanelRightClose, PanelRightOpen, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { MAX_EPICYCLES } from '@/domain/constants';
import type { RenderMode } from '@/domain/types';
import { SPEED_MAX, SPEED_MIN } from '@/store/fourierStore';
import { useFourierStore } from '@/store/useFourierStore';
import { ExportSection } from './ExportSection';
import { RasterSection } from './RasterSection';
import { SpectrumChart } from './SpectrumChart';
import { logToPosition, positionToLog, SLIDER_STEPS } from './sliderScales';

export function ControlPanel() {
  const panelOpen = useFourierStore((s) => s.panelOpen);
  const setPanelOpen = useFourierStore((s) => s.setPanelOpen);

  if (!panelOpen) {
    return (
      <Button
        variant="outline"
        size="icon-lg"
        className="glass absolute top-4 right-4"
        onClick={() => setPanelOpen(true)}
        aria-label="Open controls"
      >
        <PanelRightOpen />
      </Button>
    );
  }

  return (
    <aside className="glass absolute top-4 right-4 bottom-4 flex w-80 flex-col gap-4 overflow-y-auto rounded-2xl p-4 text-sm">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-slate-50">FourierDraw</h1>
          <p className="text-xs text-slate-400">Any shape, drawn by spinning circles</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setPanelOpen(false)} aria-label="Collapse controls">
          <PanelRightClose />
        </Button>
      </header>

      <ModeSection />
      <EpicycleSection />
      <PlaybackSection />
      <Separator />
      <DisplaySection />
      <RasterSection />
      <Separator />
      <SpectrumChart />
      <Separator />
      <ExportSection />
    </aside>
  );
}

function ModeSection() {
  const mode = useFourierStore((s) => s.mode);
  const setMode = useFourierStore((s) => s.setMode);
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      className="w-full"
      value={mode}
      onValueChange={(value) => value && setMode(value as RenderMode)}
    >
      <ToggleGroupItem value="complex" className="flex-1" title="Complex 1D (M)">
        Complex 1D
      </ToggleGroupItem>
      <ToggleGroupItem value="dual-xy" className="flex-1" title="Dual X/Y (M)">
        Dual X/Y
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function EpicycleSection() {
  const n = useFourierStore((s) => s.epicycleCount);
  const max = useFourierStore((s) => s.spectrum?.complex.length ?? MAX_EPICYCLES);
  const setN = useFourierStore((s) => s.setEpicycleCount);
  const [draft, setDraft] = useState(String(n));
  useEffect(() => setDraft(String(n)), [n]);

  const commit = () => {
    const value = Number(draft);
    if (Number.isFinite(value)) setN(value);
    else setDraft(String(n));
  };

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <Label htmlFor="epicycle-count">Epicycles</Label>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          N = {n} / {max}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Slider
          aria-label="Number of epicycles (logarithmic)"
          min={0}
          max={SLIDER_STEPS}
          step={1}
          value={[logToPosition(n, 1, max)]}
          onValueChange={([p]) => setN(Math.round(positionToLog(p, 1, max)))}
        />
        <Input
          id="epicycle-count"
          className="h-7 w-16 px-2 text-right font-mono text-xs tabular-nums"
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        />
      </div>
    </section>
  );
}

function PlaybackSection() {
  const speed = useFourierStore((s) => s.speed);
  const isPlaying = useFourierStore((s) => s.isPlaying);
  const setSpeed = useFourierStore((s) => s.setSpeed);
  const togglePlaying = useFourierStore((s) => s.togglePlaying);
  const reset = useFourierStore((s) => s.reset);
  const fitView = useFourierStore((s) => s.fitView);

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <Label>Speed</Label>
        <span className="font-mono text-xs text-slate-400 tabular-nums">{speed.toFixed(2)}×</span>
      </div>
      <Slider
        aria-label="Animation speed (logarithmic)"
        min={0}
        max={SLIDER_STEPS}
        step={1}
        value={[logToPosition(speed, SPEED_MIN, SPEED_MAX)]}
        onValueChange={([p]) => setSpeed(Math.round(positionToLog(p, SPEED_MIN, SPEED_MAX) * 100) / 100)}
      />
      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" onClick={togglePlaying} title="Play / pause (Space)">
          {isPlaying ? <Pause /> : <Play />}
          {isPlaying ? 'Pause' : 'Play'}
        </Button>
        <Button variant="secondary" size="sm" onClick={reset} title="Restart the loop (R)">
          <RotateCcw />
          Reset
        </Button>
        <Button variant="secondary" size="sm" onClick={fitView} title="Fit view (F, or double-click)">
          <Maximize />
          Fit
        </Button>
      </div>
    </section>
  );
}

function DisplaySection() {
  const mode = useFourierStore((s) => s.mode);
  const showCircles = useFourierStore((s) => s.showCircles);
  const showGhost = useFourierStore((s) => s.showGhost);
  const followPen = useFourierStore((s) => s.followPen);
  const setShowCircles = useFourierStore((s) => s.setShowCircles);
  const setShowGhost = useFourierStore((s) => s.setShowGhost);
  const setFollowPen = useFourierStore((s) => s.setFollowPen);

  return (
    <section className="flex flex-col gap-3">
      <ToggleRow id="show-circles" label="Show circles" checked={showCircles} onChange={setShowCircles} />
      <ToggleRow id="show-ghost" label="Show original" checked={showGhost} onChange={setShowGhost} />
      <ToggleRow
        id="follow-pen"
        label="Follow pen"
        hint={mode === 'complex' ? undefined : 'Complex mode only'}
        checked={followPen}
        disabled={mode !== 'complex'}
        onChange={setFollowPen}
      />
    </section>
  );
}

function ToggleRow(props: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <Label htmlFor={props.id} className={props.disabled ? 'text-slate-500' : undefined}>
        {props.label}
        {props.hint && <span className="ml-1.5 text-xs font-normal text-slate-500">({props.hint})</span>}
      </Label>
      <Switch id={props.id} checked={props.checked} disabled={props.disabled} onCheckedChange={props.onChange} />
    </div>
  );
}

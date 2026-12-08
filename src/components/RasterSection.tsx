import { Wand2 } from 'lucide-react';
import { resetRasterThreshold, updateRasterParams } from '@/app/inputActions';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { RasterInterpretation } from '@/processing/raster/types';
import { useFourierStore } from '@/store/useFourierStore';
import { logToPosition, positionToLog, SLIDER_STEPS } from './sliderScales';

const MIN_FRAGMENT = 0.0001;
const MAX_FRAGMENT = 0.05;

/** Raster import controls, shown only while the shape comes from a pasted/uploaded image. */
export function RasterSection() {
  const source = useFourierStore((s) => s.source);
  const params = useFourierStore((s) => s.rasterParams);
  if (source?.kind !== 'raster') return null;

  return (
    <>
      <Separator />
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Image</h2>
          <span className="truncate text-xs text-slate-500" title={source.name}>
            {source.name}
          </span>
        </div>

        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          className="w-full"
          value={params.interpretation}
          onValueChange={(value) => value && updateRasterParams({ interpretation: value as RasterInterpretation })}
        >
          <ToggleGroupItem value="silhouette" className="flex-1" title="Outline of filled shapes (logos, maps)">
            Silhouette
          </ToggleGroupItem>
          <ToggleGroupItem value="lines" className="flex-1" title="Centerline of strokes (sketches, signatures)">
            Lines
          </ToggleGroupItem>
        </ToggleGroup>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label>Threshold</Label>
            <div className="flex items-center gap-1">
              <span className="font-mono text-xs text-slate-400 tabular-nums">{params.threshold}</span>
              <Button variant="ghost" size="icon-xs" onClick={resetRasterThreshold} title="Auto (Otsu)">
                <Wand2 />
              </Button>
            </div>
          </div>
          <Slider
            aria-label="Threshold"
            min={1}
            max={255}
            step={1}
            value={[params.threshold]}
            onValueChange={([threshold]) => updateRasterParams({ threshold })}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="raster-invert">Invert</Label>
          <Switch id="raster-invert" checked={params.invert} onCheckedChange={(invert) => updateRasterParams({ invert })} />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label>Min fragment size</Label>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {(params.minFragmentRatio * 100).toFixed(params.minFragmentRatio < 0.001 ? 2 : 1)}%
            </span>
          </div>
          <Slider
            aria-label="Minimum fragment size (logarithmic)"
            min={0}
            max={SLIDER_STEPS}
            step={1}
            value={[logToPosition(params.minFragmentRatio, MIN_FRAGMENT, MAX_FRAGMENT)]}
            onValueChange={([p]) => updateRasterParams({ minFragmentRatio: positionToLog(p, MIN_FRAGMENT, MAX_FRAGMENT) })}
          />
        </div>
      </section>
    </>
  );
}

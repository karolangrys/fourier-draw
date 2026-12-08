import { useDeferredValue, useMemo, type ReactNode } from 'react';
import { Copy, X } from 'lucide-react';
import { copyFormula } from '@/app/formulaActions';
import { Button } from '@/components/ui/button';
import { argumentText, buildFormula, DC_EPSILON, decimal, termCount, type FormulaTerm } from '@/domain/formula';
import { selectEpicycles } from '@/domain/reconstruct';
import type { Point2D } from '@/domain/types';
import { theme } from '@/renderer/theme';
import { useFourierStore } from '@/store/useFourierStore';

const MINUS = '−';

/**
 * Floating, non-modal window with the full explicit series for the current shape, mode and N. It follows
 * the N slider live (deferred, so dragging stays smooth at N = 1022) and copies the curve for Desmos or LaTeX.
 */
export function FormulaPanel() {
  const open = useFourierStore((s) => s.formulaOpen);
  const drawing = useFourierStore((s) => s.interaction === 'draw');
  const spectrum = useFourierStore((s) => s.spectrum);
  const mode = useFourierStore((s) => s.mode);
  const n = useDeferredValue(useFourierStore((s) => s.epicycleCount));
  const setOpen = useFourierStore((s) => s.setFormulaOpen);

  const model = useMemo(
    () => (open && spectrum ? buildFormula(selectEpicycles(spectrum, mode, n), spectrum.dc) : null),
    [open, spectrum, mode, n],
  );
  if (!open || drawing) return null;

  return (
    <section
      aria-label="Formula"
      className="glass absolute top-20 bottom-36 left-4 flex w-[400px] flex-col rounded-2xl text-sm"
    >
      <header className="flex items-start justify-between gap-3 border-b border-white/5 px-4 pt-4 pb-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-50">Formula</h2>
          <p className="text-xs text-slate-400">
            {model ? `${mode === 'complex' ? 'Complex 1D' : 'Dual X/Y'} · ${termCount(model)} terms, largest first` : 'No shape yet'}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close formula (E)" title="Close (E)">
          <X />
        </Button>
      </header>

      {model && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 select-text" style={{ fontFamily: theme.mathFont }}>
          <GeneralForm mode={model.mode} />
          {model.mode === 'complex' ? (
            <Series lhs="z(t)" offset={complexOffset(model.dc)} terms={model.terms} kind="exp" />
          ) : (
            <>
              <Series lhs="x(t)" offset={realOffset(model.dc.x)} terms={model.termsX} kind="cos" />
              <Series lhs="y(t)" offset={realOffset(model.dc.y)} terms={model.termsY} kind="cos" />
            </>
          )}
        </div>
      )}

      <footer className="flex flex-col gap-2 border-t border-white/5 px-4 pt-3 pb-4">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" disabled={!model} onClick={() => void copyFormula('desmos')} title="Parametric curve for desmos.com/calculator">
            <Copy /> Copy for Desmos
          </Button>
          <Button variant="secondary" size="sm" disabled={!model} onClick={() => void copyFormula('latex')} title="amsmath aligned block">
            <Copy /> Copy LaTeX
          </Button>
        </div>
        <p className="text-xs text-slate-500">
          t from 0 to 2π draws one loop; the shape spans −1…1 with the y axis up. Desmos uses 2πt, so its default
          range 0 ≤ t ≤ 1 fits.
        </p>
      </footer>
    </section>
  );
}

function GeneralForm({ mode }: { mode: 'complex' | 'dual-xy' }) {
  return (
    <p className="mb-3 text-[0.8rem] text-slate-400">
      {mode === 'complex' ? (
        <>
          z(t) = x(t) + i·y(t) = Σ A<sub>k</sub> e<sup>i(kt + φ<sub>k</sub>)</sup>
        </>
      ) : (
        <>
          x(t) = Σ A<sub>k</sub> cos(kt + φ<sub>k</sub>), &nbsp;y(t) = Σ B<sub>k</sub> cos(kt + ψ<sub>k</sub>)
        </>
      )}
    </p>
  );
}

function complexOffset(dc: Point2D): string | null {
  if (Math.hypot(dc.x, dc.y) <= DC_EPSILON) return null;
  return `(${decimal(dc.x, 4)} ${dc.y < 0 ? MINUS : '+'} ${decimal(Math.abs(dc.y), 4)}i)`.replace(/^\(-/, `(${MINUS}`);
}

function realOffset(value: number): string | null {
  return Math.abs(value) <= DC_EPSILON ? null : decimal(value, 4).replace('-', MINUS);
}

function Series(props: { lhs: string; offset: string | null; terms: readonly FormulaTerm[]; kind: 'exp' | 'cos' }) {
  const rows: { amp: string; expr: ReactNode }[] = [];
  if (props.offset) rows.push({ amp: props.offset, expr: null });
  for (const term of props.terms) {
    const arg = argumentText(term.freq, term.phase, 3);
    rows.push({
      amp: decimal(term.amp, 4),
      expr: props.kind === 'exp' ? <>e<sup>i({arg})</sup></> : <>cos({arg})</>,
    });
  }
  if (rows.length === 0) rows.push({ amp: '0', expr: null });

  return (
    <div className="mb-4 grid grid-cols-[auto_auto_1fr] items-baseline gap-x-2 gap-y-0.5 text-[0.95rem] leading-relaxed text-slate-200 tabular-nums">
      {rows.map((row, i) => (
        <div key={i} className="contents">
          <span className={i === 0 ? 'pr-1 text-slate-100 italic' : 'justify-self-end text-slate-500'}>{i === 0 ? `${props.lhs} =` : '+'}</span>
          <span>{row.amp}</span>
          <span>{row.expr}</span>
        </div>
      ))}
    </div>
  );
}

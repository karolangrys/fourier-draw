import { toast } from 'sonner';
import { buildFormula, toDesmos, toLatex, type FormulaModel } from '@/domain/formula';
import { selectEpicycles } from '@/domain/reconstruct';
import { fourierStore } from '@/store/fourierStore';

export type FormulaFormat = 'desmos' | 'latex';

/** The explicit series for the current shape, mode and N, or null without a shape. */
export function currentFormula(): FormulaModel | null {
  const { spectrum, mode, epicycleCount } = fourierStore.getState();
  if (!spectrum) return null;
  return buildFormula(selectEpicycles(spectrum, mode, epicycleCount), spectrum.dc);
}

export async function copyFormula(format: FormulaFormat): Promise<void> {
  const model = currentFormula();
  if (!model) return;
  const text = format === 'desmos' ? toDesmos(model) : toLatex(model);
  try {
    await navigator.clipboard.writeText(text);
    if (format === 'desmos') {
      toast.success('Desmos curve copied', { description: 'Paste it into an empty expression at desmos.com/calculator.' });
    } else {
      toast.success('LaTeX copied', { description: 'An amsmath aligned block, four terms per line.' });
    }
  } catch {
    toast.error('Could not access the clipboard.');
  }
}

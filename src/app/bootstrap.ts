import { DEFAULT_PRESET_ID } from '@/presets/defaultPaths';
import { loadPreset } from './actions';
import { applyShareLinkFromUrl, clearShareHashOnShapeChange } from './shareActions';

let started = false;

/** Initial shape: a valid share link wins; otherwise the default preset auto-plays. */
export async function bootstrap(): Promise<void> {
  if (started) return;
  started = true;
  if (!(await applyShareLinkFromUrl())) await loadPreset(DEFAULT_PRESET_ID);
  clearShareHashOnShapeChange();
}

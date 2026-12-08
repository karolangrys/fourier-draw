import { toast } from 'sonner';
import { buildShareHash, parseShareHash, type ShareState } from '@/domain/shareCodec';
import { findPreset } from '@/presets/defaultPaths';
import { fourierStore } from '@/store/fourierStore';
import { loadPreset } from './actions';

const store = fourierStore;

/** Writes the current shape, mode and N into the URL hash and copies the link. */
export async function copyShareLink(): Promise<void> {
  const { source, sampledPath, mode, epicycleCount } = store.getState();
  if (!sampledPath) return;
  const state: ShareState = {
    mode,
    n: epicycleCount,
    source: source?.kind === 'preset' ? { kind: 'preset', id: source.id } : { kind: 'path', path: sampledPath },
  };
  const hash = await buildShareHash(state);
  const url = `${location.origin}${location.pathname}${location.search}${hash}`;
  history.replaceState(null, '', url);
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied to clipboard');
  } catch {
    toast.info('Link is in the address bar — copy it from there.');
  }
}

/** Applies a share link from the current URL. Returns false if there is none or it is invalid. */
export async function applyShareLinkFromUrl(): Promise<boolean> {
  if (!location.hash) return false;
  const shared = await parseShareHash(location.hash);
  if (!shared) return false;
  if (shared.source.kind === 'preset') {
    if (!findPreset(shared.source.id) || !(await loadPreset(shared.source.id))) return false;
  } else {
    store.getState().setSampledShape(shared.source.path, { kind: 'shared' });
  }
  store.getState().setMode(shared.mode);
  store.getState().setEpicycleCount(shared.n);
  store.getState().dismissHint();
  return true;
}

/** Once the visitor changes the shape, the hash no longer describes it, so drop it from the URL. */
export function clearShareHashOnShapeChange(): void {
  store.subscribe((state, previous) => {
    if (state.shapeVersion !== previous.shapeVersion && location.hash) {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    }
  });
}

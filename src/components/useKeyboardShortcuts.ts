import { useEffect } from 'react';
import { cancelDrawing, commitDrawing, startDrawing, undoStroke } from '@/app/actions';
import { fourierStore } from '@/store/fourierStore';
import { stepEpicycleCount } from './sliderScales';

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.getAttribute('role') === 'combobox';
}

/**
 * Space play/pause · R reset · F fit · D draw · V view · M toggle mode · E formula window ·
 * ←/→ N ∓/± one log step · Enter animate drawing · Ctrl+Z undo stroke · Esc cancel drawing / close formula.
 */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditable(event.target) || event.altKey || event.metaKey) return;
      const state = fourierStore.getState();
      const drawing = state.interaction === 'draw';

      if (event.ctrlKey) {
        if (drawing && event.key.toLowerCase() === 'z') {
          event.preventDefault();
          undoStroke();
        }
        return;
      }

      const handled = (() => {
        switch (event.key) {
          case 'Enter':
            if (drawing) commitDrawing();
            return drawing;
          case 'Escape':
            if (drawing) cancelDrawing();
            else if (state.formulaOpen) state.setFormulaOpen(false);
            else return false;
            return true;
          case ' ':
            if (!drawing) state.togglePlaying();
            return true;
          case 'ArrowRight':
          case 'ArrowLeft': {
            const max = state.spectrum?.complex.length ?? 1;
            state.setEpicycleCount(stepEpicycleCount(state.epicycleCount, event.key === 'ArrowRight' ? 1 : -1, max));
            return true;
          }
        }
        switch (event.key.toLowerCase()) {
          case 'r':
            state.reset();
            return true;
          case 'f':
            state.fitView();
            return true;
          case 'd':
            if (!drawing) startDrawing();
            return true;
          case 'v':
            if (drawing) cancelDrawing();
            return true;
          case 'm':
            state.toggleMode();
            return true;
          case 'e':
            state.toggleFormula();
            return true;
        }
        return false;
      })();

      if (handled) {
        event.preventDefault();
        state.dismissHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

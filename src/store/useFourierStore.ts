import { useStore } from 'zustand';
import { fourierStore, type FourierStore } from './fourierStore';

/** React binding for the vanilla Fourier store. */
export function useFourierStore<T>(selector: (state: FourierStore) => T): T {
  return useStore(fourierStore, selector);
}

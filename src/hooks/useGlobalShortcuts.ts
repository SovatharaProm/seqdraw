import { useEffect } from 'react';
import { requestFit } from '../lib/fit';
import { usePages } from '../state/pages';
import { useStore } from '../state/store';
import { openDialog, save } from '../ui/fileActions';

const BINDINGS: { match: (k: string, e: KeyboardEvent) => boolean; run: (e: KeyboardEvent) => void }[] = [
  { match: (k) => k === 's', run: (e) => save(e.shiftKey) },
  { match: (k) => k === 'o', run: () => openDialog() },
  { match: (k, e) => k === 'z' && !e.shiftKey, run: () => useStore.getState().undo() },
  { match: (k, e) => (k === 'z' && e.shiftKey) || k === 'y', run: () => useStore.getState().redo() },
  { match: (k) => k === '0', run: () => requestFit() },
];

export function useGlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'PageUp' || e.key === 'PageDown')) {
        e.preventDefault();
        return usePages.getState().step(e.key === 'PageUp' ? -1 : 1);
      }
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      const b = BINDINGS.find((q) => q.match(k, e));
      if (!b) return;
      e.preventDefault();
      b.run(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

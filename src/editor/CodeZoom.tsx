import type { KeyboardEvent } from 'react';
import { getEditorView } from './CodeEditor';
import { CODE_SIZE, CODE_SIZE_RANGE, usePanel } from '../state/panel';
import { keys } from '../lib/platform';

function setSize(size: number) {
  usePanel.getState().setSize(size);
  requestAnimationFrame(() => getEditorView()?.requestMeasure());
}

export function codeZoomKey(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey)) return;
  const { size } = usePanel.getState();
  if (e.key === '=' || e.key === '+') setSize(size + 1);
  else if (e.key === '-') setSize(size - 1);
  else if (e.key === '0') setSize(CODE_SIZE);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

export function CodeZoom() {
  const size = usePanel((s) => s.size);
  return (
    <span className="code-zoom" role="group" aria-label="Code text size">
      <button onClick={() => setSize(size - 1)} disabled={size <= CODE_SIZE_RANGE[0]} data-tip={keys('Smaller code text (⌘−)')} aria-label="Smaller code text">−</button>
      <button className="code-zoom-pct" onClick={() => setSize(CODE_SIZE)} data-tip={keys('Reset code text size (⌘0)')}>{Math.round((size / CODE_SIZE) * 100)}%</button>
      <button onClick={() => setSize(size + 1)} disabled={size >= CODE_SIZE_RANGE[1]} data-tip={keys('Larger code text (⌘+)')} aria-label="Larger code text">+</button>
    </span>
  );
}

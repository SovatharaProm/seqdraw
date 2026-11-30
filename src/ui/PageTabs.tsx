import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { isBlankDiagram } from '../core/diagram';
import { usePages } from '../state/pages';
import { useStore } from '../state/store';
import { IconButton } from './components/Button';
import { Icons } from './icons';

function RenameField({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(name);
  return (
    <input
      className="page-rename"
      value={value}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onDone(value);
        if (e.key === 'Escape') onDone(null);
      }}
      aria-label="Page name"
      spellCheck={false}
      style={{ width: `${Math.max(value.length, 4) + 2}ch` }}
    />
  );
}

export function PageTabs() {
  const { pages, active } = usePages(useShallow((s) => ({ pages: s.pages, active: s.active })));
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; over: number } | null>(null);
  const { show, add, duplicate, rename, remove, move } = usePages.getState();
  const several = pages.length > 1;

  const close = (id: string) => {
    const code = id === active ? useStore.getState().code : pages.find((p) => p.id === id)?.code ?? '';
    const name = pages.find((p) => p.id === id)?.name;
    if (isBlankDiagram(code) || window.confirm(`Delete "${name}"? Its diagram is removed from this project.`)) remove(id);
  };

  return (
    <nav className="pages" aria-label="Pages">
      <div className="pages-list" role="tablist">
        {pages.map((p, i) => (
          <div
            key={p.id}
            className={`page-tab${p.id === active ? ' active' : ''}${drag?.id === p.id ? ' dragging' : ''}${drag && drag.id !== p.id && drag.over === i ? ' drop' : ''}`}
            draggable={renaming !== p.id}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', p.name);
              setDrag({ id: p.id, over: i });
            }}
            onDragOver={(e) => {
              if (!drag) return;
              e.preventDefault();
              if (drag.over !== i) setDrag({ ...drag, over: i });
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag) move(drag.id, i);
              setDrag(null);
            }}
            onDragEnd={() => setDrag(null)}
          >
            {renaming === p.id ? (
              <RenameField
                name={p.name}
                onDone={(name) => {
                  if (name !== null) rename(p.id, name);
                  setRenaming(null);
                }}
              />
            ) : (
              <button
                role="tab"
                aria-selected={p.id === active}
                onClick={() => show(p.id)}
                onDoubleClick={() => setRenaming(p.id)}
                data-tip="Double-click to rename, drag to reorder"
              >
                {p.name}
              </button>
            )}
            {several && renaming !== p.id && (
              <IconButton className="page-close" label={`Delete ${p.name}`} onClick={() => close(p.id)}>
                <Icons.close />
              </IconButton>
            )}
          </div>
        ))}
      </div>
      <IconButton className="page-action" label="Add a page" onClick={add}><Icons.plus /></IconButton>
      <IconButton className="page-action" label="Duplicate this page" onClick={() => duplicate(active)}><Icons.duplicate /></IconButton>
    </nav>
  );
}

import { useState } from 'react';
import { usePages } from '../state/pages';
import { useStore } from '../state/store';
import { EXAMPLES } from './examples';
import { useAppearance } from '../state/appearance';
import { Icons, Logo } from './icons';
import { IconButton } from './components/Button';
import { Menu } from './components/Menu';
import { exportAs, newPage, newProject, openDialog, save, type ExportFormat } from './fileActions';
import { keys } from '../lib/platform';

function AppearanceToggle() {
  const dark = useAppearance((s) => s.appearance === 'dark');
  return (
    <IconButton label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => useAppearance.getState().toggle()}>
      {dark ? <Icons.sun /> : <Icons.moon />}
    </IconButton>
  );
}

const QUALITY: [number, string][] = [
  [1, 'Standard'],
  [2, 'Sharp'],
  [3, 'Sharper'],
  [4, 'Print'],
];

function ExportMenu() {
  const [embed, setEmbed] = useState(true);
  const [scale, setScale] = useState(2);
  const pageCount = usePages((s) => s.pages.length);
  const several = pageCount > 1;
  const item = (format: ExportFormat, label: string, hint: string, tip: string, close: () => void) => (
    <button
      className="menu-item"
      data-tip={tip}
      onClick={() => {
        close();
        exportAs(format, { embed, scale });
      }}
    >
      <span>{label}</span>
      <small>{hint}</small>
    </button>
  );
  return (
    <Menu label={<><Icons.export /> Export</>} title="Download or copy the diagram">
      {(close) => (
        <>
          <div className="menu-section">Image</div>
          {item('png', 'PNG', QUALITY.find(([s]) => s === scale)![1].toLowerCase(), 'Image for docs, slides and chat', close)}
          {item('png-transparent', 'PNG (transparent)', 'no background', 'PNG with no background, for dark slides or overlays', close)}
          {item('svg', 'SVG', 'vector, scalable', 'Stays sharp at any size, and opens in Figma or Illustrator', close)}
          {item('pdf', 'PDF', 'vector, print-ready', 'Vector PDF of this page, to print or attach', close)}
          {several && item('pdf-all', 'PDF (all pages)', `${pageCount} pages, one file`, 'Every page that has a diagram, one per PDF page', close)}
          <div className="menu-options">
            <label className="menu-option" data-tip="Hide the project inside the image so you can drop it back into SeqDraw and keep editing">
              <input type="checkbox" checked={embed} onChange={(e) => setEmbed(e.target.checked)} />
              <span>
                Keep editable
                <small>Reopen the PNG/SVG in SeqDraw later. Turn off to share only the picture.</small>
              </span>
            </label>
            <label className="menu-option stack">
              <span className="menu-option-row">
                PNG quality
                <select value={scale} onChange={(e) => setScale(+e.target.value)}>
                  {QUALITY.map(([s, name]) => (
                    <option key={s} value={s}>{name} {s}×</option>
                  ))}
                </select>
              </span>
              <small>Higher is sharper, but a bigger file. SVG and PDF are always sharp.</small>
            </label>
          </div>
          <div className="menu-section">Share</div>
          {item('copy-link', 'Copy share link', 'no upload', 'The whole project travels inside the link, after the #, which is never sent to a server. Anyone who opens it gets their own copy.', close)}
          <div className="menu-section">Code</div>
          {item('mmd', 'Mermaid file (.mmd)', 'plain text', 'Download the Mermaid code as a .mmd file', close)}
          {item('copy-code', 'Copy Mermaid code', 'clipboard', 'Paste it into GitHub, Notion or the Mermaid Live Editor', close)}
          {item('copy-markdown', 'Copy as Markdown', '```mermaid block', 'A fenced block that renders in GitHub and GitLab Markdown', close)}
          {item('copy-svg', 'Copy SVG markup', 'clipboard', 'Paste the vector into HTML or a design tool', close)}
        </>
      )}
    </Menu>
  );
}

export function Toolbar({ onHelp }: { onHelp: () => void }) {
  const fileName = useStore((s) => s.fileName);
  const dirty = useStore((s) => s.dirty);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const { undo, redo, setFileName } = useStore.getState();

  return (
    <header className="toolbar">
      <div className="brand">
        <Logo />
        <span>SeqDraw</span>
      </div>
      <div className="file-name">
        <input value={fileName} onChange={(e) => setFileName(e.target.value)} aria-label="Diagram name" spellCheck={false} />
        {dirty && <span className="dirty" data-tip="Unsaved changes">●</span>}
      </div>

      <div className="tool-group">
        <Menu label={<><Icons.newFile /> New</>} title="Add a page, or start a new project">
          {(close) => (
            <>
              <div className="menu-section">Blank page</div>
              <button className="menu-item" data-tip="Add an empty page and draw with shapes from the palette" onClick={() => (close(), newPage('', undefined, 'draw'))}>
                <span>Draw</span>
                <small>shapes on the canvas</small>
              </button>
              <button className="menu-item" data-tip="Add an empty page and type Mermaid" onClick={() => (close(), newPage('', undefined, 'code'))}>
                <span>Write code</span>
                <small>Mermaid syntax</small>
              </button>
              {(['Sequence', 'Flowchart'] as const).map((group) => (
                <div key={group}>
                  <div className="menu-section">{group === 'Sequence' ? 'Sequence diagrams' : 'Flowcharts'}</div>
                  {EXAMPLES.filter((ex) => ex.group === group).map((ex) => (
                    <button key={ex.name} className="menu-item" data-tip="Add this example as a new page. Your other pages stay." onClick={() => (close(), newPage(ex.code, ex.name))}>
                      <span>{ex.name}</span>
                    </button>
                  ))}
                </div>
              ))}
              <div className="menu-section">Project</div>
              <button className="menu-item" data-tip="Close every page and start over with one empty page" onClick={() => (close(), newProject())}>
                <span>New project</span>
                <small>removes all pages</small>
              </button>
            </>
          )}
        </Menu>
        <button onClick={openDialog} data-tip={keys('Open a .seqd, .mmd, or editable PNG/SVG file (⌘O)')}><Icons.folder /> Open</button>
        <button className="primary" onClick={() => save()} data-tip={keys('Save a .seqd file you can reopen later (⌘S)')}><Icons.save /> Save</button>
        <ExportMenu />
      </div>

      <div className="tool-group">
        <IconButton label="Undo" shortcut="⌘Z" onClick={undo} disabled={!canUndo}><Icons.undo /></IconButton>
        <IconButton label="Redo" shortcut="⇧⌘Z" onClick={redo} disabled={!canRedo}><Icons.redo /></IconButton>
      </div>

      <div className="spacer" />
      <AppearanceToggle />
      <IconButton label="Help & shortcuts" onClick={onHelp}><Icons.help /></IconButton>
    </header>
  );
}

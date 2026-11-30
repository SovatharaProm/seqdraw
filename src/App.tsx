import { useRef, useState } from 'react';
import { Canvas } from './canvas/Canvas';
import { EditorPane } from './editor/EditorPane';
import { FlowBadges } from './ui/FlowBadges';
import { useFileDrop } from './hooks/useFileDrop';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { codeWidth, usePanel } from './state/panel';
import { loadFile } from './ui/fileActions';
import { EmptyHint } from './ui/EmptyHint';
import { HelpDialog } from './ui/HelpDialog';
import { Icons } from './ui/icons';
import { Inspector } from './ui/inspector/Inspector';
import { Assistant } from './ui/assistant/Assistant';
import { useAssistant } from './state/assistant';
import { PageTabs } from './ui/PageTabs';
import { Palette } from './ui/Palette';
import { Splitter } from './ui/Splitter';
import { Toasts } from './ui/Toasts';
import { Toolbar } from './ui/Toolbar';
import { Tooltips } from './ui/components/Tooltip';

export default function App() {
  const [help, setHelp] = useState(false);
  const codeOpen = usePanel((s) => s.open);
  const split = usePanel((s) => s.split);
  const dock = useAssistant((s) => (s.open && s.layout === 'dock' ? s.size.width : 0));
  const main = useRef<HTMLElement>(null);
  const dropping = useFileDrop(loadFile);
  useGlobalShortcuts();

  return (
    <div className="app">
      <Toolbar onHelp={() => setHelp(true)} />
      <PageTabs />
      <main ref={main} className={codeOpen ? '' : 'code-closed'} style={{ ['--split' as string]: codeWidth(split) }}>
        {codeOpen && (
          <>
            <EditorPane />
            <Splitter container={main} />
          </>
        )}
        <section className="canvas-pane" aria-label="Diagram" style={{ ['--dock' as string]: `${dock}px` }}>
          <Canvas />
          <Palette />
          <Inspector />
          <FlowBadges />
          <EmptyHint />
          <Assistant />
          {!codeOpen && (
            <button className="code-open" onClick={() => usePanel.getState().setOpen(true)} data-tip="Show code" aria-label="Show code">
              <Icons.code /> Code <Icons.chevronRight />
            </button>
          )}
        </section>
      </main>
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {dropping && <div className="drop-overlay">Drop a .seqd, .mmd, or editable PNG/SVG file to open it</div>}
      <Toasts />
      <Tooltips />
    </div>
  );
}

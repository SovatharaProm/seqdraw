import { useEffect, useState } from 'react';
import { STRINGS } from '../../assistant/strings';
import { useAssistant } from '../../state/assistant';
import { usePanel } from '../../state/panel';
import { AssistantHeader } from './AssistantHeader';
import { AssistantSettings } from './AssistantSettings';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { Resizer } from './Resizer';

export function AssistantPanel({ open }: { open: boolean }) {
  const size = useAssistant((s) => s.size);
  const docked = useAssistant((s) => s.layout === 'dock');
  const hasKey = useAssistant((s) => s.apiKey !== '');
  const raised = usePanel((s) => s.zoomBar === 'bottom');
  const [settings, setSettings] = useState(false);
  const [dropping, setDropping] = useState(false);
  const chatting = !settings && hasKey;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useAssistant.getState().setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <aside
      className={`assistant ${docked ? 'docked' : 'floating'}${raised && !docked ? ' raised' : ''}${open ? '' : ' closed'}${dropping ? ' dropping' : ''}`}
      style={docked ? { width: size.width } : { width: size.width, height: size.height }}
      aria-label={STRINGS.title}
      inert={!open}
      data-own-drop
      data-drop-label={STRINGS.dropPictures}
      onDragOver={(e) => {
        if (!chatting || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)}
      onDrop={(e) => {
        setDropping(false);
        if (!chatting) return;
        e.preventDefault();
        void useAssistant.getState().attach(e.dataTransfer.files);
      }}
    >
      <Resizer docked={docked} />
      <AssistantHeader settings={settings} onSettings={() => setSettings(!settings)} />
      {!chatting ? (
        <AssistantSettings onDone={() => setSettings(false)} />
      ) : (
        <>
          <MessageList />
          <Composer />
        </>
      )}
    </aside>
  );
}

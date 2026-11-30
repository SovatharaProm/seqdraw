import { useShallow } from 'zustand/react/shallow';
import { maskKey } from '../../assistant/config';
import { STRINGS } from '../../assistant/strings';
import { useAssistant } from '../../state/assistant';
import { IconButton } from '../components/Button';
import { Icons } from '../icons';

export function AssistantHeader({ settings, onSettings }: { settings: boolean; onSettings: () => void }) {
  const { apiKey, chatty, streaming, docked } = useAssistant(
    useShallow((s) => ({
      apiKey: s.apiKey,
      chatty: s.messages.length > 0,
      streaming: s.status.kind === 'streaming',
      docked: s.layout === 'dock',
    })),
  );
  const { clear, setLayout, setOpen } = useAssistant.getState();

  return (
    <header className="assistant-head">
      <span className="assistant-avatar" aria-hidden>
        <Icons.sparkles />
      </span>
      <div className="assistant-title">
        <b>{STRINGS.title}</b>
        {apiKey && <small data-tip={STRINGS.keyInUse}>{maskKey(apiKey)}</small>}
      </div>
      {!!apiKey && !settings && (
        <IconButton label={STRINGS.clear} disabled={!chatty || streaming} onClick={clear}>
          <Icons.newChat />
        </IconButton>
      )}
      <IconButton label={docked ? STRINGS.float : STRINGS.dock} aria-pressed={docked} onClick={() => setLayout(docked ? 'float' : 'dock')}>
        {docked ? <Icons.float /> : <Icons.dock />}
      </IconButton>
      {!!apiKey && (
        <IconButton label={settings ? STRINGS.back : STRINGS.settings} aria-pressed={settings} onClick={onSettings}>
          {settings ? <Icons.chevronLeft /> : <Icons.settings />}
        </IconButton>
      )}
      <IconButton label={STRINGS.close} shortcut="Esc" onClick={() => setOpen(false)}>
        <Icons.close />
      </IconButton>
    </header>
  );
}

import type { Ref } from 'react';
import { STRINGS } from '../../assistant/strings';
import { useAssistant } from '../../state/assistant';
import { usePanel } from '../../state/panel';
import { Icons } from '../icons';

export function AssistantLauncher({ open, ref }: { open: boolean; ref: Ref<HTMLButtonElement> }) {
  const raised = usePanel((s) => s.zoomBar === 'bottom');
  return (
    <button
      ref={ref}
      className={`assistant-launcher${raised ? ' raised' : ''}${open ? ' hidden' : ''}`}
      onClick={() => useAssistant.getState().setOpen(true)}
      data-tip={STRINGS.launch}
      aria-label={STRINGS.launch}
      aria-expanded={open}
    >
      <Icons.sparkles />
      <span>{STRINGS.launchLabel}</span>
    </button>
  );
}

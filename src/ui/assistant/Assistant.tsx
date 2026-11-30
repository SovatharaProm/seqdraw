import { useEffect, useRef } from 'react';
import { useAssistant } from '../../state/assistant';
import { AssistantLauncher } from './AssistantLauncher';
import { AssistantPanel } from './AssistantPanel';

export function Assistant() {
  const open = useAssistant((s) => s.open);
  const launcher = useRef<HTMLButtonElement>(null);
  const was = useRef(open);

  useEffect(() => {
    if (was.current && !open) launcher.current?.focus();
    was.current = open;
  }, [open]);

  return (
    <>
      <AssistantLauncher ref={launcher} open={open} />
      <AssistantPanel open={open} />
    </>
  );
}

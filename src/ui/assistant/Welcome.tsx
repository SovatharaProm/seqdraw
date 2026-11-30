import { useRef } from 'react';
import { STRINGS } from '../../assistant/strings';
import { keys } from '../../lib/platform';
import { useAssistant } from '../../state/assistant';
import { Icons } from '../icons';

export function Welcome() {
  const picker = useRef<HTMLInputElement>(null);
  const { send, attach } = useAssistant.getState();

  return (
    <div className="assistant-welcome">
      <span className="assistant-avatar large" aria-hidden>
        <Icons.sparkles />
      </span>
      <h2>{STRINGS.greeting}</h2>
      <p>{STRINGS.greetingHint(keys('⌘Z'))}</p>
      <div className="assistant-chips">
        {STRINGS.suggestions.map((s) => (
          <button key={s.label} type="button" className="assistant-chip" data-tip={s.prompt} onClick={() => void send(s.prompt)}>
            {s.label}
          </button>
        ))}
        <button type="button" className="assistant-chip" onClick={() => picker.current?.click()}>
          <Icons.picture /> {STRINGS.fromPicture}
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void attach(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

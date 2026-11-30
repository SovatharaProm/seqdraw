import { useState } from 'react';
import { KEYS_URL } from '../../assistant/config';
import { STRINGS } from '../../assistant/strings';
import { useAssistant } from '../../state/assistant';
import { Field } from '../components/Field';

export function AssistantSettings({ onDone }: { onDone: () => void }) {
  const apiKey = useAssistant((s) => s.apiKey);
  const [key, setKey] = useState(apiKey);

  const save = () => {
    useAssistant.getState().setApiKey(key);
    if (key.trim()) onDone();
  };

  return (
    <div className="assistant-settings">
      <Field label={STRINGS.keyLabel}>
        <input
          type="password"
          value={key}
          placeholder={STRINGS.keyPlaceholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
      </Field>
      <button className="primary" onClick={save} disabled={key.trim() === apiKey}>
        {apiKey ? STRINGS.updateKey : STRINGS.start}
      </button>
      <p className="assistant-note">
        {STRINGS.privacy} <a href={KEYS_URL} target="_blank" rel="noreferrer">{STRINGS.console}</a>.
      </p>
    </div>
  );
}

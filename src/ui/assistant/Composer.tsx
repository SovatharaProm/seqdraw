import { memo, useEffect, useRef, useState } from 'react';
import { pictureUrl } from '../../assistant/chat';
import { MAX_PICTURES, PROMPT_MAX_HEIGHT, PROMPT_ROWS } from '../../assistant/config';
import { STRINGS } from '../../assistant/strings';
import { useAssistant } from '../../state/assistant';
import { IconButton } from '../components/Button';
import { Icons } from '../icons';

export const Composer = memo(function Composer() {
  const open = useAssistant((s) => s.open);
  const streaming = useAssistant((s) => s.status.kind === 'streaming');
  const pictures = useAssistant((s) => s.pictures);
  const [prompt, setPrompt] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { attach, detach } = useAssistant.getState();

  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  const grow = () => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    const frame = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + frame, PROMPT_MAX_HEIGHT)}px`;
  };

  const ready = prompt.trim() !== '' || pictures.length > 0;

  const send = () => {
    if (!ready || streaming) return;
    const text = prompt.trim();
    setPrompt('');
    void useAssistant.getState().send(text, pictures);
    const el = box.current;
    if (!el) return;
    el.style.height = '';
    el.focus();
  };

  return (
    <div className="assistant-compose">
      <div className="assistant-input" onClick={(e) => e.target === e.currentTarget && box.current?.focus()}>
        {pictures.length > 0 && (
          <div className="assistant-attached">
            {pictures.map((p, i) => (
              <span key={i} className="assistant-thumb">
                <img src={pictureUrl(p)} alt="" />
                <button type="button" aria-label={STRINGS.removePicture} data-tip={STRINGS.removePicture} onClick={() => detach(i)}>
                  <Icons.close />
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={box}
          rows={PROMPT_ROWS}
          value={prompt}
          placeholder={STRINGS.placeholder}
          aria-label={STRINGS.placeholder}
          onChange={(e) => {
            setPrompt(e.target.value);
            grow();
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
            if (!files.length) return;
            e.preventDefault();
            void attach(files);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && 'zy'.includes(e.key.toLowerCase())) e.stopPropagation();
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            send();
          }}
        />
        <div className="assistant-input-bar">
          <IconButton label={STRINGS.attach} disabled={pictures.length >= MAX_PICTURES} onClick={() => picker.current?.click()}>
            <Icons.picture />
          </IconButton>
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
          <small>{STRINGS.sendHint}</small>
          {streaming ? (
            <IconButton label={STRINGS.stop} className="assistant-send" onClick={() => useAssistant.getState().stop()}><Icons.stop /></IconButton>
          ) : (
            <IconButton label={STRINGS.send} className="assistant-send primary" disabled={!ready} onClick={send}><Icons.send /></IconButton>
          )}
        </div>
      </div>
    </div>
  );
});

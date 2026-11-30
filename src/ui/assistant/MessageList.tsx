import { memo, useEffect, useRef } from 'react';
import { SCROLL_SLACK } from '../../assistant/config';
import { STRINGS } from '../../assistant/strings';
import { stillPinned } from '../../assistant/scroll';
import { useAssistant } from '../../state/assistant';
import { Message } from './Message';
import { Welcome } from './Welcome';

export const MessageList = memo(function MessageList() {
  const messages = useAssistant((s) => s.messages);
  const live = useAssistant((s) => (s.status.kind === 'streaming' ? s.status.id : null));
  const error = useAssistant((s) => (s.status.kind === 'error' ? s.status.message : null));
  const box = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const pin = useRef({ pinned: true, top: 0 });
  const turns = useRef({ seen: messages.length, now: messages.length });
  turns.current.now = messages.length;

  useEffect(() => {
    const el = box.current;
    if (!el || !log.current) return;
    const follow = new ResizeObserver(() => {
      const fresh = turns.current.seen !== turns.current.now;
      turns.current.seen = turns.current.now;
      if (fresh) pin.current.pinned = true;
      if (pin.current.pinned) el.scrollTo({ top: el.scrollHeight, behavior: fresh ? 'smooth' : 'auto' });
    });
    follow.observe(log.current);
    return () => follow.disconnect();
  }, []);

  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    pin.current = { pinned: stillPinned(pin.current.pinned, pin.current.top, el, SCROLL_SLACK), top: el.scrollTop };
  };

  return (
    <div className="assistant-body" ref={box} onScroll={onScroll} role="log" aria-live="polite" aria-label={STRINGS.log}>
      <div className="assistant-log" ref={log}>
        {messages.length === 0 && <Welcome />}
        {messages.map((m) => (
          <Message key={m.id} message={m} live={m.id === live} />
        ))}
        {error && <div className="assistant-error">{error}</div>}
      </div>
    </div>
  );
});

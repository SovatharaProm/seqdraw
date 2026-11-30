import { memo } from 'react';
import { pictureUrl, type Change, type ChatMessage, type Picture } from '../../assistant/chat';
import { STRINGS } from '../../assistant/strings';
import { stripFences } from '../../assistant/extract';
import { useRevealedText } from '../../hooks/useRevealedText';
import { Icons } from '../icons';
import { ChangeReview } from './ChangeReview';

const Typing = ({ label }: { label: boolean }) => (
  <span className="assistant-typing" role="img" aria-label={STRINGS.writing}>
    <i />
    <i />
    <i />
    {label && <small>{STRINGS.writing}</small>}
  </span>
);

function Outcome({ id, change }: { id: string; change: Change }) {
  if (change.state === 'pending') return <ChangeReview id={id} change={change} />;
  if (change.state === 'discarded') return <span className="assistant-applied muted">{STRINGS.discarded}</span>;
  return <span className="assistant-applied"><Icons.check /> {STRINGS.applied}</span>;
}

function Reply({ id, text, change, live }: { id: string; text: string; change: Change | null; live: boolean }) {
  const prose = stripFences(text);
  const shown = useRevealedText(prose, live);
  const caughtUp = shown === prose;
  return (
    <div className={`assistant-msg reply${change?.state === 'pending' && caughtUp ? ' reviewing' : ''}`}>
      <span className="assistant-avatar small" aria-hidden>
        <Icons.sparkles />
      </span>
      <div className="assistant-reply">
        {shown}
        {live && caughtUp && <Typing label={shown !== ''} />}
        {change && caughtUp && <Outcome id={id} change={change} />}
      </div>
    </div>
  );
}

const Pictures = ({ pictures }: { pictures: Picture[] }) => (
  <span className="assistant-pictures">
    {pictures.map((p, i) => (
      <img key={i} src={pictureUrl(p)} alt="" />
    ))}
  </span>
);

export const Message = memo(function Message({ message, live }: { message: ChatMessage; live: boolean }) {
  if (message.role === 'user') {
    return (
      <div className="assistant-msg user">
        {message.pictures.length > 0 && <Pictures pictures={message.pictures} />}
        {message.text}
      </div>
    );
  }
  return <Reply id={message.id} text={message.text} change={message.change} live={live} />;
});

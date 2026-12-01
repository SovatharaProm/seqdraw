import { useEffect, useState } from 'react';
import { REVEAL_FRAMES } from '../assistant/config';
import { revealStep } from '../assistant/reveal';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useRevealedText(text: string, live: boolean): string {
  const [shown, setShown] = useState(() => (live && !reducedMotion() ? 0 : text.length));
  const target = text.length;

  useEffect(() => {
    if (shown >= target) return;
    if (reducedMotion()) return setShown(target);
    const frame = requestAnimationFrame(() => setShown(revealStep(shown, target, REVEAL_FRAMES)));
    return () => cancelAnimationFrame(frame);
  }, [shown, target]);

  return shown >= target ? text : text.slice(0, shown);
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY = 450;
const WARM = 300;
const GAP = 6;
const MARGIN = 8;

interface Tip {
  text: string;
  anchor: DOMRect;
  visible: boolean;
}

const tipOf = (node: EventTarget | null) => (node instanceof Element ? node.closest('[data-tip]') : null);

export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let target: Element | null = null;
    let showing = false;
    let warmUntil = 0;

    const show = (el: Element) => {
      const text = el.getAttribute('data-tip');
      clearTimeout(timer);
      target = el;
      if (!text || el.getAttribute('aria-expanded') === 'true') return;
      const open = () => {
        showing = true;
        setTip({ text, anchor: el.getBoundingClientRect(), visible: true });
      };
      if (performance.now() < warmUntil) open();
      else timer = setTimeout(open, DELAY);
    };

    const hide = () => {
      clearTimeout(timer);
      if (showing) warmUntil = performance.now() + WARM;
      showing = false;
      target = null;
      setTip((t) => (t?.visible ? { ...t, visible: false } : t));
    };

    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = tipOf(e.target);
      if (el === target) return;
      if (el) show(el);
      else hide();
    };
    const out = (e: PointerEvent) => !e.relatedTarget && hide();
    const focus = (e: FocusEvent) => {
      const el = tipOf(e.target);
      if (el && el.matches(':focus-visible')) show(el);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    const scroll = (e: Event) => target && e.target instanceof Node && e.target.contains(target) && hide();

    const events: [string, EventListener][] = [
      ['pointerover', over as EventListener],
      ['pointerout', out as EventListener],
      ['pointerdown', hide],
      ['focusin', focus as EventListener],
      ['focusout', hide],
      ['keydown', key as EventListener],
      ['scroll', scroll],
      ['wheel', hide],
    ];
    for (const [name, run] of events) document.addEventListener(name, run, true);
    return () => {
      clearTimeout(timer);
      for (const [name, run] of events) document.removeEventListener(name, run, true);
    };
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip?.visible) return;
    const { anchor } = tip;
    const { width, height } = el.getBoundingClientRect();
    const below = anchor.top - height - GAP < MARGIN;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, MARGIN), innerWidth - width - MARGIN);
    el.style.left = `${left}px`;
    el.style.top = `${below ? anchor.bottom + GAP : anchor.top - height - GAP}px`;
    el.classList.toggle('below', below);
  }, [tip]);

  return (
    <div ref={ref} className={`tooltip${tip?.visible ? ' show' : ''}`} aria-hidden="true">
      {tip?.text}
    </div>
  );
}

import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { STRINGS } from '../../assistant/strings';
import { frameBatch } from '../../assistant/frame';
import { PANEL_SIZE, useAssistant, type PanelSize } from '../../state/assistant';

const HANDLES = [
  { edge: 'corner', wide: true, tall: true, docked: false },
  { edge: 'left', wide: true, tall: false, docked: true },
  { edge: 'top', wide: false, tall: true, docked: false },
] as const;

const DRAGGING = 'assistant-resizing';

type Handle = (typeof HANDLES)[number];

type Drag = Handle & { x: number; y: number; base: PanelSize };

export function Resizer({ docked }: { docked: boolean }) {
  const drag = useRef<Drag | null>(null);
  const frames = useMemo(() => frameBatch<PanelSize>((size) => useAssistant.getState().setSize(size, false)), []);

  useEffect(
    () => () => {
      frames.cancel();
      document.body.classList.remove(DRAGGING);
    },
    [frames],
  );

  const sizeAt = ({ clientX, clientY }: { clientX: number; clientY: number }, d: Drag): PanelSize => ({
    width: d.wide ? d.base.width + (d.x - clientX) : d.base.width,
    height: d.tall ? d.base.height + (d.y - clientY) : d.base.height,
  });

  const down = (handle: Handle) => (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { ...handle, x: e.clientX, y: e.clientY, base: useAssistant.getState().size };
    document.body.classList.add(DRAGGING);
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) frames.push(sizeAt(e, drag.current));
  };

  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    frames.cancel();
    document.body.classList.remove(DRAGGING);
    useAssistant.getState().setSize(sizeAt(e, d));
  };

  return HANDLES.filter((h) => !docked || h.docked).map((handle) => (
    <div
      key={handle.edge}
      className={`assistant-resize ${handle.edge}`}
      onPointerDown={down(handle)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => useAssistant.getState().setSize(PANEL_SIZE)}
      data-tip={STRINGS.resize}
      aria-hidden
    />
  ));
}

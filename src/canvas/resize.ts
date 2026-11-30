import type { Pt } from './types';

export type Dir = -1 | 0 | 1;
export type Box = { x: number; y: number; w: number; h: number };

export const RESIZE_HANDLES: readonly [Dir, Dir][] = [
  [-1, -1], [0, -1], [1, -1],
  [1, 0], [1, 1], [0, 1],
  [-1, 1], [-1, 0],
];

export const resizeCursor = (sx: Dir, sy: Dir) => (!sx ? 'ns-resize' : !sy ? 'ew-resize' : sx === sy ? 'nwse-resize' : 'nesw-resize');

export const dirOf = (value: string | undefined): Dir => (value === '1' ? 1 : value === '-1' ? -1 : 0);

export function resizedBox(d: { start: Pt; sx: Dir; sy: Dir; from: Box }, p: Pt, min: { w: number; h: number }, fromCenter = false): Box {
  const { from: b, sx, sy } = d;
  const reach = fromCenter ? 2 : 1;
  const w = sx ? Math.max(min.w, b.w + reach * sx * (p.x - d.start.x)) : b.w;
  const h = sy ? Math.max(min.h, b.h + reach * sy * (p.y - d.start.y)) : b.h;
  return {
    x: fromCenter ? b.x : b.x + (sx * (w - b.w)) / 2,
    y: fromCenter ? b.y : b.y + (sy * (h - b.h)) / 2,
    w,
    h,
  };
}

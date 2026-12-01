import { describe, expect, it } from 'vitest';
import { RESIZE_HANDLES, dirOf, resizeCursor, resizedBox } from './resize';

const from = { x: 100, y: 100, w: 80, h: 40 };
const min = { w: 30, h: 20 };
const drag = (sx: -1 | 0 | 1, sy: -1 | 0 | 1) => ({ start: { x: 0, y: 0 }, sx, sy, from });

describe('resizedBox', () => {
  it('keeps the opposite side fixed, like draw.io', () => {
    const right = resizedBox(drag(1, 0), { x: 20, y: 0 }, min);
    expect(right).toEqual({ x: 110, y: 100, w: 100, h: 40 });
    expect(right.x - right.w / 2).toBe(from.x - from.w / 2);
    const top = resizedBox(drag(0, -1), { x: 0, y: -10 }, min);
    expect(top).toEqual({ x: 100, y: 95, w: 80, h: 50 });
    expect(top.y + top.h / 2).toBe(from.y + from.h / 2);
  });

  it('changes only the axis a side handle controls', () => {
    expect(resizedBox(drag(0, 1), { x: 50, y: 10 }, min)).toEqual({ x: 100, y: 105, w: 80, h: 50 });
    expect(resizedBox(drag(-1, 0), { x: -10, y: 50 }, min)).toEqual({ x: 95, y: 100, w: 90, h: 40 });
  });

  it('grows both ways from the centre when asked', () => {
    expect(resizedBox(drag(1, 1), { x: 10, y: 5 }, min, true)).toEqual({ x: 100, y: 100, w: 100, h: 50 });
  });

  it('stops at the minimum size without drifting', () => {
    const box = resizedBox(drag(-1, -1), { x: 500, y: 500 }, min);
    expect(box).toMatchObject({ w: 30, h: 20 });
    expect(box.x + box.w / 2).toBe(from.x + from.w / 2);
  });
});

describe('resize handles', () => {
  it('offers four corners and four sides', () => {
    expect(RESIZE_HANDLES).toHaveLength(8);
    expect(new Set(RESIZE_HANDLES.map(([sx, sy]) => resizeCursor(sx, sy)))).toEqual(new Set(['nwse-resize', 'nesw-resize', 'ns-resize', 'ew-resize']));
  });

  it('reads directions from data attributes', () => {
    expect([dirOf('1'), dirOf('-1'), dirOf('0'), dirOf(undefined)]).toEqual([1, -1, 0, 0]);
  });
});

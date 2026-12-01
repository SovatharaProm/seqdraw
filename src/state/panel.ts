import { create } from 'zustand';
import { requestFit } from '../lib/fit';
import { readBool, readNumber, readString, writeBool, writeString } from '../lib/storage';
import { useStore } from './store';

export const CODE_SIZE = 13;
export const CODE_SIZE_RANGE = [9, 24] as const;
const SPLIT_RANGE = [15, 80] as const;
const CODE_MIN_PX = 260;
const CANVAS_MIN_PX = 320;
const AUTO_WIDTH = { minPx: 280, vw: 14, basePx: 120, maxPx: 560 };

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n));

export type BarPosition = 'top' | 'bottom';

export function codeWidth(split: number | null): string {
  if (split === null) {
    const { minPx, vw, basePx, maxPx } = AUTO_WIDTH;
    return `clamp(${minPx}px, ${vw}vw + ${basePx}px, ${maxPx}px)`;
  }
  return `clamp(${CODE_MIN_PX}px, ${split}%, calc(100% - ${CANVAS_MIN_PX}px))`;
}

interface PanelState {
  open: boolean;
  size: number;
  split: number | null;
  setOpen(open: boolean): void;
  setSize(size: number): void;
  setSplit(split: number | null, persist?: boolean): void;
  fitText: boolean;
  setFitText(on: boolean): void;
  zoomBar: BarPosition;
  setZoomBar(pos: BarPosition): void;
}

export const usePanel = create<PanelState>((set) => ({
  open: readBool('codeOpen', true),
  size: clamp(Math.round(readNumber('codeSize', CODE_SIZE)), CODE_SIZE_RANGE),
  split: readNumber('codeWidth', 0) ? clamp(readNumber('codeWidth', 0), SPLIT_RANGE) : null,
  zoomBar: readString('zoomBar') === 'bottom' ? 'bottom' : 'top',
  fitText: readBool('fitText', false),
  setFitText(fitText) {
    set({ fitText });
    writeBool('fitText', fitText);
  },
  setZoomBar(zoomBar) {
    set({ zoomBar });
    writeString('zoomBar', zoomBar);
  },
  setOpen(open) {
    if (!open) useStore.getState().flush();
    set({ open });
    writeBool('codeOpen', open);
    requestAnimationFrame(requestFit);
  },
  setSize(size) {
    size = clamp(Math.round(size), CODE_SIZE_RANGE);
    set({ size });
    writeString('codeSize', String(size));
  },
  setSplit(split, persist = true) {
    split = split === null ? null : clamp(split, SPLIT_RANGE);
    set({ split });
    if (persist) writeString('codeWidth', split === null ? '' : String(split));
  },
}));

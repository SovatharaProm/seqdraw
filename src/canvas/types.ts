import type { FlowDrag } from './FlowOverlay';
import type { Box, Dir } from './resize';

export type View = { x: number; y: number; k: number };
export type Pt = { x: number; y: number };

export type SequenceDrag =
  | { type: 'pan'; start: Pt; view: View; moved: boolean; clear: boolean }
  | { type: 'participant'; id: string; ids: string[]; start: Pt; dx: number; dy: number; moved: boolean; guideX?: number; guideY?: number }
  | { type: 'statement'; line: number; start: Pt; x: number; y: number; moved: boolean }
  | { type: 'stretch'; id: string; start: Pt; dy: number; moved: boolean }
  | { type: 'diagram'; start: Pt; dx: number; dy: number; moved: boolean }
  | { type: 'resize'; id: string; start: Pt; sx: Dir; sy: Dir; from: Box; box: Box }
  | { type: 'connect'; from: string; start: Pt; to: Pt }
  | { type: 'reconnect'; line: number; end: 'from' | 'to'; start: Pt; to: Pt }
  | { type: 'marquee'; start: Pt; to: Pt; add: boolean };

export type Drag = SequenceDrag | FlowDrag;

export const SELF_W = 40;

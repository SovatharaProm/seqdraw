import { create } from 'zustand';
import { readBool, writeBool } from '../lib/storage';
import { detectKind, type DiagramKind } from '../core/diagram';
import { layoutDiagram, type Layout } from '../core/layout';
import { emptyOverrides, type Doc, type LayoutOverrides, type Line } from '../core/model';
import { measureFor, type Measure } from '../core/measure';
import { parse } from '../core/parser';
import { serialize } from '../core/serializer';
import { THEMES } from '../core/themes';
import { elkLayout, engineOf, layoutSignature, type AutoLayout } from '../flow/elk';
import { requestFit } from '../lib/fit';
import { layoutFlow, type FlowLayout } from '../flow/layout';
import type { FlowDoc, FlowLine } from '../flow/model';
import { parseFlow } from '../flow/parser';
import { serializeFlow } from '../flow/serializer';

export type FlowSelection = { kind: 'node'; id: string } | { kind: 'subgraph'; id: string } | { kind: 'edge'; index: number; line: number };

export type Selection =
  | { kind: 'participant'; id: string }
  | { kind: 'message' | 'note' | 'frame'; line: number }
  | FlowSelection;

export type EditTarget = { kind: 'participant'; id: string } | { kind: 'message' | 'note' | 'frame' | 'branch'; line: number } | FlowSelection;


export interface Snapshot {
  code: string;
  overrides: LayoutOverrides;
}

export interface History {
  past: Snapshot[];
  future: Snapshot[];
}

interface State {
  code: string;
  overrides: LayoutOverrides;
  kind: DiagramKind;
  doc: Doc;
  layout: Layout;
  flow: FlowDoc | null;
  flowLayout: FlowLayout | null;
  selection: Selection | null;
  multi: Selection[];
  selectionSource: 'canvas' | 'editor';
  editing: EditTarget | null;
  fileName: string;
  dirty: boolean;
  past: Snapshot[];
  future: Snapshot[];
  autoUpdate: boolean;
  pending: string | null;

  setCode(code: string): void;
  typeCode(code: string): void;
  flush(): void;
  setAutoUpdate(on: boolean): void;
  commit(lines: Line[] | FlowLine[], opts?: { select?: Selection | null; multi?: Selection[]; overrides?: LayoutOverrides; edit?: EditTarget }): void;
  setOverrides(overrides: LayoutOverrides): void;
  select(sel: Selection | null, source?: 'canvas' | 'editor'): void;
  selectMany(items: Selection[]): void;
  setEditing(target: EditTarget | null): void;
  undo(): void;
  redo(): void;
  load(data: Snapshot, fileName: string): void;
  showPage(page: Snapshot & History): void;
  setFileName(name: string): void;
  markSaved(): void;
}

function flowSelectionForLine(flow: FlowDoc, line: number): Selection | null {
  const edge = flow.edges.find((e) => e.line === line);
  if (edge) return { kind: 'edge', index: edge.index, line };
  const node = flow.nodes.find((n) => n.declLine === line) ?? flow.nodes.find((n) => n.firstLine === line);
  if (node) return { kind: 'node', id: node.id };
  const sg = flow.subgraphs.find((s) => s.line === line || s.endLine === line);
  return sg ? { kind: 'subgraph', id: sg.id } : null;
}

export function selectionRange(s: { doc: Doc; flow: FlowDoc | null }, sel: Selection): [number, number] {
  if (s.flow) {
    const f = s.flow;
    if (sel.kind === 'edge') return [sel.line, sel.line];
    if (sel.kind === 'subgraph') {
      const sg = f.subgraphs.find((x) => x.id === sel.id);
      return sg ? [sg.line, Math.max(sg.line, sg.endLine)] : [-1, -1];
    }
    if (sel.kind === 'node') {
      const n = f.nodes.find((x) => x.id === sel.id);
      const l = n ? (n.declLine ?? n.firstLine) : -1;
      return [l, l];
    }
    return [-1, -1];
  }
  const line = selectionLine(s.doc, sel);
  if (sel.kind === 'frame' && line >= 0) {
    let depth = 0;
    for (let i = line; i < s.doc.lines.length; i++) {
      const t = s.doc.lines[i].stmt.type;
      if (t === 'block') depth++;
      else if (t === 'end' && --depth === 0) return [line, i];
    }
  }
  return [line, line];
}

export function lineSelection(s: { doc: Doc; flow: FlowDoc | null }, line: number): Selection | null {
  return s.flow ? flowSelectionForLine(s.flow, line) : selectionForLine(s.doc, line);
}

function selectionForLine(doc: Doc, line: number): Selection | null {
  const s = doc.lines[line]?.stmt;
  if (!s) return null;
  if (s.type === 'message' || s.type === 'note') return { kind: s.type, line };
  if (s.type === 'participant') return { kind: 'participant', id: s.id };
  if (s.type === 'block') return { kind: 'frame', line };
  if (s.type === 'branch' || s.type === 'end') {
    let depth = 0;
    for (let i = line - 1; i >= 0; i--) {
      const t = doc.lines[i].stmt.type;
      if (t === 'end') depth++;
      else if (t === 'block' && depth-- === 0) return { kind: 'frame', line: i };
    }
  }
  return null;
}

function selectionLine(doc: Doc, sel: Selection): number {
  if (sel.kind === 'node' || sel.kind === 'subgraph') return -1;
  if (sel.kind !== 'participant') return sel.line;
  const p = doc.participants.find((x) => x.id === sel.id);
  if (!p) return -1;
  if (p.declLine !== undefined) return p.declLine;
  return doc.lines.findIndex(({ stmt: s }) => (s.type === 'message' && (s.from === p.id || s.to === p.id)) || (s.type === 'note' && s.actors.includes(p.id)));
}

const HISTORY_LIMIT = 200;
const COALESCE_MS = 800;
let lastTyping = 0;

const measureText = () => measureFor(THEMES['redux-color'].fontFamily, THEMES['redux-color'].labelWeight);

const elkCache = new Map<string, AutoLayout>();
const ELK_CACHE_MAX = 8;
const elkRunning = new Set<string>();
let fitOnElk = false;
export const fitAfterLayout = () => (fitOnElk = true);

function flowLayoutOf(flow: FlowDoc, overrides: LayoutOverrides, measure: Measure) {
  const base = layoutFlow(flow, overrides.nodes ?? {}, measure, overrides.ports ?? {}, undefined, overrides.sizes);
  if (engineOf(flow) !== 'elk') return base;
  const sig = layoutSignature(flow, base);
  const auto = elkCache.get(sig);
  if (auto) return layoutFlow(flow, overrides.nodes ?? {}, measure, overrides.ports ?? {}, auto, overrides.sizes);
  if (elkRunning.has(sig)) return base;
  elkRunning.add(sig);
  elkLayout(flow, base).finally(() => elkRunning.delete(sig)).then((result) => {
    elkCache.set(sig, result);
    if (elkCache.size > ELK_CACHE_MAX) elkCache.delete(elkCache.keys().next().value!);
    const s = useStore.getState();
    if (!s.flow || s.flowLayout !== base) return;
    useStore.setState({ flowLayout: layoutFlow(s.flow, s.overrides.nodes ?? {}, measure, s.overrides.ports ?? {}, result, s.overrides.sizes) });
    if (fitOnElk) (fitOnElk = false), requestAnimationFrame(requestFit);
  });
  return base;
}

function derive(code: string, overrides: LayoutOverrides) {
  const kind = detectKind(code);
  const measure = measureText();
  if (kind === 'flowchart') {
    const flow = parseFlow(code);
    const doc: Doc = { lines: [], participants: [], boxes: [], config: flow.config, errors: flow.errors, title: flow.title };
    return { kind, doc, flow, layout: layoutDiagram(doc, overrides, measure), flowLayout: flowLayoutOf(flow, overrides, measure) };
  }
  const doc = parse(code);
  return { kind, doc, flow: null, flowLayout: null, layout: layoutDiagram(doc, overrides, measure) };
}

export function previewFlowMove(ids: string[], dx: number, dy: number): FlowLayout | null {
  const { flow, flowLayout, overrides } = useStore.getState();
  if (!flow || !flowLayout) return null;
  const moving = new Set(ids);
  const positions = Object.fromEntries(flowLayout.nodes.map((n) => [n.id, moving.has(n.id) ? { x: n.x + dx, y: n.y + dy } : { x: n.x, y: n.y }]));
  return layoutFlow(flow, positions, measureText(), overrides.ports ?? {}, undefined, overrides.sizes);
}

export async function settledLayout({ code, overrides }: Snapshot): Promise<Layout | FlowLayout> {
  const measure = measureText();
  if (detectKind(code) !== 'flowchart') return layoutDiagram(parse(code), overrides, measure);
  const flow = parseFlow(code);
  const base = layoutFlow(flow, overrides.nodes ?? {}, measure, overrides.ports ?? {}, undefined, overrides.sizes);
  if (engineOf(flow) !== 'elk') return base;
  const auto = elkCache.get(layoutSignature(flow, base)) ?? (await elkLayout(flow, base));
  return layoutFlow(flow, overrides.nodes ?? {}, measure, overrides.ports ?? {}, auto, overrides.sizes);
}

const initial = '';

export const useStore = create<State>((set, get) => {
  const pushHistory = (coalesce = false) => {
    const { code, overrides, past } = get();
    const now = Date.now();
    if (coalesce && now - lastTyping < COALESCE_MS && past.length) {
      lastTyping = now;
      return;
    }
    lastTyping = coalesce ? now : 0;
    set({ past: [...past, { code, overrides }].slice(-HISTORY_LIMIT), future: [] });
  };

  const pick = (select: Selection | null, multi: Selection[]) =>
    multi.length === 1 ? { selection: multi[0], multi: [], selectionSource: 'canvas' as const } : { selection: multi.length ? null : select, multi, selectionSource: 'canvas' as const };

  const apply = (code: string, overrides: LayoutOverrides, extra: Partial<State> = {}) =>
    set({ code, overrides, ...derive(code, overrides), dirty: true, ...extra });

  return {
    code: initial,
    overrides: emptyOverrides(),
    ...derive(initial, emptyOverrides()),
    selection: null,
    multi: [],
    selectionSource: 'canvas',
    editing: null,
    fileName: 'untitled',
    dirty: false,
    past: [],
    future: [],
    autoUpdate: readBool('autoUpdate', true),
    pending: null,

    typeCode(code) {
      if (get().autoUpdate) get().setCode(code);
      else set({ pending: code === get().code ? null : code, dirty: true });
    },

    flush() {
      const { pending } = get();
      if (pending === null) return;
      set({ pending: null });
      get().setCode(pending);
    },

    setAutoUpdate(autoUpdate) {
      set({ autoUpdate });
      writeBool('autoUpdate', autoUpdate);
      if (autoUpdate) get().flush();
    },

    setCode(code) {
      if (code === get().code) return;
      pushHistory(true);
      apply(code, get().overrides);
    },

    commit(lines, opts = {}) {
      pushHistory();
      const code = get().flow ? serializeFlow(lines as FlowLine[]) : serialize(lines as Line[]);
      const overrides = opts.overrides ?? get().overrides;
      apply(code, overrides, {
        ...(opts.select !== undefined || opts.multi ? pick(opts.select ?? null, opts.multi ?? []) : {}),
        ...(opts.edit ? { editing: opts.edit } : {}),
      });
    },

    setOverrides(overrides) {
      pushHistory();
      apply(get().code, overrides);
    },

    select(selection, source = 'canvas') {
      set({ selection, multi: [], selectionSource: source });
    },

    selectMany(items) {
      if (items.length < 2) return get().select(items[0] ?? null);
      set({ selection: null, multi: items, selectionSource: 'canvas' });
    },

    setEditing(editing) {
      set({ editing });
    },

    undo() {
      get().flush();
      const { past, future, code, overrides } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      lastTyping = 0;
      set({ past: past.slice(0, -1), future: [{ code, overrides }, ...future], selection: null, multi: [], editing: null });
      apply(prev.code, prev.overrides);
    },

    redo() {
      get().flush();
      const { past, future, code, overrides } = get();
      const next = future[0];
      if (!next) return;
      lastTyping = 0;
      set({ past: [...past, { code, overrides }], future: future.slice(1), selection: null, multi: [], editing: null });
      apply(next.code, next.overrides);
    },

    load(data, fileName) {
      fitOnElk = true;
      lastTyping = 0;
      const { code } = data;
      set({
        code,
        overrides: data.overrides,
        ...derive(code, data.overrides),
        fileName,
        dirty: false,
        pending: null,
        past: [],
        future: [],
        selection: null,
        multi: [],
        editing: null,
      });
    },

    showPage({ code, overrides, past, future }) {
      lastTyping = 0;
      set({ code, overrides, ...derive(code, overrides), past, future, pending: null, selection: null, multi: [], editing: null });
    },

    setFileName(fileName) {
      set({ fileName });
    },

    markSaved() {
      set({ dirty: false });
    },
  };
});

export function current(): State {
  useStore.getState().flush();
  return useStore.getState();
}

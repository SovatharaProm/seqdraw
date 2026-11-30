import { create } from 'zustand';
import { assistantTurn, changeOf, userTurn, withChange, withText, withoutBlank, type Change, type ChatMessage, type Picture } from '../assistant/chat';
import { detectModel, streamReply, type Reply, type Request } from '../assistant/client';
import { MAX_PICTURES } from '../assistant/config';
import { STRINGS, ERRORS } from '../assistant/strings';
import { diagramErrors, extractValidDiagram } from '../assistant/extract';
import { frameBatch } from '../assistant/frame';
import { readPicture } from '../assistant/picture';
import { buildMessages } from '../assistant/prompt';
import { toast } from './toast';
import { isBlankDiagram } from '../core/diagram';
import { requestFit } from '../lib/fit';
import { usePages } from './pages';
import { readBool, readJson, readString, writeBool, writeJson, writeString } from '../lib/storage';
import { current, fitAfterLayout } from './store';

export type AssistantStatus =
  | { kind: 'idle' }
  | { kind: 'streaming'; id: string; abort: AbortController }
  | { kind: 'error'; message: string };

export interface PanelSize {
  width: number;
  height: number;
}

export type PanelLayout = 'float' | 'dock';

export const PANEL_SIZE: PanelSize = { width: 380, height: 520 };
const WIDTH_RANGE = [280, 820] as const;
const HEIGHT_RANGE = [220, 1400] as const;

interface AssistantState {
  open: boolean;
  size: PanelSize;
  layout: PanelLayout;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  pictures: Picture[];
  status: AssistantStatus;
  attach(files: Iterable<File>): Promise<void>;
  detach(index: number): void;
  setOpen(open: boolean): void;
  setSize(size: PanelSize, persist?: boolean): void;
  setLayout(layout: PanelLayout): void;
  setApiKey(apiKey: string): void;
  send(prompt: string, pictures?: Picture[]): Promise<void>;
  fix(): void;
  apply(id: string): void;
  discard(id: string): void;
  stop(): void;
  clear(): void;
}

const IDLE: AssistantStatus = { kind: 'idle' };

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)));

const clampSize = ({ width, height }: PanelSize): PanelSize => ({ width: clamp(width, WIDTH_RANGE), height: clamp(height, HEIGHT_RANGE) });

const storedSize = (): PanelSize => {
  const saved = readJson<Partial<PanelSize>>('aiSize');
  return clampSize({
    width: typeof saved?.width === 'number' ? saved.width : PANEL_SIZE.width,
    height: typeof saved?.height === 'number' ? saved.height : PANEL_SIZE.height,
  });
};

function applyCode(code: string) {
  fitAfterLayout();
  current().setCode(code);
  requestAnimationFrame(requestFit);
}

// The model is never shown or chosen: it is detected from the key's provider on the
// first message, cached, and detected again when the provider stops serving it.
async function replyWithModel(get: () => AssistantState, set: (p: Partial<AssistantState>) => void, request: Omit<Request, 'model'>): Promise<Exclude<Reply, { kind: 'gone' }>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let model = get().model;
    if (!model) {
      const found = await detectModel(request.apiKey, request.signal);
      if (typeof found !== 'string') return found.kind === 'gone' ? { kind: 'failed', message: ERRORS.noModel } : found;
      model = found;
      if (get().apiKey !== request.apiKey) return { kind: 'aborted' };
      set({ model });
      writeString('aiModel', model);
    }
    const reply = await streamReply({ ...request, model });
    if (reply.kind !== 'gone') return reply;
    set({ model: '' });
    writeString('aiModel', '');
  }
  return { kind: 'failed', message: ERRORS.noModel };
}

export const useAssistant = create<AssistantState>((set, get) => ({
  open: readBool('aiOpen', false),
  size: storedSize(),
  layout: readString('aiLayout') === 'dock' ? 'dock' : 'float',
  apiKey: readString('aiKey') ?? '',
  model: readString('aiModel') ?? '',
  messages: [],
  pictures: [],
  status: IDLE,

  async attach(files) {
    const list = [...files];
    const room = MAX_PICTURES - get().pictures.length;
    if (list.length > room) toast(ERRORS.pictureCount(MAX_PICTURES), 'error');
    const read = await Promise.allSettled(list.slice(0, Math.max(0, room)).map(readPicture));
    for (const r of read) if (r.status === 'rejected') toast((r.reason as Error).message, 'error');
    const added = read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    if (added.length) set((s) => ({ pictures: [...s.pictures, ...added].slice(0, MAX_PICTURES), open: true }));
  },

  detach(index) {
    set((s) => ({ pictures: s.pictures.filter((_, i) => i !== index) }));
  },

  setOpen(open) {
    set({ open });
    writeBool('aiOpen', open);
  },

  setLayout(layout) {
    set({ layout });
    writeString('aiLayout', layout);
  },

  setSize(size, persist = true) {
    const next = clampSize(size);
    set({ size: next });
    if (persist) writeJson('aiSize', next);
  },

  setApiKey(key) {
    const apiKey = key.trim();
    if (apiKey === get().apiKey) return;
    writeString('aiKey', apiKey);
    writeString('aiModel', '');
    set((s) => ({ apiKey, model: '', status: s.status.kind === 'error' ? IDLE : s.status }));
  },

  async send(prompt, pictures = []) {
    const text = prompt.trim() || (pictures.length ? STRINGS.pictureOnly : '');
    const { apiKey, messages, status } = get();
    if (!text || !apiKey || status.kind === 'streaming') return;
    const abort = new AbortController();
    const before = current().code;
    const page = usePages.getState().active;
    const request = buildMessages(messages, before, text, pictures);
    const turn = assistantTurn();
    set({ messages: [...messages, userTurn(prompt.trim(), pictures), turn], pictures: [], status: { kind: 'streaming', id: turn.id, abort } });

    const frames = frameBatch<string>((snapshot) => set((s) => ({ messages: withText(s.messages, turn.id, snapshot) })));
    const reply = await replyWithModel(get, set, { apiKey, messages: request, signal: abort.signal, onText: (snapshot) => frames.push(snapshot) });
    frames.cancel();

    const live = get().status;
    if (live.kind !== 'streaming' || live.id !== turn.id) return;

    const fail = (message: string) => set((s) => ({ messages: withoutBlank(s.messages, turn.id), status: { kind: 'error', message } }));
    if (reply.kind === 'aborted') return set((s) => ({ messages: withoutBlank(s.messages, turn.id), status: IDLE }));
    if (reply.kind === 'failed') return fail(reply.message);

    const diagram = extractValidDiagram(reply.text);
    set((s) => ({ messages: withText(s.messages, turn.id, reply.text) }));
    if (!diagram.ok) return fail(diagram.reason);
    const change: Change = { page, before, after: diagram.code, state: 'pending' };
    set((s) => ({ messages: withChange(s.messages, turn.id, change), status: IDLE }));
    if (isBlankDiagram(before) && usePages.getState().active === page) get().apply(turn.id);
  },

  apply(id) {
    const change = changeOf(get().messages, id);
    if (!change || change.state !== 'pending') return;
    const pages = usePages.getState();
    if (!pages.pages.some((p) => p.id === change.page)) return set({ status: { kind: 'error', message: ERRORS.pageGone } });
    pages.show(change.page);
    const now = current().code;
    if (now !== change.before && now !== change.after && !window.confirm(STRINGS.overwrite)) return;
    applyCode(change.after);
    set((s) => ({ messages: withChange(s.messages, id, { ...change, state: 'applied' }) }));
  },

  discard(id) {
    const change = changeOf(get().messages, id);
    if (change?.state === 'pending') set((s) => ({ messages: withChange(s.messages, id, { ...change, state: 'discarded' }) }));
  },

  fix() {
    const errors = diagramErrors(current().code);
    get().setOpen(true);
    if (errors.length) void get().send(STRINGS.fixPrompt(errors.join('\n')));
  },

  stop() {
    const { status } = get();
    if (status.kind === 'streaming') status.abort.abort();
  },

  clear() {
    get().stop();
    set({ messages: [], status: IDLE });
  },
}));

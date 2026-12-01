import { emptyOverrides, type LayoutOverrides } from '../core/model';
import { readJson, writeJson } from '../lib/storage';
import { activeIndex, blankPage, loadProject, pagesData, usePages, type PageData } from './pages';
import { useStore } from './store';

const DEBOUNCE_MS = 300;

interface Draft {
  pages: PageData[];
  active: number;
  fileName: string;
  dirty: boolean;
}

type LegacyDraft = Omit<Draft, 'pages' | 'active'> & { code: string; overrides: LayoutOverrides };

function write() {
  const { code, pending, fileName, dirty } = useStore.getState();
  const draft: Draft = { pages: pagesData(pending ?? code), active: activeIndex(), fileName, dirty };
  writeJson('draft', draft);
}

const pagesOf = (draft: Partial<Draft & LegacyDraft>): PageData[] | null => {
  if (Array.isArray(draft.pages)) {
    const pages = draft.pages.filter((p) => typeof p?.code === 'string' && typeof p.name === 'string');
    return pages.map((p) => ({ ...p, overrides: { ...emptyOverrides(), ...(p.overrides ?? {}) } }));
  }
  if (typeof draft.code !== 'string') return null;
  return [{ ...blankPage(draft.code), overrides: { ...emptyOverrides(), ...(draft.overrides ?? {}) } }];
};

export function restoreDraft() {
  const draft = readJson<Partial<Draft & LegacyDraft>>('draft');
  const pages = draft && pagesOf(draft);
  if (!draft || !pages) return;
  loadProject({ pages, active: draft.active }, draft.fileName || 'untitled');
  useStore.setState({ dirty: !!draft.dirty });
}

export function startDraftAutosave() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(write, DEBOUNCE_MS);
  };
  useStore.subscribe((s, prev) => {
    if (s.code === prev.code && s.pending === prev.pending && s.overrides === prev.overrides && s.fileName === prev.fileName && s.dirty === prev.dirty) return;
    schedule();
  });
  usePages.subscribe(schedule);
  window.addEventListener('pagehide', () => {
    clearTimeout(timer);
    write();
  });
}

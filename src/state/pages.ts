import { create } from 'zustand';
import { isBlankDiagram } from '../core/diagram';
import { emptyOverrides, type LayoutOverrides } from '../core/model';
import { requestFit } from '../lib/fit';
import { current, fitAfterLayout, useStore, type Snapshot } from './store';

export interface PageData {
  name: string;
  code: string;
  overrides: LayoutOverrides;
}

export interface Project {
  theme: string;
  pages: PageData[];
  active?: number;
}

interface Page extends PageData {
  id: string;
  past: Snapshot[];
  future: Snapshot[];
}

interface PagesState {
  pages: Page[];
  active: string;
  show(id: string): void;
  add(): void;
  place(content: { name?: string; code: string }): void;
  duplicate(id: string): void;
  rename(id: string, name: string): void;
  remove(id: string): void;
  move(id: string, to: number): void;
  append(pages: PageData[]): void;
  step(by: number): void;
}

let seq = 0;
const toPage = (data: PageData): Page => ({ ...data, id: `page${++seq}`, past: [], future: [] });

export const pageName = (n: number) => `Page ${n}`;
export const blankPage = (code = ''): PageData => ({ name: pageName(1), code, overrides: emptyOverrides() });

const DEFAULT_NAME = /^Page \d+$/;

const freeName = (pages: Page[], base?: string) => {
  const taken = (name: string) => pages.some((p) => p.name === name);
  if (!base) {
    let n = pages.length + 1;
    while (taken(pageName(n))) n++;
    return pageName(n);
  }
  let n = 2;
  let name = base;
  while (taken(name)) name = `${base} ${n++}`;
  return name;
};

function synced(code = useStore.getState().code): Page[] {
  const { pages, active } = usePages.getState();
  const { overrides, past, future } = useStore.getState();
  return pages.map((p) => (p.id === active ? { ...p, code, overrides, past, future } : p));
}

function open(page: Page) {
  fitAfterLayout();
  useStore.getState().showPage(page);
  requestAnimationFrame(requestFit);
}

const touch = () => useStore.setState({ dirty: true });

const first = toPage(blankPage());

export const usePages = create<PagesState>((set, get) => {
  const insert = (page: Page, after: number) => {
    current();
    const pages = synced();
    pages.splice(after + 1, 0, page);
    set({ pages, active: page.id });
    open(page);
    touch();
  };

  return {
    pages: [first],
    active: first.id,

    show(id) {
      if (id === get().active) return;
      current();
      const pages = synced();
      const next = pages.find((p) => p.id === id);
      if (!next) return;
      set({ pages, active: id });
      open(next);
    },

    add() {
      const { pages } = get();
      insert(toPage({ ...blankPage(), name: freeName(pages) }), pages.length - 1);
    },

    place({ name, code }) {
      current();
      const { pages, active } = get();
      const here = pages.find((p) => p.id === active);
      if (!here || !isBlankDiagram(useStore.getState().code)) {
        return insert(toPage({ ...blankPage(code), name: freeName(pages, name) }), pages.length - 1);
      }
      if (name && DEFAULT_NAME.test(here.name)) get().rename(active, freeName(pages.filter((p) => p.id !== active), name));
      if (!code) return;
      fitAfterLayout();
      useStore.getState().setCode(code);
      requestAnimationFrame(requestFit);
    },

    duplicate(id) {
      current();
      const pages = synced();
      const at = pages.findIndex((p) => p.id === id);
      if (at < 0) return;
      const { name, code, overrides } = pages[at];
      insert(toPage({ name: `${name} copy`, code, overrides }), at);
    },

    rename(id, name) {
      const trimmed = name.trim();
      if (!trimmed) return;
      set((s) => ({ pages: s.pages.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) }));
      touch();
    },

    move(id, to) {
      const pages = [...get().pages];
      const from = pages.findIndex((p) => p.id === id);
      const at = Math.min(Math.max(0, to), pages.length - 1);
      if (from < 0 || from === at) return;
      pages.splice(at, 0, ...pages.splice(from, 1));
      set({ pages });
      touch();
    },

    append(data) {
      if (!data.length) return;
      current();
      const pages = synced();
      const added = data.map((d) => {
        const page = toPage({ ...d, name: freeName(pages, d.name) });
        pages.push(page);
        return page;
      });
      set({ pages, active: added[0].id });
      open(added[0]);
      touch();
    },

    step(by) {
      const { pages } = get();
      if (pages.length < 2) return;
      get().show(pages[(activeIndex() + by + pages.length) % pages.length].id);
    },

    remove(id) {
      current();
      const pages = synced();
      if (pages.length < 2) return;
      const at = pages.findIndex((p) => p.id === id);
      if (at < 0) return;
      const rest = pages.filter((p) => p.id !== id);
      if (id !== get().active) return (set({ pages: rest }), touch());
      const next = rest[Math.max(0, at - 1)];
      set({ pages: rest, active: next.id });
      open(next);
      touch();
    },
  };
});

export function pagesData(code?: string): PageData[] {
  return synced(code).map(({ name, code, overrides }) => ({ name, code, overrides }));
}

export function activeIndex(): number {
  const { pages, active } = usePages.getState();
  return Math.max(0, pages.findIndex((p) => p.id === active));
}

export const activePageName = () => usePages.getState().pages[activeIndex()].name;

export const isBlankProject = () => pagesData().every((p) => isBlankDiagram(p.code));

export function loadProject(project: Pick<Project, 'pages' | 'active'>, fileName: string) {
  const pages = (project.pages.length ? project.pages : [blankPage()]).map(toPage);
  const page = pages[Math.min(Math.max(0, project.active ?? 0), pages.length - 1)];
  usePages.setState({ pages, active: page.id });
  useStore.getState().load(page, fileName);
}

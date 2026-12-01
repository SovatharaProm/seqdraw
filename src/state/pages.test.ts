import { beforeEach, describe, expect, it } from 'vitest';
import { emptyOverrides } from '../core/model';
import { activeIndex, loadProject, pagesData, usePages } from './pages';
import { useStore } from './store';

globalThis.requestAnimationFrame ??= () => 0;

const SEQUENCE = 'sequenceDiagram\n    A->>B: hi';
const FLOW = 'flowchart TD\n    A --> B';
const page = (name: string, code: string) => ({ name, code, overrides: emptyOverrides() });
const ids = () => usePages.getState().pages.map((p) => p.id);

describe('pages', () => {
  beforeEach(() => loadProject({ pages: [page('One', SEQUENCE), page('Two', FLOW)] }, 'demo'));

  it('shows the code of the page you switch to and keeps the one you left', () => {
    useStore.getState().setCode(`${SEQUENCE}\n    B->>A: bye`);
    usePages.getState().show(ids()[1]);
    expect(useStore.getState().code).toBe(FLOW);
    expect(useStore.getState().flow).not.toBeNull();
    expect(pagesData()[0].code).toBe(`${SEQUENCE}\n    B->>A: bye`);
  });

  it('keeps undo history per page', () => {
    useStore.getState().setCode(`${SEQUENCE}\n    B->>A: bye`);
    usePages.getState().show(ids()[1]);
    expect(useStore.getState().past).toHaveLength(0);
    usePages.getState().show(ids()[0]);
    useStore.getState().undo();
    expect(useStore.getState().code).toBe(SEQUENCE);
  });

  it('adds a blank page with a free name and opens it', () => {
    usePages.getState().add();
    expect(pagesData().map((p) => p.name)).toEqual(['One', 'Two', 'Page 3']);
    expect(activeIndex()).toBe(2);
    expect(useStore.getState().code).toBe('');
  });

  it('adds a named page from the New menu without touching the others', () => {
    usePages.getState().place({ name: 'Login flow', code: FLOW });
    expect(pagesData().map((p) => [p.name, p.code])).toEqual([['One', SEQUENCE], ['Two', FLOW], ['Login flow', FLOW]]);
    usePages.getState().place({ name: 'Login flow', code: SEQUENCE });
    expect(pagesData().at(-1)?.name).toBe('Login flow 2');
  });

  it('fills the open page instead when it is blank, and names it', () => {
    loadProject({ pages: [page('Page 1', '')] }, 'demo');
    usePages.getState().place({ name: 'Login flow', code: SEQUENCE });
    expect(pagesData().map((p) => [p.name, p.code])).toEqual([['Login flow', SEQUENCE]]);
    useStore.getState().undo();
    expect(useStore.getState().code).toBe('');
  });

  it('duplicates a page right after it', () => {
    usePages.getState().duplicate(ids()[0]);
    expect(pagesData().map((p) => [p.name, p.code])).toEqual([['One', SEQUENCE], ['One copy', SEQUENCE], ['Two', FLOW]]);
    expect(activeIndex()).toBe(1);
  });

  it('opens the neighbour when the active page is deleted, and never deletes the last page', () => {
    usePages.getState().show(ids()[1]);
    usePages.getState().remove(ids()[1]);
    expect(pagesData().map((p) => p.name)).toEqual(['One']);
    expect(useStore.getState().code).toBe(SEQUENCE);
    usePages.getState().remove(ids()[0]);
    expect(pagesData()).toHaveLength(1);
  });

  it('ignores a blank rename', () => {
    usePages.getState().rename(ids()[0], '   ');
    usePages.getState().rename(ids()[1], ' Billing ');
    expect(pagesData().map((p) => p.name)).toEqual(['One', 'Billing']);
  });
});

describe('page order and shared pages', () => {
  beforeEach(() => loadProject({ pages: [page('One', SEQUENCE), page('Two', FLOW), page('Three', '')] }, 'demo'));

  it('moves a page to a new position without changing the open one', () => {
    usePages.getState().move(ids()[2], 0);
    expect(pagesData().map((p) => p.name)).toEqual(['Three', 'One', 'Two']);
    expect(useStore.getState().code).toBe(SEQUENCE);
  });

  it('steps to the next and previous page, wrapping around', () => {
    usePages.getState().step(-1);
    expect(activeIndex()).toBe(2);
    usePages.getState().step(1);
    expect(activeIndex()).toBe(0);
  });

  it('appends shared pages with free names and opens the first', () => {
    usePages.getState().append([page('One', FLOW), page('New', SEQUENCE)]);
    expect(pagesData().map((p) => p.name)).toEqual(['One', 'Two', 'Three', 'One 2', 'New']);
    expect(activeIndex()).toBe(3);
    expect(useStore.getState().code).toBe(FLOW);
  });
});

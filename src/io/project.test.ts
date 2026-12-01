import { describe, expect, it } from 'vitest';
import { emptyOverrides } from '../core/model';
import { openFile, toProjectJson } from './project';

const SEQUENCE = 'sequenceDiagram\n    A->>B: hi';
const FLOW = 'flowchart TD\n    A --> B';
const file = (text: string, name = 'demo.seqd') => new File([text], name);

describe('project files', () => {
  it('round-trips every page and the active one', async () => {
    const pages = [
      { name: 'Login', code: SEQUENCE, overrides: emptyOverrides() },
      { name: 'Checkout', code: FLOW, overrides: { ...emptyOverrides(), participants: { B: { width: 160 } } } },
    ];
    const project = await openFile(file(toProjectJson({ theme: 'default', pages, active: 1 })));
    expect(project.pages.map((p) => [p.name, p.code])).toEqual([['Login', SEQUENCE], ['Checkout', FLOW]]);
    expect(project.pages[1].overrides.participants).toEqual({ B: { width: 160 } });
    expect(project.active).toBe(1);
  });

  it('opens a version 1 file as a single page', async () => {
    const legacy = { app: 'seqdraw', version: 1, savedAt: '', theme: '', code: SEQUENCE, layout: { participants: { A: { gap: 200 } } } };
    const project = await openFile(file(JSON.stringify(legacy)));
    expect(project.pages).toHaveLength(1);
    expect(project.pages[0]).toMatchObject({ name: 'Page 1', code: SEQUENCE });
    expect(project.pages[0].overrides.participants).toEqual({ A: { gap: 200 } });
  });

  it('opens plain Mermaid text as one page', async () => {
    const project = await openFile(file(`${SEQUENCE}\n`, 'demo.mmd'));
    expect(project.pages.map((p) => p.code)).toEqual([SEQUENCE]);
  });

  it('rejects a file from a newer version', async () => {
    await expect(openFile(file(JSON.stringify({ app: 'seqdraw', version: 99, pages: [] })))).rejects.toThrow('newer version');
  });
});

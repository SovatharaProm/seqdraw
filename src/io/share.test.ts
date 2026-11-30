import { describe, expect, it } from 'vitest';
import { emptyOverrides } from '../core/model';
import { isShareHash, readShareHash, shareLink } from './share';

const project = {
  theme: 'default',
  active: 1,
  pages: [
    { name: 'Login', code: 'sequenceDiagram\n    A->>B: hi', overrides: emptyOverrides() },
    { name: 'Checkout', code: 'flowchart TD\n    A --> B', overrides: emptyOverrides() },
  ],
};

describe('share links', () => {
  it('round-trips every page through the URL fragment', async () => {
    const link = await shareLink(project, 'https://example.com/app/?x=1#old');
    const url = new URL(link);
    expect(url.pathname + url.search).toBe('/app/?x=1');
    expect(isShareHash(url.hash)).toBe(true);
    const back = await readShareHash(url.hash);
    expect(back?.pages.map((p) => [p.name, p.code])).toEqual(project.pages.map((p) => [p.name, p.code]));
    expect(back?.active).toBe(1);
  });

  it('compresses a typical diagram to a short link', async () => {
    const code = `sequenceDiagram\n${Array.from({ length: 20 }, (_, i) => `    Client->>Server: request ${i}`).join('\n')}`;
    const link = await shareLink({ theme: '', pages: [{ name: 'Page 1', code, overrides: emptyOverrides() }] }, 'https://example.com/');
    expect(link.length).toBeLessThan(code.length);
  });

  it('ignores fragments that are not share links or are damaged', async () => {
    expect(await readShareHash('#section')).toBeNull();
    expect(await readShareHash('#p=not-really-deflate')).toBeNull();
  });
});

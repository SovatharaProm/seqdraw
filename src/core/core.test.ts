import { describe, expect, it } from 'vitest';
import { layoutDiagram } from './layout';
import { emptyOverrides } from './model';
import { addParticipant, deleteParticipant, moveLine, moveRange, renameParticipant, reorderParticipants, setConfigTheme, setParticipantKind, unwrapBlock } from './ops';
import { analyze, parse } from './parser';
import { PARTICIPANT_SHAPES } from './participants';
import { serialize } from './serializer';

const SAMPLE = `sequenceDiagram
    %% a comment
    title Login flow
    autonumber
    participant B as Browser
    actor U as User
    U->>B: Open page
    B->>+API: POST /login
    loop retry
        API-->>-B: 200 OK<br/>token
    end
    alt ok
        Note over B,API: cached
    else fail
        B-xAPI: abort
    end`;

describe('parser', () => {
  it('parses participants in order of first appearance', () => {
    const doc = parse(SAMPLE);
    expect(doc.errors).toEqual([]);
    expect(doc.participants.map((p) => [p.id, p.label, p.kind])).toEqual([
      ['B', 'Browser', 'participant'],
      ['U', 'User', 'actor'],
      ['API', 'API', 'participant'],
    ]);
    expect(doc.title).toBe('Login flow');
  });

  it('parses message arrows and activation markers', () => {
    const msgs = parse(SAMPLE).lines.map((l) => l.stmt).filter((s) => s.type === 'message');
    expect(msgs.map((m) => m.type === 'message' && [m.from, m.arrow, m.activation, m.to])).toEqual([
      ['U', '->>', undefined, 'B'],
      ['B', '->>', '+', 'API'],
      ['API', '-->>', '-', 'B'],
      ['B', '-x', undefined, 'API'],
    ]);
  });

  it('reports errors with line numbers', () => {
    const doc = parse('sequenceDiagram\n  A->>B: hi\n  wat\n  loop x');
    expect(doc.errors.map((e) => e.line)).toEqual([2, 3]);
  });

  it('parses database participants', () => {
    const doc = parse('sequenceDiagram\n participant DB@{ "type": "database" } as Store');
    expect(doc.participants[0]).toMatchObject({ id: 'DB', label: 'Store', kind: 'database' });
  });

  it('moves a block with its contents', () => {
    const doc = parse('sequenceDiagram\n    A->>B: one\n    loop retry\n        A->>B: two\n    end\n    B->>A: three');
    const { lines, index } = moveRange(doc.lines, 2, 4, doc.lines.length);
    expect(index).toBe(3);
    expect(serialize(lines)).toBe('sequenceDiagram\n    A->>B: one\n    B->>A: three\n    loop retry\n        A->>B: two\n    end');
    expect(moveRange(doc.lines, 2, 4, 3).lines).toBe(doc.lines);
  });

  it('parses and writes every participant shape', () => {
    for (const { kind } of PARTICIPANT_SHAPES) {
      const doc = parse('sequenceDiagram\n participant X as Thing');
      const out = parse(serialize(setParticipantKind(doc, 'X', kind)));
      expect(out.participants[0]).toMatchObject({ id: 'X', label: 'Thing', kind });
    }
    expect(parse('sequenceDiagram\n participant Q@{ "type": "queue" }').participants[0].kind).toBe('queue');
  });
});

describe('serializer', () => {
  it('round-trips untouched code byte for byte', () => {
    expect(serialize(parse(SAMPLE).lines)).toBe(SAMPLE);
  });

  it('indents moved lines for their new block depth', () => {
    const doc = parse(SAMPLE);
    const from = doc.lines.findIndex((l) => l.raw?.includes('Open page'));
    const into = doc.lines.findIndex((l) => l.raw?.includes('200 OK'));
    const out = serialize(moveLine(doc.lines, from, into).lines);
    expect(out).toContain('    loop retry\n        U->>B: Open page\n        API-->>-B');
  });
});

describe('ops', () => {
  it('reorders participants by declaring them', () => {
    const doc = parse('sequenceDiagram\n    A->>B: hi\n    B->>C: yo');
    const out = parse(serialize(reorderParticipants(doc, ['C', 'A', 'B'])));
    expect(out.participants.map((p) => p.id)).toEqual(['C', 'A', 'B']);
    expect(out.errors).toEqual([]);
  });

  it('renames ids everywhere, or falls back to an alias', () => {
    const doc = parse('sequenceDiagram\n    A->>B: hi\n    Note over A: x');
    expect(serialize(renameParticipant(doc, 'A', 'Alice'))).toBe('sequenceDiagram\n    Alice->>B: hi\n    Note over Alice: x');
    const aliased = parse(serialize(renameParticipant(doc, 'A', 'Web: client')));
    expect(aliased.participants[0]).toMatchObject({ id: 'A', label: 'Web: client' });
    const code = serialize(renameParticipant(doc, 'A', ''));
    expect(code).toContain('participant A as #nbsp;');
    expect(parse(code).participants[0].label.trim()).toBe('');
  });

  it('adds a participant at a position', () => {
    const doc = parse('sequenceDiagram\n    A->>B: hi');
    const { lines, id } = addParticipant(doc, 'actor', 'New Guy', 1);
    const out = analyze(lines);
    expect(out.participants.map((p) => p.id)).toEqual(['A', id, 'B']);
    expect(out.participants[1]).toMatchObject({ label: 'New Guy', kind: 'actor' });
  });

  it('deletes a participant and its messages', () => {
    const doc = parse('sequenceDiagram\n    A->>B: hi\n    B->>C: yo\n    Note over B,C: n');
    expect(serialize(deleteParticipant(doc, 'B'))).toBe('sequenceDiagram\n    Note over C: n');
  });

  it('unwraps a block, keeping its contents', () => {
    const doc = parse(SAMPLE);
    const start = doc.lines.findIndex((l) => l.stmt.type === 'block' && l.stmt.kind === 'alt');
    const out = serialize(unwrapBlock(doc.lines, start));
    expect(out).toContain('    Note over B,API: cached\n    B-xAPI: abort');
    expect(parse(out).errors).toEqual([]);
  });
});

describe('layout', () => {
  it('positions participants left to right without overlap and nests frames', () => {
    const l = layoutDiagram(parse(SAMPLE), emptyOverrides());
    const [a, b, c] = l.participants;
    expect(a.x + a.width / 2).toBeLessThan(b.x - b.width / 2);
    expect(b.x + b.width / 2).toBeLessThan(c.x - c.width / 2);
    expect(l.frames).toHaveLength(2);
    expect(l.messages).toHaveLength(4);
    expect(l.messages.map((m) => m.number)).toEqual([1, 2, 3, 4]);
    expect(l.activations).toHaveLength(1);
    const ys = l.messages.map((m) => m.y);
    expect([...ys].sort((x, y) => x - y)).toEqual(ys);
  });

  it('respects user-set participant gaps', () => {
    const doc = parse('sequenceDiagram\n A->>B: hi');
    const l = layoutDiagram(doc, { participants: { B: { gap: 500 } } });
    expect(l.participants[1].x - l.participants[0].x).toBe(500);
  });

  it('places a dragged participant freely', () => {
    const doc = parse(SAMPLE);
    const a = layoutDiagram(doc, emptyOverrides());
    const b = layoutDiagram(doc, { participants: { U: { x: -300, y: 80 } } });
    expect(b.participants[1]).toMatchObject({ x: -300, top: 80 });
    expect(b.participants[0]).toMatchObject({ x: a.participants[0].x, top: a.participants[0].top });
    expect(b.participants[2].x).toBe(a.participants[2].x);
    const c = layoutDiagram(doc, { participants: { U: { y: 99999 } } });
    expect(c.participants[1].top).toBe(99999);
    expect(c.participants[1].bottom).toBeGreaterThan(99999 + c.participants[1].height);
  });

  it('stretches a lifeline up or down', () => {
    const doc = parse(SAMPLE);
    const a = layoutDiagram(doc, emptyOverrides());
    const b = layoutDiagram(doc, { participants: { U: { stretch: 120 } } });
    expect(b.participants[1].bottom).toBe(a.participants[1].bottom + 120);
    expect(b.participants[0].bottom).toBe(a.participants[0].bottom);
    expect(b.bounds.height).toBe(a.bounds.height + 120);
    const c = layoutDiagram(doc, { participants: { U: { stretch: -99999 } } });
    expect(c.participants[1].bottom).toBeGreaterThan(c.participants[1].top + c.participants[1].height);
  });

  it('moves the whole diagram by its origin', () => {
    const doc = parse(SAMPLE);
    const a = layoutDiagram(doc, emptyOverrides());
    const b = layoutDiagram(doc, { ...emptyOverrides(), origin: { x: 100, y: -50 } });
    expect(b.bounds).toEqual({ ...a.bounds, x: a.bounds.x + 100, y: a.bounds.y - 50 });
    expect(b.participants[0].x).toBe(a.participants[0].x + 100);
    expect(b.messages[0].y).toBe(a.messages[0].y - 50);
    expect(b.frames[0].x1).toBe(a.frames[0].x1 + 100);
    expect(b.lifelineTop).toBe(a.lifelineTop - 50);
  });
});

describe('config / themes', () => {
  const FM = '---\nconfig:\n  theme: redux-color\n---\nsequenceDiagram\n    A->>B: hi';

  it('reads the theme from frontmatter and keeps it out of the statements', () => {
    const doc = parse(FM);
    expect(doc.errors).toEqual([]);
    expect(doc.config).toMatchObject({ theme: 'redux-color', themeLine: 2, frontmatter: [0, 3] });
    expect(doc.participants.map((p) => p.id)).toEqual(['A', 'B']);
    expect(serialize(doc.lines)).toBe(FM);
  });

  it('reads the theme from an init directive', () => {
    expect(parse(`%%{init: {'theme': 'forest'}}%%\nsequenceDiagram\n A->>B: x`).config.theme).toBe('forest');
  });

  it('reads a frontmatter title', () => {
    expect(parse('---\ntitle: Checkout\n---\nsequenceDiagram\n A->>B: x').title).toBe('Checkout');
  });

  it('adds, inserts into, and rewrites the config block', () => {
    const plain = parse('sequenceDiagram\n    A->>B: hi');
    expect(serialize(setConfigTheme(plain, 'neo'))).toBe('---\nconfig:\n  theme: neo\n---\nsequenceDiagram\n    A->>B: hi');
    expect(serialize(setConfigTheme(parse(FM), 'redux-dark'))).toBe(FM.replace('redux-color', 'redux-dark'));
    const titleOnly = parse('---\ntitle: T\n---\nsequenceDiagram\n A->>B: x');
    expect(parse(serialize(setConfigTheme(titleOnly, 'dark'))).config.theme).toBe('dark');
    const directive = parse(`%%{init: {"theme": "forest"}}%%\nsequenceDiagram\n A->>B: x`);
    expect(serialize(setConfigTheme(directive, 'base'))).toContain('"theme": "base"');
  });

  it('canvas edits leave the config block untouched', () => {
    const doc = parse(FM);
    expect(serialize(renameParticipant(doc, 'A', 'Alice'))).toBe(FM.replace('A->>B', 'Alice->>B'));
    expect(serialize(reorderParticipants(doc, ['B', 'A']))).toMatch(/^---\nconfig:\n  theme: redux-color\n---\nsequenceDiagram\n/);
  });
});

describe('boxes, create and destroy', () => {
  const GROUPED = `sequenceDiagram
    box Aqua Frontend
        actor U as User
        participant W as Web
    end
    box rgb(255, 230, 200) Backend
        participant API
    end
    participant Log
    U->>W: open
    W->>API: load
    create participant DB
    API->>DB: connect
    destroy DB
    DB-->>API: closed
    API->>Log: done`;

  it('parses boxes with their colours, labels and members', () => {
    const doc = parse(GROUPED);
    expect(doc.errors).toEqual([]);
    expect(doc.boxes.map((b) => [b.color, b.label, b.members])).toEqual([
      ['Aqua', 'Frontend', ['U', 'W']],
      ['rgb(255, 230, 200)', 'Backend', ['API']],
    ]);
    expect(doc.participants.find((p) => p.id === 'Log')?.box).toBeUndefined();
  });

  it('treats a box whose first word is not a colour as all label', () => {
    expect(parse('sequenceDiagram\n    box Payment team\n        participant A\n    end\n    A->>A: x').boxes[0]).toMatchObject({ color: undefined, label: 'Payment team' });
  });

  it('keeps block depth intact around a box end', () => {
    const doc = parse(`${GROUPED}\n    loop again\n        U->>W: retry\n    end`);
    expect(doc.errors).toEqual([]);
    expect(doc.lines.filter((l) => l.stmt.type === 'boxEnd')).toHaveLength(2);
    expect(doc.lines.filter((l) => l.stmt.type === 'end')).toHaveLength(1);
  });

  it('round-trips box, create and destroy byte for byte', () => {
    expect(serialize(parse(GROUPED).lines)).toBe(GROUPED);
    const rebuilt = parse(GROUPED).lines.map((l) => ({ ...l, raw: null }));
    expect(parse(serialize(rebuilt)).boxes).toHaveLength(2);
    expect(serialize(rebuilt)).toContain('    create participant DB\n');
    expect(serialize(rebuilt)).toContain('    destroy DB\n');
  });

  it('reports the mistakes Mermaid rejects', () => {
    const errors = (code: string) => parse(`sequenceDiagram\n${code}`).errors.map((e) => e.message);
    expect(errors('    box A\n        participant X\n        X->>X: hi\n    end')).toContain('Only participant and actor lines can go inside a "box"');
    expect(errors('    box A\n        participant X')).toContain('"box" is never closed with "end"');
    expect(errors('    create participant X')).toContain('"X" is created but no message follows to or from it');
    expect(errors('    A->>B: hi\n    destroy B\n    A->>B: again\n    A->>B: once more')).toContain('"B" was destroyed earlier, so it cannot send or receive messages');
  });

  it('starts a created lifeline at its first message and ends a destroyed one with a cross', () => {
    const layout = layoutDiagram(parse(GROUPED), emptyOverrides());
    const db = layout.participants.find((p) => p.id === 'DB')!;
    const api = layout.participants.find((p) => p.id === 'API')!;
    const connect = layout.messages.find((m) => m.to === 'DB')!;
    const closed = layout.messages.find((m) => m.from === 'DB')!;
    expect(db.created && db.destroyed).toBe(true);
    expect(db.top + db.height / 2).toBe(connect.y);
    expect(db.top).toBeGreaterThan(api.top);
    expect(db.bottom).toBe(closed.y);
    expect(connect.x2).toBe(db.x - db.width / 2);
  });

  it('draws each box around its members, below the top edge', () => {
    const layout = layoutDiagram(parse(GROUPED), emptyOverrides());
    const [front] = layout.boxes;
    const user = layout.participants.find((p) => p.id === 'U')!;
    const web = layout.participants.find((p) => p.id === 'W')!;
    expect(front.x1).toBeLessThan(user.x - user.width / 2);
    expect(front.x2).toBeGreaterThan(web.x + web.width / 2);
    expect(user.top).toBeGreaterThan(front.y1);
    expect(front.y2).toBeGreaterThan(user.bottom + user.height);
  });
});

import { describe, expect, it } from 'vitest';
import { assistantTurn, changeOf, nextMessageId, userTurn, withChange, withText, withoutBlank, type ChatMessage } from './chat';
import { diffStats, lineDiff, withContext } from './diff';
import { HISTORY_TURNS, KEYS_URL, MAX_TOKENS, maskKey } from './config';
import { pickAnthropic, pickOpenAI, providerOf } from './models';
import { toChat } from './openai';
import { EFFORTS, readCount, readOneOf, readText } from './env';
import { diagramErrors, extractDiagram, extractValidDiagram, stripFences } from './extract';
import { frameBatch, type FrameClock } from './frame';
import { revealStep } from './reveal';
import { buildMessages } from './prompt';
import { nearBottom, stillPinned } from './scroll';

const SEQUENCE = `sequenceDiagram
    actor U as User
    participant API
    U->>+API: POST /login
    API-->>-U: 200 OK`;

const FLOWCHART = `flowchart TD
    Start([Order received]) --> Stock{In stock?}
    Stock -->|yes| Pay[Charge card]
    Stock -->|no| Back[Back-order]`;

const reply = (code: string) => `Here is the diagram.\n\n\`\`\`mermaid\n${code}\n\`\`\`\n`;

describe('extractDiagram', () => {
  it('pulls a fenced sequence diagram out of a reply', () => {
    expect(extractDiagram(reply(SEQUENCE))).toBe(SEQUENCE);
  });

  it('pulls a fenced flowchart out of a reply', () => {
    expect(extractDiagram(reply(FLOWCHART))).toBe(FLOWCHART);
  });

  it('accepts a fence with no language tag', () => {
    expect(extractDiagram(`Done.\n\n\`\`\`\n${SEQUENCE}\n\`\`\``)).toBe(SEQUENCE);
  });

  it('returns null when the reply has no fence', () => {
    expect(extractDiagram('I cannot draw that.')).toBeNull();
  });

  it('returns null when the fence is empty', () => {
    expect(extractDiagram('```mermaid\n\n```')).toBeNull();
  });

  it('takes the first block when a reply holds several', () => {
    expect(extractDiagram(`${reply(SEQUENCE)}\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``)).toBe(SEQUENCE);
  });
});

describe('stripFences', () => {
  it('leaves only the prose', () => {
    expect(stripFences(reply(SEQUENCE))).toBe('Here is the diagram.');
  });

  it('hides a code block that is still streaming', () => {
    expect(stripFences('Here is the diagram.\n\n```mermaid\nsequenceDiagram\n    A->>')).toBe('Here is the diagram.');
  });
});

describe('revealStep', () => {
  it('shows a share of the backlog each frame, at least one character', () => {
    expect(revealStep(0, 600, 6)).toBe(100);
    expect(revealStep(599, 600, 6)).toBe(600);
  });

  it('never passes the target', () => {
    expect(revealStep(10, 12, 1)).toBe(12);
    expect(revealStep(20, 12, 6)).toBe(12);
  });
});

describe('diagramErrors', () => {
  it('reports nothing for a valid sequence diagram', () => {
    expect(diagramErrors(SEQUENCE)).toEqual([]);
  });

  it('reports nothing for a valid flowchart', () => {
    expect(diagramErrors(FLOWCHART)).toEqual([]);
  });

  it('reports a missing header with a one-based line number', () => {
    expect(diagramErrors('A->>B: hi')).toEqual(['line 1: Expected "sequenceDiagram" as the first statement']);
  });

  it('reports an unclosed block', () => {
    expect(diagramErrors('sequenceDiagram\n    loop forever\n        A->>B: hi')).toEqual(['line 2: "loop" block is never closed with "end"']);
  });
});

describe('extractValidDiagram', () => {
  it('accepts a sequence diagram', () => {
    expect(extractValidDiagram(reply(SEQUENCE))).toEqual({ ok: true, code: SEQUENCE });
  });

  it('accepts a flowchart', () => {
    expect(extractValidDiagram(reply(FLOWCHART))).toEqual({ ok: true, code: FLOWCHART });
  });

  it('rejects a reply with no code block', () => {
    const result = extractValidDiagram('Sorry, no.');
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toMatch(/no mermaid code block/);
  });

  it('rejects a header with no statements', () => {
    const result = extractValidDiagram(reply('flowchart TD'));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toMatch(/empty diagram/);
  });

  it('rejects code the parser cannot read', () => {
    const result = extractValidDiagram(reply('sequenceDiagram\n    A ~~> B: hi'));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toMatch(/did not parse.*line 2/);
  });
});

describe('buildMessages', () => {
  it('sends the current code with the new prompt', () => {
    const [turn] = buildMessages([], SEQUENCE, 'add a database');
    expect(turn.role).toBe('user');
    expect(turn.content).toBe(`Current editor code:\n\n\`\`\`mermaid\n${SEQUENCE}\n\`\`\`\n\nadd a database`);
  });

  it('says so when the editor is empty', () => {
    const [turn] = buildMessages([], '   ', 'draw a login flow');
    expect(turn.content).toBe('The editor is empty.\n\ndraw a login flow');
  });

  it('keeps earlier turns ahead of the new one', () => {
    const history: ChatMessage[] = [
      { id: 'a', role: 'user', text: 'draw a login flow', pictures: [] },
      { id: 'b', role: 'assistant', text: reply(SEQUENCE), change: null },
    ];
    const built = buildMessages(history, SEQUENCE, 'add a database');
    expect(built.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(built[1].content).toBe(reply(SEQUENCE));
  });

  it('drops a turn that streamed no text', () => {
    const history: ChatMessage[] = [
      { id: 'a', role: 'user', text: 'draw a login flow', pictures: [] },
      { id: 'b', role: 'assistant', text: '', change: null },
    ];
    expect(buildMessages(history, '', 'retry').map((m) => m.role)).toEqual(['user', 'user']);
  });

  it('keeps at most the history limit of earlier turns', () => {
    const history: ChatMessage[] = Array.from({ length: HISTORY_TURNS + 6 }, (_, i) => ({ id: `m${i}`, role: 'user', text: `turn ${i}`, pictures: [] }));
    const built = buildMessages(history, '', 'now this');
    expect(built).toHaveLength(HISTORY_TURNS + 1);
    expect(built[0].content).toBe(`turn ${6}`);
  });

  it('starts the history on a user turn', () => {
    const history: ChatMessage[] = [
      { id: 'a', role: 'assistant', text: 'earlier reply', change: null },
      { id: 'b', role: 'user', text: 'and now', pictures: [] },
    ];
    expect(buildMessages(history, '', 'next').map((m) => m.role)).toEqual(['user', 'user']);
  });

  it('sends attached pictures as image blocks ahead of the text', () => {
    const [turn] = buildMessages([], '', 'redraw this', [{ type: 'image/png', data: 'AAAA' }]);
    expect(turn.content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'text', text: 'The editor is empty.\n\nredraw this' },
    ]);
  });

  it('notes pictures from earlier turns without resending them', () => {
    const history: ChatMessage[] = [{ id: 'a', role: 'user', text: 'like this', pictures: [{ type: 'image/png', data: 'AAAA' }] }];
    expect(buildMessages(history, '', 'next')[0].content).toBe('[1 picture(s) attached earlier]\nlike this');
  });
});

describe('model detection', () => {
  it('tells the provider from the key', () => {
    expect(providerOf('sk-ant-api03-abc')).toBe('anthropic');
    expect(providerOf('sk-proj-abc')).toBe('openai');
  });

  it('picks the newest Sonnet from the newest-first Anthropic list', () => {
    expect(pickAnthropic(['claude-opus-6', 'claude-sonnet-6', 'claude-sonnet-5-5', 'claude-haiku-6'])).toBe('claude-sonnet-6');
    expect(pickAnthropic(['claude-haiku-6'])).toBe('claude-haiku-6');
    expect(pickAnthropic([])).toBeNull();
  });

  it('picks the highest flagship gpt model and skips variants', () => {
    const models = ['gpt-5', 'gpt-6', 'gpt-6-mini', 'gpt-6-2026-09-01', 'gpt-5.5', 'text-embedding-3-small', 'gpt-image-2'].map((id, created) => ({ id, created }));
    expect(pickOpenAI(models)).toBe('gpt-6');
  });

  it('falls back to the newest chat gpt model when no flagship id exists', () => {
    expect(pickOpenAI([{ id: 'gpt-4o', created: 2 }, { id: 'gpt-4o-realtime', created: 3 }, { id: 'whisper-1', created: 4 }])).toBe('gpt-4o');
    expect(pickOpenAI([{ id: 'whisper-1', created: 1 }])).toBeNull();
  });

  it('converts pictures and the system prompt to the OpenAI chat format', () => {
    const [system, turn] = toChat([{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }, { type: 'text', text: 'hi' }] }]);
    expect(system.role).toBe('system');
    expect(turn.content).toEqual([{ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }, { type: 'text', text: 'hi' }]);
  });
});

describe('maskKey', () => {
  it('keeps the prefix and the last four characters', () => {
    expect(maskKey('sk-ant-api03-abcdefghijklWXYZ')).toBe('sk-ant-…WXYZ');
  });

  it('hides a key too short to mask safely', () => {
    expect(maskKey('sk-ant-12')).toBe('…');
  });
});

describe('chat turns', () => {
  it('hands every turn its own id', () => {
    const ids = [nextMessageId(), userTurn('hi').id, assistantTurn().id, nextMessageId()];
    expect(new Set(ids).size).toBe(4);
  });

  it('starts an assistant turn blank with no change', () => {
    expect(assistantTurn()).toMatchObject({ role: 'assistant', text: '', change: null });
  });

  it('rewrites one turn and leaves the others identical', () => {
    const asked = userTurn('draw a login flow');
    const answered = assistantTurn();
    const change = { page: 'p1', before: '', after: SEQUENCE, state: 'pending' as const };
    const next = withChange(withText([asked, answered], answered.id, reply(SEQUENCE)), answered.id, change);
    expect(next[0]).toBe(asked);
    expect(next[1]).toMatchObject({ id: answered.id, text: reply(SEQUENCE), change });
    expect(changeOf(next, answered.id)).toBe(change);
    expect(changeOf(next, asked.id)).toBeNull();
  });

  it('ignores an id that is not in the list', () => {
    const asked = userTurn('hi');
    expect(withText([asked], 'nope', 'x')[0]).toBe(asked);
  });

  it('drops the named turn only while it is blank', () => {
    const asked = userTurn('hi');
    const blank = assistantTurn();
    const other = assistantTurn();
    expect(withoutBlank([asked, blank, other], blank.id)).toEqual([asked, other]);
    const streamed = withText([asked, blank], blank.id, 'half a sen');
    expect(withoutBlank(streamed, blank.id)).toEqual(streamed);
  });
});

function fakeClock() {
  const queue = new Map<number, () => void>();
  let handle = 0;
  const clock: FrameClock = {
    schedule(run) {
      queue.set(++handle, run);
      return handle;
    },
    cancel(id) {
      queue.delete(id);
    },
  };
  const tick = () => {
    const runs = [...queue.values()];
    queue.clear();
    for (const run of runs) run();
  };
  return { clock, tick };
}

describe('frameBatch', () => {
  it('applies only the latest value, once per frame', () => {
    const seen: string[] = [];
    const { clock, tick } = fakeClock();
    const frames = frameBatch<string>((v) => seen.push(v), clock);
    frames.push('a');
    frames.push('ab');
    frames.push('abc');
    expect(seen).toEqual([]);
    tick();
    expect(seen).toEqual(['abc']);
  });

  it('schedules a new frame for the next value', () => {
    const seen: string[] = [];
    const { clock, tick } = fakeClock();
    const frames = frameBatch<string>((v) => seen.push(v), clock);
    frames.push('a');
    tick();
    frames.push('ab');
    tick();
    tick();
    expect(seen).toEqual(['a', 'ab']);
  });

  it('forgets a pending value when cancelled', () => {
    const seen: string[] = [];
    const { clock, tick } = fakeClock();
    const frames = frameBatch<string>((v) => seen.push(v), clock);
    frames.push('a');
    frames.cancel();
    tick();
    expect(seen).toEqual([]);
  });
});

describe('scroll pinning', () => {
  const box = (scrollTop: number) => ({ scrollTop, scrollHeight: 1000, clientHeight: 400 });

  it('counts a view within the slack as the bottom', () => {
    expect(nearBottom(box(600), 56)).toBe(true);
    expect(nearBottom(box(560), 56)).toBe(true);
    expect(nearBottom(box(500), 56)).toBe(false);
  });

  it('keeps following while the view moves down', () => {
    expect(stillPinned(true, 200, box(300), 56)).toBe(true);
  });

  it('stops following when the reader scrolls up', () => {
    expect(stillPinned(true, 300, box(200), 56)).toBe(false);
  });

  it('stays stopped while the stream grows under a parked reader', () => {
    expect(stillPinned(false, 200, box(200), 56)).toBe(false);
  });

  it('follows again once the reader returns to the bottom', () => {
    expect(stillPinned(false, 500, box(600), 56)).toBe(true);
  });
});

describe('env parsing', () => {
  const env = { AI_N: '12', AI_BAD: '1.5', AI_ZERO: '0', AI_TEXT: ' hi ', AI_EFFORT: 'high' };

  it('reads trimmed text and positive integers', () => {
    expect(readText(env, 'AI_TEXT')).toBe('hi');
    expect(readCount(env, 'AI_N')).toBe(12);
  });

  it('names the variable when it is missing', () => {
    expect(() => readText(env, 'AI_MISSING')).toThrow('AI_MISSING');
  });

  it('rejects counts that are not positive integers', () => {
    expect(() => readCount(env, 'AI_BAD')).toThrow('AI_BAD');
    expect(() => readCount(env, 'AI_ZERO')).toThrow('AI_ZERO');
    expect(() => readCount(env, 'AI_TEXT')).toThrow('AI_TEXT');
  });

  it('accepts only listed values', () => {
    expect(readOneOf(env, 'AI_EFFORT', EFFORTS)).toBe('high');
    expect(() => readOneOf(env, 'AI_TEXT', EFFORTS)).toThrow('AI_TEXT');
  });
});

describe('config from .env', () => {
  it('loads every assistant value', () => {
    expect(MAX_TOKENS).toBeGreaterThan(0);
    expect(KEYS_URL).toMatch(/^https:\/\//);
  });
});

describe('lineDiff', () => {
  it('marks added, removed and kept lines in order', () => {
    const diff = lineDiff('a\nb\nc', 'a\nB\nc\nd');
    expect(diff).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'del', text: 'b' },
      { kind: 'add', text: 'B' },
      { kind: 'same', text: 'c' },
      { kind: 'add', text: 'd' },
    ]);
    expect(diffStats(diff)).toEqual({ added: 2, removed: 1 });
  });

  it('folds long unchanged runs, keeping context around changes', () => {
    const before = Array.from({ length: 10 }, (_, i) => `line ${i}`).join('\n');
    const after = before.replace('line 5', 'line five');
    const rows = withContext(lineDiff(before, after), 1);
    expect(rows[0]).toEqual({ kind: 'skip', count: 4 });
    expect(rows.slice(1, 5).map((r) => r.kind)).toEqual(['same', 'del', 'add', 'same']);
    expect(rows.at(-1)).toEqual({ kind: 'skip', count: 3 });
  });
});

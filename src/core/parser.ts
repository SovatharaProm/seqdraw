import {
  ARROW_TOKENS,
  type ArrowToken,
  type BlockKind,
  type Box,
  type BranchKind,
  type DiagramConfig,
  type Doc,
  type Line,
  type NotePlacement,
  type Participant,
  type ParticipantKind,
  type ParseError,
  type Statement,
} from './model';
import { decodeEntities } from './measure';
import { isParticipantKind } from './participants';
import { splitColor } from './colors';

const ID = String.raw`[^\-<>:,;+\n]+?`;
const ARROW_ALT = ARROW_TOKENS.map((t) => t.replace(/[()]/g, '\\$&')).join('|');

const RE = {
  header: /^sequenceDiagram\b\s*$/,
  comment: /^%%(.*)$/,
  title: /^title\s*:?\s*(.*)$/i,
  autonumber: /^autonumber(?:\s+(off)|\s+(\d+)(?:\s+(\d+))?)?\s*$/,
  participant: new RegExp(String.raw`^(create\s+)?(participant|actor)\s+(${ID})(?:@\{(.*?)\})?(?:\s+as\s+(.+))?$`),
  box: /^box(?:\s+(.*))?$/,
  destroy: /^destroy\s+(.+)$/,
  message: new RegExp(String.raw`^(${ID})\s*(${ARROW_ALT})\s*([+-]?)\s*(${ID})\s*(?::(.*))?$`),
  note: /^note\s+(left of|right of|over)\s+([^:]+?)\s*:(.*)$/i,
  block: /^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/,
  branch: /^(else|and|option)\b\s*(.*)$/,
  end: /^end\s*$/,
  activation: /^(activate|deactivate)\s+(.+)$/,
};

function parseStatement(text: string): Statement {
  const t = text.trim();
  let m: RegExpMatchArray | null;
  if (!t) return { type: 'blank' };
  if ((m = t.match(RE.comment))) return { type: 'comment', text: m[1] };
  if (RE.header.test(t)) return { type: 'header' };
  if ((m = t.match(RE.autonumber)))
    return m[1]
      ? { type: 'autonumber', off: true }
      : { type: 'autonumber', start: m[2] ? +m[2] : undefined, step: m[3] ? +m[3] : undefined };
  if ((m = t.match(RE.participant))) {
    let kind: ParticipantKind = m[2] as ParticipantKind;
    const type = m[4]?.match(/["']?type["']?\s*:\s*["']?(\w+)/)?.[1];
    if (type && isParticipantKind(type)) kind = type;
    return { type: 'participant', kind, id: m[3].trim(), alias: m[5]?.trim(), ...(m[1] ? { create: true } : {}) };
  }
  if ((m = t.match(RE.box))) return { type: 'box', ...splitColor(m[1] ?? '') };
  if ((m = t.match(RE.destroy))) return { type: 'destroy', actor: m[1].trim() };
  if ((m = t.match(RE.note))) {
    return {
      type: 'note',
      placement: m[1].toLowerCase() as NotePlacement,
      actors: m[2].split(',').map((s) => s.trim()).filter(Boolean),
      text: m[3].trim(),
    };
  }
  if (RE.end.test(t)) return { type: 'end' };
  if ((m = t.match(RE.activation))) return { type: m[1] as 'activate' | 'deactivate', actor: m[2].trim() };
  if ((m = t.match(RE.block))) return { type: 'block', kind: m[1] as BlockKind, label: m[2].trim() };
  if ((m = t.match(RE.branch))) return { type: 'branch', kind: m[1] as BranchKind, label: m[2].trim() };
  if ((m = t.match(RE.message))) {
    return {
      type: 'message',
      from: m[1].trim(),
      arrow: m[2] as ArrowToken,
      activation: (m[3] || undefined) as '+' | '-' | undefined,
      to: m[4].trim(),
      text: (m[5] ?? '').trim(),
    };
  }
  if ((m = t.match(RE.title))) return { type: 'title', text: m[1].trim() };
  return { type: 'unknown', text: t };
}

function parseLines(code: string): Line[] {
  const raws = code.split(/\r?\n/);
  const first = raws.findIndex((r) => r.trim() !== '');
  const close = first >= 0 && raws[first].trim() === '---' ? raws.findIndex((r, i) => i > first && r.trim() === '---') : -1;
  const open: Statement['type'][] = [];
  return raws.map((raw, i) => {
    let stmt: Statement = close > 0 && i >= first && i <= close ? { type: 'frontmatter', text: raw } : parseStatement(raw);
    if (stmt.type === 'block' || stmt.type === 'box') open.push(stmt.type);
    else if (stmt.type === 'end' && open.pop() === 'box') stmt = { type: 'boxEnd' };
    return { raw, indent: raw.match(/^\s*/)![0], stmt };
  });
}

const THEME_IN_DIRECTIVE = /['"]?theme['"]?\s*:\s*['"]([\w-]+)['"]/;

type ConfigLine = { stmt: { type: string; text?: string } };

export function readConfig(lines: ConfigLine[]): { config: DiagramConfig; title?: string } {
  const config: DiagramConfig = {};
  let title: string | undefined;
  const fm = lines.map((l, i) => (l.stmt.type === 'frontmatter' ? i : -1)).filter((i) => i >= 0);
  if (fm.length) {
    config.frontmatter = [fm[0], fm[fm.length - 1]];
    let inConfig = false;
    for (const i of fm.slice(1, -1)) {
      const text = lines[i].stmt.text ?? '';
      const m = text.match(/^(\s*)([\w-]+)\s*:\s*(.*?)\s*$/);
      if (!m) continue;
      const [, indent, key, value] = m;
      const unquoted = value.replace(/^(['"])(.*)\1$/, '$2');
      if (!indent) {
        inConfig = key === 'config';
        if (key === 'title' && unquoted) title = unquoted;
      } else if (inConfig && key === 'theme' && unquoted) {
        config.theme = unquoted;
        config.themeLine = i;
      } else if (inConfig && key === 'layout' && unquoted) {
        config.layout = unquoted;
        config.layoutLine = i;
      }
    }
  }
  if (config.theme === undefined) {
    lines.forEach((l, i) => {
      const text = l.stmt.text ?? '';
      const m = l.stmt.type === 'comment' && text.startsWith('{') ? text.match(THEME_IN_DIRECTIVE) : null;
      if (m && config.theme === undefined) {
        config.theme = m[1];
        config.themeLine = i;
      }
    });
  }
  return { config, title };
}

export function analyze(lines: Line[]): Doc {
  const participants: Participant[] = [];
  const byId = new Map<string, Participant>();
  const errors: ParseError[] = [];
  let title: string | undefined;
  let sawHeader = false;
  const blockStack: { kind: string; line: number }[] = [];
  const boxes: Box[] = [];
  let box: Box | null = null;
  const created = new Set<string>();
  const destroyed = new Set<string>();

  const touch = (id: string) => {
    if (!byId.has(id)) {
      const p: Participant = { id, label: id, kind: 'participant' };
      byId.set(id, p);
      participants.push(p);
    }
    return byId.get(id)!;
  };

  lines.forEach(({ stmt: s }, i) => {
    if (s.type === 'blank' || s.type === 'comment' || s.type === 'frontmatter') return;
    if (!sawHeader) {
      sawHeader = true;
      if (s.type === 'header') return;
      errors.push({ line: i, message: 'Expected "sequenceDiagram" as the first statement' });
    }
    if (box && s.type !== 'participant' && s.type !== 'boxEnd' && s.type !== 'box')
      errors.push({ line: i, message: 'Only participant and actor lines can go inside a "box"' });
    switch (s.type) {
      case 'header':
        errors.push({ line: i, message: 'Duplicate "sequenceDiagram" header' });
        break;
      case 'title':
        title = s.text;
        break;
      case 'participant': {
        if (s.create && byId.has(s.id)) {
          errors.push({ line: i, message: `"${s.id}" already exists, so it cannot be created here` });
          break;
        }
        const p = touch(s.id);
        p.kind = s.kind;
        p.label = s.alias !== undefined ? decodeEntities(s.alias) : s.id;
        p.declLine = i;
        if (s.create) (p.created = i), created.add(s.id);
        if (box) (p.box = boxes.length - 1), box.members.push(s.id);
        break;
      }
      case 'box':
        if (box) errors.push({ line: i, message: '"box" cannot be nested inside another box' });
        if (blockStack.length) errors.push({ line: i, message: '"box" must be outside loop, alt and other blocks' });
        box = { line: i, endLine: -1, label: s.label, color: s.color, members: [] };
        boxes.push(box);
        break;
      case 'boxEnd':
        if (box) box.endLine = i;
        box = null;
        break;
      case 'destroy': {
        const p = touch(s.actor);
        if (p.destroyed !== undefined) errors.push({ line: i, message: `"${s.actor}" is already destroyed` });
        else (p.destroyed = i), destroyed.add(s.actor);
        break;
      }
      case 'message': {
        for (const id of [s.from, s.to]) {
          const p = byId.get(id);
          if (p?.destroyed !== undefined && !destroyed.has(id)) errors.push({ line: i, message: `"${id}" was destroyed earlier, so it cannot send or receive messages` });
          created.delete(id);
          destroyed.delete(id);
        }
        touch(s.from);
        touch(s.to);
        break;
      }
      case 'note':
        s.actors.forEach(touch);
        if (s.placement !== 'over' && s.actors.length > 1)
          errors.push({ line: i, message: `"${s.placement}" takes a single participant` });
        break;
      case 'activate':
      case 'deactivate':
        touch(s.actor);
        break;
      case 'block':
        blockStack.push({ kind: s.kind, line: i });
        break;
      case 'branch': {
        const top = blockStack[blockStack.length - 1];
        const ok = { else: 'alt', and: 'par', option: 'critical' }[s.kind];
        if (!top || top.kind !== ok) errors.push({ line: i, message: `"${s.kind}" must be inside a "${ok}" block` });
        break;
      }
      case 'end':
        if (!blockStack.pop()) errors.push({ line: i, message: '"end" without a matching block' });
        break;
      case 'unknown':
        errors.push({ line: i, message: `Unrecognized statement: ${s.text}` });
        break;
    }
  });
  for (const b of blockStack) errors.push({ line: b.line, message: `"${b.kind}" block is never closed with "end"` });
  const unclosed = boxes.find((b) => b.endLine < 0);
  if (unclosed) errors.push({ line: unclosed.line, message: '"box" is never closed with "end"' });
  for (const id of created) errors.push({ line: byId.get(id)!.created!, message: `"${id}" is created but no message follows to or from it` });
  for (const id of destroyed) errors.push({ line: byId.get(id)!.destroyed!, message: `"${id}" is destroyed but no message follows to or from it` });

  const { config, title: fmTitle } = readConfig(lines);
  return { lines, participants, boxes, title: title ?? fmTitle, config, errors };
}

export function parse(code: string): Doc {
  return analyze(parseLines(code));
}

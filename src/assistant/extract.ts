import { detectKind, isBlankDiagram } from '../core/diagram';
import { parse } from '../core/parser';
import { parseFlow } from '../flow/parser';
import { ERRORS } from './strings';

const FENCE = /```[ \t]*(?:mermaid|mmd)?[ \t]*\r?\n([\s\S]*?)```/g;
const OPEN_FENCE = /```[\s\S]*$/;

export type Extraction = { ok: true; code: string } | { ok: false; reason: string };

const fences = (text: string) => [...text.matchAll(FENCE)].map((m) => m[1].trim()).filter(Boolean);

export function extractDiagram(text: string): string | null {
  return fences(text)[0] ?? null;
}

export function stripFences(text: string): string {
  return text.replace(FENCE, '').replace(OPEN_FENCE, '').trim();
}

export function diagramErrors(code: string): string[] {
  const doc = detectKind(code) === 'flowchart' ? parseFlow(code) : parse(code);
  return doc.errors.map((e) => `line ${e.line + 1}: ${e.message}`);
}

export function extractValidDiagram(text: string): Extraction {
  const code = extractDiagram(text);
  if (!code) return { ok: false, reason: ERRORS.noCode };
  if (isBlankDiagram(code)) return { ok: false, reason: ERRORS.blank };
  const errors = diagramErrors(code);
  if (errors.length) return { ok: false, reason: ERRORS.parse(errors.slice(0, 2).join('; ')) };
  return { ok: true, code };
}

import type Anthropic from '@anthropic-ai/sdk';
import type { Reply, Request } from './client';
import { MAX_TOKENS } from './config';
import { pickOpenAI, type OpenAIModel } from './models';
import { SYSTEM } from './prompt';
import { ERRORS } from './strings';

const BASE = 'https://api.openai.com/v1';
const HOST = 'api.openai.com';

type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
type ChatTurn = { role: 'system' | 'user' | 'assistant'; content: string | Part[] };

const headers = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' });

function partOf(block: Anthropic.Beta.BetaContentBlockParam): Part[] {
  if (block.type === 'text') return [{ type: 'text', text: block.text }];
  if (block.type === 'image' && block.source.type === 'base64') {
    return [{ type: 'image_url', image_url: { url: `data:${block.source.media_type};base64,${block.source.data}` } }];
  }
  return [];
}

export function toChat(messages: Anthropic.Beta.BetaMessageParam[]): ChatTurn[] {
  return [
    { role: 'system', content: SYSTEM },
    ...messages.map((m) => ({ role: m.role, content: typeof m.content === 'string' ? m.content : (m.content ?? []).flatMap(partOf) })),
  ];
}

async function errorOf(res: Response): Promise<Reply> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  const detail = body?.error?.message ?? res.statusText;
  if (res.status === 401) return { kind: 'failed', message: ERRORS.auth };
  if (res.status === 403) return { kind: 'failed', message: ERRORS.permission };
  if (res.status === 404) return { kind: 'gone' };
  if (res.status === 429) return { kind: 'failed', message: ERRORS.rateLimit };
  if (res.status === 400) return { kind: 'failed', message: ERRORS.badRequest(detail) };
  return { kind: 'failed', message: ERRORS.api(res.status, detail) };
}

const thrown = (error: unknown, signal: AbortSignal): Reply =>
  signal.aborted ? { kind: 'aborted' } : { kind: 'failed', message: error instanceof TypeError ? ERRORS.connection(HOST) : ERRORS.unknown };

export async function detectOpenAI(apiKey: string, signal: AbortSignal): Promise<string | Reply> {
  try {
    const res = await fetch(`${BASE}/models`, { headers: headers(apiKey), signal });
    if (!res.ok) return errorOf(res);
    const { data } = (await res.json()) as { data: OpenAIModel[] };
    return pickOpenAI(data) ?? { kind: 'failed', message: ERRORS.noModel };
  } catch (error) {
    return thrown(error, signal);
  }
}

export async function streamOpenAI({ apiKey, model, messages, signal, onText }: Request): Promise<Reply> {
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify({ model, messages: toChat(messages), max_completion_tokens: MAX_TOKENS, stream: true }),
      signal,
    });
    if (!res.ok || !res.body) return errorOf(res);

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    let pending = '';
    let finish: string | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : '';
        if (!data || data === '[DONE]') continue;
        const choice = (JSON.parse(data) as { choices?: { delta?: { content?: string }; finish_reason?: string | null }[] }).choices?.[0];
        if (choice?.delta?.content) onText((text += choice.delta.content));
        if (choice?.finish_reason) finish = choice.finish_reason;
      }
    }
    if (finish === 'content_filter') return { kind: 'failed', message: ERRORS.refused };
    if (finish === 'length') return { kind: 'failed', message: ERRORS.truncated };
    return { kind: 'done', text };
  } catch (error) {
    return thrown(error, signal);
  }
}

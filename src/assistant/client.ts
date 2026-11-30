import Anthropic from '@anthropic-ai/sdk';
import { EFFORT, FALLBACKS, FALLBACK_BETA, MAX_TOKENS } from './config';
import { pickAnthropic, providerOf } from './models';
import { detectOpenAI, streamOpenAI } from './openai';
import { ERRORS } from './strings';
import { SYSTEM } from './prompt';

// `gone` means the model is no longer served, so the caller detects a new one and retries.
export type Reply = { kind: 'done'; text: string } | { kind: 'aborted' } | { kind: 'gone' } | { kind: 'failed'; message: string };

export interface Request {
  apiKey: string;
  model: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  signal: AbortSignal;
  onText(text: string): void;
}

const HOST = 'api.anthropic.com';
// Server-side fallbacks exist for the Opus and Sonnet tiers only.
const HAS_FALLBACKS = /opus|sonnet/;

const anthropic = (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

const textOf = (message: Anthropic.Beta.BetaMessage) =>
  message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');

function refusal(details: Anthropic.Beta.BetaRefusalStopDetails | null): string {
  const explanation = details?.explanation?.trim();
  return explanation ? `${ERRORS.refused} ${explanation}` : ERRORS.refused;
}

function failure(error: unknown, signal: AbortSignal): Reply {
  if (signal.aborted || error instanceof Anthropic.APIUserAbortError) return { kind: 'aborted' };
  if (error instanceof Anthropic.AuthenticationError) return { kind: 'failed', message: ERRORS.auth };
  if (error instanceof Anthropic.PermissionDeniedError) return { kind: 'failed', message: ERRORS.permission };
  if (error instanceof Anthropic.NotFoundError) return { kind: 'gone' };
  if (error instanceof Anthropic.RateLimitError) return { kind: 'failed', message: ERRORS.rateLimit };
  if (error instanceof Anthropic.BadRequestError) return { kind: 'failed', message: ERRORS.badRequest(error.message) };
  if (error instanceof Anthropic.APIConnectionError) return { kind: 'failed', message: ERRORS.connection(HOST) };
  if (error instanceof Anthropic.APIError) return { kind: 'failed', message: ERRORS.api(error.status, error.message) };
  return { kind: 'failed', message: error instanceof Error ? error.message : ERRORS.unknown };
}

async function detectAnthropic(apiKey: string, signal: AbortSignal): Promise<string | Reply> {
  try {
    const page = await anthropic(apiKey).models.list({ limit: 100 }, { signal });
    return pickAnthropic(page.data.map((m) => m.id)) ?? { kind: 'failed', message: ERRORS.noModel };
  } catch (error) {
    return failure(error, signal);
  }
}

async function streamAnthropic({ apiKey, model, messages, signal, onText }: Request): Promise<Reply> {
  try {
    const stream = anthropic(apiKey).beta.messages.stream(
      {
        model,
        max_tokens: MAX_TOKENS,
        output_config: { effort: EFFORT },
        system: SYSTEM,
        messages,
        ...(HAS_FALLBACKS.test(model) ? { betas: [FALLBACK_BETA], fallbacks: FALLBACKS } : {}),
      },
      { signal },
    );
    stream.on('text', (_delta, snapshot) => onText(snapshot));
    const message = await stream.finalMessage();
    if (message.stop_reason === 'refusal') return { kind: 'failed', message: refusal(message.stop_details) };
    if (message.stop_reason === 'max_tokens') return { kind: 'failed', message: ERRORS.truncated };
    return { kind: 'done', text: textOf(message) };
  } catch (error) {
    return failure(error, signal);
  }
}

// Asks the key's provider which models it may use and picks the balanced tier.
// Returns the model id, or the Reply explaining why none was found.
export const detectModel = (apiKey: string, signal: AbortSignal): Promise<string | Reply> =>
  providerOf(apiKey) === 'anthropic' ? detectAnthropic(apiKey, signal) : detectOpenAI(apiKey, signal);

export const streamReply = (request: Request): Promise<Reply> =>
  providerOf(request.apiKey) === 'anthropic' ? streamAnthropic(request) : streamOpenAI(request);

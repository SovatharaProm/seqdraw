import { EFFORTS, readCount, readOneOf, readText, type Effort } from './env';

const env = import.meta.env;

export const MAX_TOKENS = readCount(env, 'AI_MAX_TOKENS');
export const EFFORT: Effort = readOneOf(env, 'AI_EFFORT', EFFORTS);
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const FALLBACKS = 'default';

export const HISTORY_TURNS = readCount(env, 'AI_HISTORY_TURNS');
export const PROMPT_ROWS = readCount(env, 'AI_PROMPT_ROWS');
export const PROMPT_MAX_HEIGHT = readCount(env, 'AI_PROMPT_MAX_HEIGHT');
export const SCROLL_SLACK = readCount(env, 'AI_SCROLL_SLACK');
export const KEY_HEAD = readCount(env, 'AI_KEY_HEAD');
export const KEY_TAIL = readCount(env, 'AI_KEY_TAIL');
export const KEYS_URL = readText(env, 'AI_KEYS_URL');
export const REVEAL_FRAMES = readCount(env, 'AI_REVEAL_FRAMES');
export const MAX_PICTURES = readCount(env, 'AI_MAX_PICTURES');
export const PICTURE_MAX_EDGE = readCount(env, 'AI_PICTURE_MAX_EDGE');
export const DIFF_CONTEXT = readCount(env, 'AI_DIFF_CONTEXT');

export const maskKey = (key: string) =>
  key.length > KEY_HEAD + KEY_TAIL ? `${key.slice(0, KEY_HEAD)}…${key.slice(-KEY_TAIL)}` : '…';

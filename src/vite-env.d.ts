/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly AI_MAX_TOKENS: string;
  readonly AI_EFFORT: string;
  readonly AI_HISTORY_TURNS: string;
  readonly AI_KEYS_URL: string;
  readonly AI_REVEAL_FRAMES: string;
  readonly AI_MAX_PICTURES: string;
  readonly AI_PICTURE_MAX_EDGE: string;
  readonly AI_DIFF_CONTEXT: string;
  readonly AI_PROMPT_ROWS: string;
  readonly AI_PROMPT_MAX_HEIGHT: string;
  readonly AI_SCROLL_SLACK: string;
  readonly AI_KEY_HEAD: string;
  readonly AI_KEY_TAIL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

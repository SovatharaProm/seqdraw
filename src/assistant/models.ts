export type Provider = 'anthropic' | 'openai';

export const providerOf = (apiKey: string): Provider => (apiKey.startsWith('sk-ant-') ? 'anthropic' : 'openai');

// Anthropic lists models newest first. Take the newest Sonnet, the balanced tier,
// and fall back to the newest model of any family when the key has no Sonnet.
export function pickAnthropic(ids: readonly string[]): string | null {
  return ids.find((id) => id.includes('sonnet')) ?? ids[0] ?? null;
}

export interface OpenAIModel {
  id: string;
  created: number;
}

// The flagship chat model is the bare `gpt-<version>` id. Dated snapshots and
// variants such as mini, nano, pro, audio or realtime carry a suffix.
const FLAGSHIP = /^gpt-(\d+(?:\.\d+)?)$/;
const NOT_CHAT = /audio|realtime|transcribe|tts|image|search|embedding|instruct|codex/;

// OpenAI's list is unordered and mixes chat, embedding, speech and image models.
// Take the highest flagship version, or else the newest chat-looking gpt model.
export function pickOpenAI(models: readonly OpenAIModel[]): string | null {
  const flagship = models
    .flatMap((m) => {
      const match = FLAGSHIP.exec(m.id);
      return match ? [{ id: m.id, version: Number(match[1]) }] : [];
    })
    .sort((a, b) => b.version - a.version)[0];
  if (flagship) return flagship.id;
  const chat = models.filter((m) => m.id.startsWith('gpt-') && !NOT_CHAT.test(m.id)).sort((a, b) => b.created - a.created)[0];
  return chat?.id ?? null;
}

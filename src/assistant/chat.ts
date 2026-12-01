export type PictureType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

export interface Picture {
  type: PictureType;
  data: string;
}

export type ChangeState = 'pending' | 'applied' | 'discarded';

export interface Change {
  page: string;
  before: string;
  after: string;
  state: ChangeState;
}

export type ChatMessage =
  | { id: string; role: 'user'; text: string; pictures: Picture[] }
  | { id: string; role: 'assistant'; text: string; change: Change | null };

let count = 0;

export const nextMessageId = () => `m${++count}`;

export const userTurn = (text: string, pictures: Picture[] = []): ChatMessage => ({ id: nextMessageId(), role: 'user', text, pictures });

export const assistantTurn = (): ChatMessage => ({ id: nextMessageId(), role: 'assistant', text: '', change: null });

export const pictureUrl = ({ type, data }: Picture) => `data:${type};base64,${data}`;

export const withText = (messages: ChatMessage[], id: string, text: string): ChatMessage[] =>
  messages.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, text } : m));

export const withChange = (messages: ChatMessage[], id: string, change: Change | null): ChatMessage[] =>
  messages.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, change } : m));

export const changeOf = (messages: ChatMessage[], id: string): Change | null => {
  const m = messages.find((x) => x.id === id);
  return m?.role === 'assistant' ? m.change : null;
};

export const withoutBlank = (messages: ChatMessage[], id: string): ChatMessage[] =>
  messages.filter((m) => m.id !== id || m.text.trim() !== '');

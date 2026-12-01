export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Effort = (typeof EFFORTS)[number];

type Env = Record<string, string | boolean | undefined>;

export function readText(env: Env, name: string): string {
  const value = env[name];
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.`);
  return value.trim();
}

export function readCount(env: Env, name: string): number {
  const value = Number(readText(env, name));
  if (!Number.isInteger(value) || value <= 0) throw new Error(`Environment variable ${name} must be a positive integer.`);
  return value;
}

export function readOneOf<T extends string>(env: Env, name: string, allowed: readonly T[]): T {
  const value = readText(env, name);
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`Environment variable ${name} must be one of: ${allowed.join(', ')}.`);
  return value as T;
}

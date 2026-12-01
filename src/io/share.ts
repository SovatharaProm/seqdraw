import type { Project } from '../state/pages';
import { fromProjectJson, toProjectJson } from './project';

const PARAM = 'p';
const HASH = new RegExp(`^#${PARAM}=([A-Za-z0-9_-]+)$`);
export const SHARE_SAFE_LENGTH = 8000;

const toBase64Url = (bytes: Uint8Array) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const pipe = async (bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());

export async function shareLink(project: Project, base: string): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(toProjectJson(project, false)), new CompressionStream('deflate-raw'));
  const url = new URL(base);
  url.hash = `${PARAM}=${toBase64Url(packed)}`;
  return url.toString();
}

export const isShareHash = (hash: string) => HASH.test(hash);

export async function readShareHash(hash: string): Promise<Project | null> {
  const m = hash.match(HASH);
  if (!m) return null;
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(m[1]), new DecompressionStream('deflate-raw')));
    return fromProjectJson(json);
  } catch {
    return null;
  }
}

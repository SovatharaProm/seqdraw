import type { Picture, PictureType } from './chat';
import { PICTURE_MAX_EDGE } from './config';
import { ERRORS } from './strings';

const TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] satisfies PictureType[];
const API_MAX_BYTES = 3_750_000;
const JPEG_QUALITY = 0.9;

export const isPictureType = (type: string): type is PictureType => TYPES.includes(type);

const base64Of = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function shrink(file: File, type: PictureType): Promise<{ blob: Blob; type: PictureType }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PICTURE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= API_MAX_BYTES) return { blob: file, type };
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out: PictureType = type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, out, JPEG_QUALITY));
  if (!blob) throw new Error(ERRORS.pictureRead(file.name));
  return { blob, type: out };
}

export async function readPicture(file: File): Promise<Picture> {
  if (!isPictureType(file.type)) throw new Error(ERRORS.pictureType(file.name));
  try {
    const { blob, type } = await shrink(file, file.type);
    return { type, data: await base64Of(blob) };
  } catch {
    throw new Error(ERRORS.pictureRead(file.name));
  }
}

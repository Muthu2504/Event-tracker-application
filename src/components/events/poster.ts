import type { PosterResult } from '@/lib/server/poster-reader';

const LONGEST = 1600;
const MAX_BYTES = 900_000; // a server action takes 1 MB

/** A smaller JPEG copy, which also leaves behind where and when a photo was taken. Null when it cannot be opened. */
export async function shrink(file: Blob): Promise<Blob | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  try {
    for (const [longest, quality] of [[LONGEST, 0.85], [LONGEST, 0.65], [1100, 0.65]]) {
      const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const draw = canvas.getContext('2d');
      if (!draw) return null;
      draw.fillStyle = '#fff'; // clear parts of a PNG would turn black
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    return null;
  } finally {
    picture.close();
  }
}

/** Posters already read since the page was opened, so choosing one again costs nothing. */
const read = new Map<string, PosterResult>();
const keyOf = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;
export const readBefore = (file: File) => read.get(keyOf(file));
export const remember = (file: File, result: PosterResult) => { if (result.ok) read.set(keyOf(file), result); };

import { uniqueFileName } from './archive.ts';
import { fileMediaType } from './domain.ts';
import type { Photo } from './domain.ts';

// An app-side memory budget, not a promise about any OS share target.
const SHARE_BYTES = 50 * 1024 * 1024;
const SHARE_COUNT = 10;

export function shareGroups(photos: Photo[]): Photo[][] {
  const groups: Photo[][] = [];
  let bytes = 0;
  for (const photo of photos) {
    const group = groups.at(-1);
    if (!group || group.length >= SHARE_COUNT || bytes + photo.size > SHARE_BYTES) {
      groups.push([photo]);
      bytes = photo.size;
    } else {
      group.push(photo);
      bytes += photo.size;
    }
  }
  return groups;
}

export function shareablePhoto(photo: Photo): boolean {
  return photo.size > 0 && photo.size <= SHARE_BYTES && !!fileMediaType(photo);
}

export async function prepareFiles(
  batch: Photo[], read: (photo: Photo) => Promise<Blob>,
  current: () => boolean, progress: (count: number) => void,
): Promise<File[]> {
  if (shareGroups(batch).length !== 1 || !batch.every(shareablePhoto)) throw new Error('공유 형식 오류');
  const files: File[] = [];
  const names = new Set<string>();
  for (const photo of batch) {
    if (!current()) return [];
    const blob = await read(photo);
    if (!current()) return [];
    if (blob.size !== photo.size) throw new Error('사진 목록 변경');
    files.push(new File([blob], uniqueFileName(photo.name, names), { type: fileMediaType(photo) }));
    progress(files.length);
  }
  return files;
}

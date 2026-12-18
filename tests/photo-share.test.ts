import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareFiles, shareGroups, shareablePhoto } from '../apps/web/src/photoShare.ts';
import type { Photo } from '../apps/web/src/domain.ts';

const photo = (id: number, size = 1): Photo => ({
  id: String(id), size, name: 'IMG.JPG', type: 'image/jpeg', createdAt: 0, hash: String(id),
  contributors: [], requestedBy: [], receivedBy: [],
});

test('share preparation bounds count and bytes while preserving order', () => {
  const photos = Array.from({ length: 21 }, (_, i) => photo(i));
  const parts = shareGroups(photos);
  assert.deepEqual(parts.map(group => group.length), [10, 10, 1]);
  assert.deepEqual(parts.flat(), photos);
  const large = [20, 20, 10, 1].map((mb, i) => photo(i, mb * 1024 ** 2));
  assert.deepEqual(shareGroups(large).map(group => group.length), [3, 1]);
  assert.equal(shareablePhoto(photo(1, 51 * 1024 ** 2)), false);
  assert.equal(shareablePhoto({ ...photo(1), name: 'fake.html' }), false);
});

test('same-name originals keep distinct names, media types and bytes without transcoding', async () => {
  const progress: number[] = [];
  const files = await prepareFiles([photo(1), photo(2), { ...photo(3), type: '', name: 'camera.MOV' }],
    async item => new Blob([item.id]), () => true, n => progress.push(n));
  assert.deepEqual(files.map(file => file.name), ['IMG.JPG', 'IMG (2).JPG', 'camera.MOV']);
  assert.deepEqual(files.map(file => file.type), ['image/jpeg', 'image/jpeg', 'video/quicktime']);
  assert.deepEqual(await Promise.all(files.map(file => file.text())), ['1', '2', '3']);
  assert.deepEqual(progress, [1, 2, 3]);
});

test('stale or cancelled reads release the partial batch and never fetch the remaining files', async () => {
  let reads = 0;
  const files = await prepareFiles([photo(1), photo(2)], async () => { reads++; return new Blob(['1']); },
    () => !reads, () => assert.fail('cannot report cancelled data'));
  assert.equal(reads, 1);
  assert.deepEqual(files, []);
  await assert.rejects(prepareFiles([photo(1)], async () => new Blob(), () => true, () => {}), /사진 목록 변경/);
});

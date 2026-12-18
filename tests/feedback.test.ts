import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visibleError } from '../apps/web/src/feedback.ts';

test('visible feedback never echoes arbitrary messages, filenames or diagnostics', () => {
  assert.equal(visibleError(''), '');
  const fallback = visibleError('unknown');
  assert.equal(visibleError('비공개 여행 사진.jpg (request token=abc123)'), fallback);
  assert.equal(visibleError('서버 작업을 완료하지 못했어요. (internal path /photo/123)'), fallback);
  assert.equal(visibleError('이 작업을 할 권한이 없어요. (private details)'), '이 작업을 할 권한이 없어요.');
});

test('upload feedback distinguishes local and shared limits without a filename', () => {
  for (const size of [16, 20, 50]) {
    const result = visibleError(`private.jpg: 파일당 최대 ${size}MB까지 올릴 수 있어요.`);
    assert.ok(result.includes(`${size}MB`));
    assert.doesNotMatch(result, /private/);
  }
  assert.match(visibleError('여행.jpeg: 비어 있는 파일입니다.'), /^빈 파일/);
  assert.match(visibleError('서버 작업을 완료하지 못했어요. (matching photo is in trash)'), /복원/);
});

test('partial transfers retain actionable capacity or connection feedback', () => {
  const prefix = '2장 추가 · 중복 1장 처리 후 중단됐어요. 새로고침해 결과를 확인해 주세요. ';
  assert.match(visibleError(prefix + '서버 작업을 완료하지 못했어요. (album storage limit reached)'), /보관함의 파일 수/);
  assert.match(visibleError(prefix + '서버 작업을 완료하지 못했어요. (storage capacity reached)'), /공유 저장 공간/);
  assert.match(visibleError(prefix + '서버에 연결하지 못했어요. 네트워크와 서버 상태를 확인해 주세요.'), /네트워크/);
  assert.match(visibleError(prefix + 'internal failure'), /남은 파일/);
  assert.match(visibleError('QuotaExceededError'), /기기 저장 공간/);
});

test('sign-in, invitation and approval-adjacent errors give specific next steps', () => {
  assert.match(visibleError('패스키 확인이 취소됐어요.'), /패스키 확인을 취소/);
  assert.match(visibleError('Google 로그인 실패'), /Google 로그인/);
  assert.match(visibleError('로그인 확인이 필요해요. 다시 연결해 주세요.'), /다시 로그인/);
  assert.match(visibleError('초대가 만료됐어요. 새 초대를 받아 주세요.'), /새 초대 링크/);
  assert.match(visibleError('서버 작업을 완료하지 못했어요. (member limit reached)'), /참여 인원/);
});

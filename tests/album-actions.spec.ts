import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const albumId = '10000000-0000-4000-8000-000000000001';
const userId = '10000000-0000-4000-8000-000000000002';
const friendId = '10000000-0000-4000-8000-000000000003';
const token = 'a'.repeat(43);

const week = 7 * 86_400_000;
const createdAt = Date.parse('2026-12-17T03:00:00Z');

async function sharedAlbum(page: Page, { owner = true, title = '친구들과 함께한 제주 여행', timed = false } = {}) {
  const model = { inviteCalls: 0, nickname: '여행 주인', liveToken: '' };
  const album = {
    id: albumId, title, ownerId: owner ? userId : friendId, createdAt: timed ? createdAt : 1,
    expiresAt: timed ? createdAt + week : undefined, extendedAt: null as number | null,
  };
  await page.addInitScript(() => {
    Reflect.set(window, 'sharedInvites', []);
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: ShareData) => {
      (Reflect.get(window, 'sharedInvites') as ShareData[]).push(data);
    } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value: string) => { Reflect.set(window, 'copiedInvite', value); } } });
  });
  await page.route('**/auth/**', route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/token')
    ? { access_token: 'synthetic-actions-token', expires_in: 600, user_id: userId }
    : { challenge: 'synthetic-actions-challenge' } }));
  await page.route('**/op/phogaem-*/v1*', async route => {
    const operation = new URL(route.request().url()).pathname.split('/')[2];
    if (operation === 'phogaem-albums') return route.fulfill({ json: { userId, albums: [album] } });
    if (operation === 'phogaem-album-get') return route.fulfill({ json: {
      album, members: [{ id: userId, name: model.nickname, nickname: model.nickname, color: '#c5d6c4' }, { id: friendId, name: '여행 친구', nickname: '여행 친구', color: '#d8c6b5' }], photos: [],
    } });
    if (operation === 'phogaem-similar-get') return route.fulfill({ json: { groups: [], pending: 0, failed: 0, analyzed: 0 } });
    if (operation === 'phogaem-invite-create') {
      model.inviteCalls += 1;
      model.liveToken = String.fromCharCode(96 + model.inviteCalls).repeat(43);
      expect(route.request().postDataJSON()).toEqual({ albumId });
      return route.fulfill({ json: { token: model.liveToken, expiresAt: Date.now() + 86_400_000 } });
    }
    if (operation === 'phogaem-member-name-set') {
      model.nickname = route.request().postDataJSON().nickname;
      return route.fulfill({ json: { ok: true } });
    }
    throw new Error(`Unexpected synthetic album action ${operation}`);
  });
  await page.goto('./');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: '기기 계정으로 계속', exact: true }).click();
  return { model, album, open: () => page.getByRole('button', { name: title, exact: false }).click() };
}

const manager = (page: Page) => page.getByRole('dialog', { name: '공유보관함 관리', exact: true });
const close = (page: Page) => page.getByRole('button', { name: '공유보관함 관리 닫기', exact: true }).click();

test('creating, joining, album settings and account settings expose only their own controls', async ({ page }) => {
  const fixture = await sharedAlbum(page);
  await page.getByRole('button', { name: '새 보관함', exact: true }).click();
  await expect(manager(page).getByLabel('보관함 이름', { exact: true })).toBeVisible();
  await expect(manager(page)).toContainText('생성일부터 7일간 보관');
  await expect(manager(page)).toContainText('자동 삭제');
  await expect(manager(page).getByLabel('초대 코드', { exact: true })).toHaveCount(0);
  await expect(manager(page).getByRole('button', { name: '패스키 등록', exact: true })).toHaveCount(0);
  await close(page);
  await page.getByRole('button', { name: '초대 참여', exact: true }).click();
  await expect(manager(page).getByLabel('초대 코드', { exact: true })).toBeVisible();
  await expect(manager(page).getByLabel('보관함 이름', { exact: true })).toHaveCount(0);
  await close(page);
  await fixture.open();
  await page.getByRole('button', { name: '보관함 설정', exact: true }).click();
  await expect(manager(page).getByLabel('내 닉네임', { exact: true })).toBeVisible();
  await expect(manager(page).getByLabel('보관함 이름', { exact: true })).toHaveCount(0);
  await expect(manager(page).getByLabel('초대 코드', { exact: true })).toHaveCount(0);
  await expect(manager(page).getByRole('button', { name: '패스키 등록', exact: true })).toHaveCount(0);
  await manager(page).getByLabel('내 닉네임', { exact: true }).fill('새 닉네임');
  await manager(page).getByRole('button', { name: '저장', exact: true }).click();
  await expect.poll(() => fixture.model.nickname).toBe('새 닉네임');
  if (await manager(page).isVisible()) await close(page);
  await page.getByRole('button', { name: '계정', exact: true }).click();
  await expect(manager(page).getByRole('button', { name: '패스키 등록', exact: true })).toBeVisible();
  await expect(manager(page).getByLabel('내 닉네임', { exact: true })).toHaveCount(0);
  await expect(manager(page).getByLabel('보관함 이름', { exact: true })).toHaveCount(0);
  await expect(page.locator('p:visible,[title]')).toHaveCount(0);
});

test('inviting uses a dedicated share surface and reuses the still-valid link', async ({ page }) => {
  const fixture = await sharedAlbum(page); await fixture.open();
  await page.getByRole('button', { name: '친구 초대', exact: true }).click();
  const link = await manager(page).getByLabel('초대 링크', { exact: true }).inputValue();
  expect(new URL(link).pathname).toBe('/op/phogaem-invite-preview/v1');
  expect(new URL(link).searchParams.get('token')).toBe(token);
  await expect(manager(page).getByLabel('보관함 이름', { exact: true })).toHaveCount(0);
  await expect(manager(page).getByLabel('초대 코드', { exact: true })).toHaveCount(0);
  await manager(page).getByRole('button', { name: '공유하기', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'sharedInvites'))).toEqual([{ title: `포갬 - ${fixture.album.title}`, url: link }]);
  await manager(page).getByRole('button', { name: '초대 링크 복사', exact: true }).click();
  expect(await page.evaluate(() => Reflect.get(window, 'copiedInvite'))).toBe(link);
  await close(page);
  await page.getByRole('button', { name: '친구 초대', exact: true }).click();
  expect(await manager(page).getByLabel('초대 링크', { exact: true }).inputValue()).toBe(link);
  expect(fixture.model.inviteCalls).toBe(1);
});

test('an owner can replace a cached invitation after another device reissues it', async ({ page }) => {
  const fixture = await sharedAlbum(page); await fixture.open();
  await page.getByRole('button', { name: '친구 초대', exact: true }).click();
  const original = await manager(page).getByLabel('초대 링크', { exact: true }).inputValue();
  await close(page);
  fixture.model.liveToken = 'z'.repeat(43); // Another device invalidated this browser's cached capability.
  await page.getByRole('button', { name: '친구 초대', exact: true }).click();
  await expect(manager(page).getByLabel('초대 링크', { exact: true })).toHaveValue(original);
  expect(fixture.model.inviteCalls).toBe(1);
  expect(new URL(original).searchParams.get('token')).not.toBe(fixture.model.liveToken);
  await manager(page).getByRole('button', { name: '링크 재발급', exact: true }).click();
  await expect(manager(page).getByLabel('초대 링크', { exact: true })).not.toHaveValue(original);
  expect(fixture.model.inviteCalls).toBe(2);
  const replacement = await manager(page).getByLabel('초대 링크', { exact: true }).inputValue();
  expect(new URL(replacement).searchParams.get('token')).toBe(fixture.model.liveToken);
  await manager(page).getByRole('button', { name: '초대 링크 복사', exact: true }).click();
  expect(await page.evaluate(() => Reflect.get(window, 'copiedInvite'))).toBe(replacement);
});

test('a known nonowner has settings and library navigation without an unusable invitation action', async ({ page }) => {
  const fixture = await sharedAlbum(page, { owner: false }); await fixture.open();
  await expect(page.getByRole('button', { name: '친구 초대', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '보관함 설정', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '보관함 목록', exact: true }).click();
  await expect(page.getByRole('region', { name: '여행 보관함 목록', exact: true })).toBeVisible();
  expect(fixture.model.inviteCalls).toBe(0);
});

for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]] as const) {
  test(`${name} album actions have touch-sized controls and no overflow or guidance`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const fixture = await sharedAlbum(page, { title: '친구들과 함께한 아주아주 긴 이름의 제주도 여름 여행 보관함' }); await fixture.open();
    const names = ['보관함 목록', '친구 초대', '보관함 설정', '비교', '새로고침'];
    for (const name of names) {
      const box = await page.getByRole('button', { name, exact: true }).boundingBox();
      expect(box, name).not.toBeNull();
      expect(box!.width, name).toBeGreaterThanOrEqual(44);
      expect(box!.height, name).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('p:visible,[title]')).toHaveCount(0);
    await mkdir('.local/ui-toolbar', { recursive: true });
    await page.screenshot({ path: `.local/ui-toolbar/after-${name}.png`, fullPage: true });
    await page.getByRole('button', { name: '친구 초대', exact: true }).click();
    await expect(manager(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `.local/ui-toolbar/after-invite-${name}.png`, fullPage: true });
  });
}

test('logout clears the account surface, survives reload and explicit login reuses the device identity', async ({ page }) => {
  const keys: unknown[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/auth/token') keys.push(request.postDataJSON().public_key);
  });
  const fixture = await sharedAlbum(page); await fixture.open();
  await page.getByRole('button', { name: '계정', exact: true }).click();
  await expect(manager(page).locator('code')).toHaveText(userId);
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByRole('region', { name: '로그인', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: fixture.album.title, exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '계정', exact: true })).toHaveCount(0);
  expect(keys).toHaveLength(1);
  const requests: string[] = [];
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/auth/')) requests.push(request.url()); });
  await page.reload();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('region', { name: '로그인', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: '기기 계정으로 계속', exact: true }).click();
  await expect(page.getByRole('region', { name: '여행 보관함 목록', exact: true })).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toEqual(keys[0]);
  await fixture.open();
  await expect(page.getByRole('heading', { name: fixture.album.title, exact: true })).toBeVisible();
});

test('logout from another tab clears protected screens and rejects a late album refresh', async ({ page, context }) => {
  const fixture = await sharedAlbum(page); await fixture.open();
  let release!: () => void;
  let started = false;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/op/phogaem-album-get/v1*', async route => {
    started = true; await held;
    await route.fulfill({ json: { album: fixture.album, members: [{ id: userId, name: '나', nickname: '나', color: '#c5d6c4' }], photos: [] } });
  });
  const sibling = await context.newPage();
  try {
    await sibling.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Synthetic logout tab</title>' }));
    await sibling.goto('./');
    await page.getByRole('button', { name: '새로고침', exact: true }).click();
    await expect.poll(() => started).toBe(true);
    await sibling.evaluate(() => localStorage.setItem('phogaem:/phogaem/:signed-out', 'true'));
    await expect(page.getByRole('region', { name: '로그인', exact: true })).toBeVisible();
    release();
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByRole('heading', { name: fixture.album.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '계정', exact: true })).toHaveCount(0);
    await expect(page.getByRole('group', { name: '작업 실패', exact: true })).toHaveCount(0);
  } finally { release(); await sibling.close(); }
});

const retention = (page: Page) => page.getByRole('region', { name: '보관 기간', exact: true });
const extend = (page: Page) => page.getByRole('button', { name: '7일 무료 연장', exact: true });

test('legacy shared albums retain access without a deadline or extension action', async ({ page }) => {
  const fixture = await sharedAlbum(page);
  const card = page.getByRole('button', { name: fixture.album.title });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText(/만료|D-\d/);
  await fixture.open();
  await expect(page.getByRole('heading', { name: fixture.album.title })).toBeVisible();
  await expect(retention(page)).toHaveCount(0);
  await expect(extend(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '올리기', exact: true }).first()).toBeEnabled();
});

test('only one extension is offered and the new server deadline appears in the album and list', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.setFixedTime(new Date(createdAt + 2 * 86_400_000));
  const fixture = await sharedAlbum(page, { timed: true });
  const card = page.getByRole('button', { name: fixture.album.title });
  const deadline = new Date(createdAt + 2 * week).toISOString();
  await expect(card).toContainText('D-5');
  await fixture.open();
  await expect(retention(page)).toContainText('D-5');
  await expect(retention(page).locator('time')).toHaveAttribute('datetime', new Date(createdAt + week).toISOString());
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  let calls = 0;
  await page.route('**/op/phogaem-album-extend/v1*', route => {
    calls++;
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ albumId });
    fixture.album.extendedAt = createdAt + 2 * 86_400_000;
    fixture.album.expiresAt = createdAt + 2 * week;
    return route.fulfill({ json: { album: fixture.album } });
  });
  await extend(page).click();
  await expect(retention(page)).toContainText('연장 완료');
  await expect(retention(page)).toContainText('D-12');
  await expect(retention(page).locator('time')).toHaveAttribute('datetime', deadline);
  await expect(extend(page)).toHaveCount(0);
  await page.getByRole('button', { name: '보관함 목록', exact: true }).click();
  await expect(card).toContainText('D-12');
  await expect(card.locator(`time[datetime="${deadline}"]`)).toBeVisible();
  await fixture.open();
  await expect(retention(page)).toContainText('연장 완료');
  await expect(extend(page)).toHaveCount(0);
  expect(calls).toBe(1);
});

test('participants see the deadline but cannot extend the album', async ({ page }) => {
  await page.clock.setFixedTime(new Date(createdAt));
  const fixture = await sharedAlbum(page, { timed: true, owner: false });
  await fixture.open();
  await expect(retention(page)).toContainText('D-7');
  await expect(extend(page)).toHaveCount(0);
});

test('a failed extension leaves the original deadline and free extension available', async ({ page }) => {
  await page.clock.setFixedTime(new Date(createdAt));
  const fixture = await sharedAlbum(page, { timed: true });
  await fixture.open();
  await page.route('**/op/phogaem-album-extend/v1*', route => route.fulfill({ status: 503, json: { error: 'synthetic failure' } }));
  await extend(page).click();
  await expect(page.getByRole('group', { name: '작업 실패' })).toBeVisible();
  await expect(retention(page)).toContainText('D-7');
  await expect(retention(page)).not.toContainText('연장 완료');
  await expect(extend(page)).toBeEnabled();
});

test('a concurrent extension refreshes the deadline instead of offering another week', async ({ page }) => {
  await page.clock.setFixedTime(new Date(createdAt));
  const fixture = await sharedAlbum(page, { timed: true });
  await fixture.open();
  await page.route('**/op/phogaem-album-extend/v1*', route => {
    fixture.album.extendedAt = createdAt;
    fixture.album.expiresAt = createdAt + 2 * week;
    return route.fulfill({ status: 409, json: { error: 'album already extended' } });
  });
  await extend(page).click();
  await expect(retention(page)).toContainText('D-14');
  await expect(extend(page)).toHaveCount(0);
});

test('an open album closes at its deadline and cannot be reopened from the stale list', async ({ page }) => {
  await page.clock.install({ time: new Date(createdAt + week - 60_000) });
  const fixture = await sharedAlbum(page, { timed: true });
  await fixture.open();
  await expect(retention(page)).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect(page.getByRole('region', { name: '여행 보관함 목록' })).toBeVisible();
  await expect(page.getByRole('heading', { name: fixture.album.title })).toHaveCount(0);
  await expect(page.getByRole('button', { name: fixture.album.title })).toHaveCount(0);
  await expect(page.getByText(/보관 기간이 끝났어요/)).toBeVisible();
});

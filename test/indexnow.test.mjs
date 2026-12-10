import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlsToSubmit } from '../scripts/indexnow.mjs';

const map = (...u) => `<urlset>${u.map((x) => `<url><loc>https://x.com/${x}</loc></url>`).join('')}</urlset>`;

test('IndexNow: 새로 생긴 주소와 매일 바뀌는 페이지만 알린다', () => {
  const old = map('', 'weekend/', 'events/a/', 'region/seoul/');
  const now = map('', 'weekend/', 'events/a/', 'events/b/', 'region/seoul/', 'region/busan/');
  assert.deepEqual(urlsToSubmit(old, now, 'https://x.com'), ['https://x.com/', 'https://x.com/weekend/', 'https://x.com/events/b/', 'https://x.com/region/busan/']);
});

test('IndexNow: 예전 사이트맵이 없으면 상세 페이지는 빼고 목록 페이지만', () => {
  const now = map('', 'events/a/', 'region/seoul/');
  assert.deepEqual(urlsToSubmit('', now, 'https://x.com'), ['https://x.com/', 'https://x.com/region/seoul/']);
});

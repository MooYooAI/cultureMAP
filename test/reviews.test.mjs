import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handle, resetSchemaCache, sniffImage, hashPassword, checkPassword } from '../server/reviews.mjs';

// Cloudflare D1·KV와 같은 모양의 가짜(메모리) 저장소
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => {
      // 실제 D1처럼 쿼리 하나에 값은 100개까지
      if (a.length > 100) throw new Error('D1_ERROR: too many SQL variables');
      return stmt(sql, a);
    },
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes) } };
    },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
function fakeKV() {
  const m = new Map();
  return {
    map: m,
    put: async (k, v, o) => void m.set(k, { v, meta: o?.metadata }),
    getWithMetadata: async (k) => ({ value: m.get(k)?.v ?? null, metadata: m.get(k)?.meta ?? null }),
    delete: async (k) => void m.delete(k),
  };
}

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
let env;
beforeEach(() => {
  resetSchemaCache();
  env = { DB: fakeD1(), PHOTOS: fakeKV(), ADMIN_TOKEN: 'admin-secret' };
});

const req = (path, init = {}, ip = '1.1.1.1') =>
  handle(new Request(`https://festanow.com/api/${path}`, { ...init, headers: { 'cf-connecting-ip': ip, ...(init.headers || {}) } }), env);

function form(fields, photos = []) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  for (const p of photos) f.append('photos', new Blob([p]), 'a.jpg');
  return f;
}
const post = (fields, photos, ip) => req('reviews', { method: 'POST', body: form({ event: 'tourapi-1', password: '1234', ...fields }, photos) }, ip);

test('후기를 쓰고 사진과 함께 목록에서 본다', async () => {
  const res = await post({ nickname: '축제러', text: '불꽃놀이가 정말 예뻤어요!', rating: '5' }, [JPG]);
  assert.equal(res.status, 201);
  const { review } = await res.json();
  assert.equal(review.photos.length, 1);
  assert.equal(review.pw_hash, undefined);

  const list = await (await req('reviews?event=tourapi-1')).json();
  assert.equal(list.reviews.length, 1);
  assert.equal(list.reviews[0].nickname, '축제러');
  assert.equal(list.reviews[0].rating, 5);
  assert.equal((await (await req('reviews?event=tourapi-2')).json()).reviews.length, 0);

  const photo = await req(`photos/${review.photos[0]}`);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), JPG);
});

test('잘못된 입력은 막는다', async () => {
  assert.equal((await post({ text: '짧' })).status, 400);
  assert.equal((await post({ text: '좋았어요', password: '12' })).status, 400);
  assert.equal((await post({ text: '좋았어요', rating: '7' })).status, 400);
  assert.equal((await post({ text: '좋았어요' }, [new Uint8Array([60, 115, 118, 103])])).status, 400); // <svg
  assert.equal((await post({ text: '좋았어요' }, [JPG, JPG, JPG, JPG])).status, 400);
  assert.equal((await post({ text: '좋았어요', website: 'spam' })).status, 400);
  assert.equal((await post({ text: 'http://a http://b http://c 광고' })).status, 400);
  assert.equal((await post({ text: '좋았어요', event: '../x' })).status, 400);
});

test('같은 곳에서 너무 자주 쓰면 잠시 막는다', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await post({ text: `후기 ${i}번째` })).status, 201);
  assert.equal((await post({ text: '여섯 번째 후기' })).status, 429);
  assert.equal((await post({ text: '다른 사람 후기' }, [], '2.2.2.2')).status, 201);
});

test('비밀번호나 관리자 토큰으로만 지운다', async () => {
  const { review } = await (await post({ text: '지울 후기입니다' }, [JPG])).json();
  const del = (body, headers = {}) => req(`reviews/${review.id}`, { method: 'DELETE', body: JSON.stringify(body), headers });
  assert.equal((await del({ password: '9999' })).status, 403);
  assert.equal((await del({ password: '1234' })).status, 200);
  assert.equal(env.PHOTOS.map.size, 0);
  assert.equal((await del({ password: '1234' })).status, 404);

  const { review: r2 } = await (await post({ text: '관리자가 지울 후기' })).json();
  assert.equal((await req(`reviews/${r2.id}`, { method: 'DELETE', headers: { 'x-admin-token': 'wrong' } })).status, 403);
  assert.equal((await req(`reviews/${r2.id}`, { method: 'DELETE', headers: { 'x-admin-token': 'admin-secret' } })).status, 200);
});

test('서로 다른 3명이 신고하면 숨긴다(같은 사람 신고는 한 번만)', async () => {
  const { review } = await (await post({ text: '신고될 후기입니다' })).json();
  const report = (ip) => req(`reviews/${review.id}/report`, { method: 'POST' }, ip);
  await report('9.9.9.1');
  await report('9.9.9.1');
  await report('9.9.9.2');
  assert.equal((await (await req('reviews?event=tourapi-1')).json()).reviews.length, 1);
  await report('9.9.9.3');
  assert.equal((await (await req('reviews?event=tourapi-1')).json()).reviews.length, 0);
});

test('Turnstile 비밀 키가 있으면 로봇 확인을 거친다', async () => {
  env.TURNSTILE_SECRET = 's';
  env.fetch = async () => new Response(JSON.stringify({ success: false }));
  assert.equal((await post({ text: '로봇일까요?' })).status, 403);
  env.fetch = async () => new Response(JSON.stringify({ success: true }));
  assert.equal((await post({ text: '사람이에요', 'cf-turnstile-response': 'tok' })).status, 201);
});

test('저장소가 연결되지 않으면 503', async () => {
  env = {};
  assert.equal((await req('reviews?event=tourapi-1')).status, 503);
});

test('그림 형식·비밀번호 확인', async () => {
  assert.equal(sniffImage(JPG.buffer).ext, 'jpg');
  assert.equal(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer).ext, 'png');
  assert.equal(sniffImage(new Uint8Array([1, 2, 3]).buffer), null);
  const h = await hashPassword('abcd');
  assert.ok(await checkPassword('abcd', h));
  assert.ok(!(await checkPassword('abce', h)));
});

test('조회수·좋아요·후기 수를 모아 준다', async () => {
  await post({ text: '첫 후기입니다' });
  await post({ text: '둘째 후기입니다' }, [], '3.3.3.3');
  await req('stats/tourapi-1/view', { method: 'POST' });
  await req('stats/tourapi-1/view', { method: 'POST' });
  await req('stats/tourapi-1/view', { method: 'POST', headers: { 'user-agent': 'Googlebot/2.1' } });
  let r = await (await req('stats/tourapi-1/like', { method: 'POST' })).json();
  assert.deepEqual(r, { liked: true, likes: 1 });
  await req('stats/tourapi-1/like', { method: 'POST' }, '4.4.4.4');
  r = await (await req('stats/tourapi-1/like', { method: 'POST' })).json();
  assert.deepEqual(r, { liked: false, likes: 1 });

  const { stats } = await (await req('stats?ids=tourapi-1,tourapi-2,../bad', {}, '4.4.4.4')).json();
  assert.deepEqual(stats['tourapi-1'], { views: 2, likes: 1, reviews: 2, liked: true });
  assert.deepEqual(stats['tourapi-2'], { views: 0, likes: 0, reviews: 0, liked: false });
  assert.equal(stats['../bad'], undefined);
});

test('좋아요: 원하는 상태를 보내면 여러 번 눌러도 그 상태로 맞춘다', async () => {
  const like = (liked) => req('stats/tourapi-9/like', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ liked }) });
  assert.deepEqual(await (await like(true)).json(), { liked: true, likes: 1 });
  // 목록 화면이 오래돼 빈 하트로 보이는 상태에서 다시 눌러도 취소되지 않는다
  assert.deepEqual(await (await like(true)).json(), { liked: true, likes: 1 });
  assert.deepEqual(await (await like(false)).json(), { liked: false, likes: 0 });
  assert.deepEqual(await (await like(false)).json(), { liked: false, likes: 0 });
});

test('좋아요는 브라우저 표시(x-fn-uid)마다 한 번: 같은 IP라도 브라우저가 다르면 따로, IP가 바뀌어도 같은 브라우저면 그대로', async () => {
  const A = 'a'.repeat(32), B = 'b'.repeat(32);
  const like = (uid, ip) => req('stats/tourapi-7/like', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fn-uid': uid }, body: JSON.stringify({ liked: true }) }, ip);
  await like(A, '5.5.5.5');
  assert.deepEqual(await (await like(B, '5.5.5.5')).json(), { liked: true, likes: 2 });
  assert.deepEqual(await (await like(A, '6.6.6.6')).json(), { liked: true, likes: 2 });
  const { stats } = await (await req('stats?ids=tourapi-7', { headers: { 'x-fn-uid': A } }, '7.7.7.7')).json();
  assert.equal(stats['tourapi-7'].liked, true);
});

test('한 번에 많은 id를 보내도 D1 값 개수 한도(100)를 넘지 않는다', async () => {
  const ids = Array.from({ length: 120 }, (_, i) => `tourapi-${i}`).join(',');
  const res = await req(`stats?ids=${ids}`);
  assert.equal(res.status, 200);
  assert.equal(Object.keys((await res.json()).stats).length, 50);
});

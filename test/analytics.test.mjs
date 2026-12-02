import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from './helpers/d1.mjs';
import {
  recordPageview, getStats, resetSchemaCache, deviceOf, browserOf, refHost, cleanPath, kstParts,
  makeSession, checkSession, sessionCookie,
} from '../server/analytics.js';
import { onRequestPost as login, onRequestGet as loginState } from '../functions/api/admin/login.js';
import { onRequestGet as statsApi } from '../functions/api/admin/stats.js';
import { onRequestPost as collect } from '../functions/api/collect.js';

const UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const NOW = Date.parse('2026-12-02T03:00:00Z'); // 한국 시간 12시

function req(ua, ip, extra = {}) {
  const r = new Request('https://festanow.com/api/collect', { method: 'POST', headers: { 'user-agent': ua, 'cf-connecting-ip': ip, ...extra } });
  r.cf = { country: 'KR', region: 'Seoul' };
  return r;
}

test('helpers', () => {
  assert.equal(deviceOf(UA_PHONE), 'mobile');
  assert.equal(deviceOf(UA_PC), 'desktop');
  assert.equal(browserOf(UA_PC), 'Chrome');
  assert.equal(browserOf(UA_PHONE + ' KAKAOTALK 10.0'), '카카오톡');
  assert.equal(refHost('https://m.search.naver.com/search.naver?query=축제', 'festanow.com'), 'search.naver.com');
  assert.equal(refHost('https://www.festanow.com/region/seoul/', 'festanow.com'), '');
  assert.equal(refHost('', 'festanow.com'), '');
  assert.equal(cleanPath('/region/seoul/?period=weekend#x'), '/region/seoul/');
  assert.equal(cleanPath('/events/%EA%B0%80/'), '/events/가/');
  assert.deepEqual(kstParts(Date.parse('2026-12-01T15:30:00Z')), { day: '2026-12-02', hour: 0 });
});

test('기록하고 모아 보기', async () => {
  resetSchemaCache();
  const db = fakeD1();
  const rec = (ua, ip, body, now = NOW) => recordPageview({ db, request: req(ua, ip), body, secret: 's', now });
  assert.equal(await rec(UA_PHONE, '1.1.1.1', { p: '/', r: 'https://www.google.com/', n: 1 }), true);
  await rec(UA_PHONE, '1.1.1.1', { p: '/events/a/', r: 'https://festanow.com/' });
  await rec(UA_PC, '2.2.2.2', { p: '/', r: '' });
  await rec(UA_PC, '2.2.2.2', { p: '/', r: '' }, NOW - 86400000); // 어제
  assert.equal(await rec('Googlebot/2.1', '3.3.3.3', { p: '/' }), false);

  const s = await getStats(db, { days: 7, now: NOW });
  assert.equal(s.series.length, 7);
  assert.equal(s.to, '2026-12-02');
  assert.equal(s.totals.views, 4);
  assert.equal(s.totals.visitors, 3); // 날마다 센 방문자의 합: 오늘 2 + 어제 1
  assert.equal(s.totals.today.visitors, 2);
  assert.equal(s.totals.yesterday.views, 1);
  assert.equal(s.totals.newVisitors, 1);
  assert.equal(s.totals.realtime, 2);
  assert.deepEqual(s.pages[0], { key: '/', views: 3, visitors: 3 });
  assert.deepEqual(s.refs.map((r) => r.key), ['google.com']);
  assert.equal(s.regions[0].key, 'Seoul');
  assert.equal(s.hours[12].views, 4);
  assert.deepEqual(s.devices.map((d) => d.key).sort(), ['desktop', 'mobile']);

  const one = await getStats(db, { days: 1, now: NOW });
  assert.equal(one.totals.views, 3);
  assert.equal(one.totals.prevViews, 1);
});

test('로그인 쿠키', async () => {
  const v = await makeSession('pw', NOW);
  const withCookie = (c) => new Request('https://festanow.com/api/admin/stats', { headers: { cookie: `x=1; fn_admin=${c}` } });
  assert.equal(await checkSession(withCookie(v), 'pw', NOW), true);
  assert.equal(await checkSession(withCookie(v), 'other', NOW), false);
  assert.equal(await checkSession(withCookie(v), 'pw', NOW + 8 * 86400000), false);
  assert.equal(await checkSession(withCookie(v.replace(/.$/, 'x')), 'pw', NOW), false);
  assert.match(sessionCookie(v), /HttpOnly; SameSite=Strict/);
});

test('관리자 API: 로그인해야 통계를 준다, 다섯 번 틀리면 잠금', async () => {
  resetSchemaCache();
  const env = { DB: fakeD1(), ADMIN_PASSWORD: 'secret-pw' };
  const post = (password) =>
    login({ request: new Request('https://festanow.com/api/admin/login', { method: 'POST', headers: { 'cf-connecting-ip': '9.9.9.9' }, body: JSON.stringify({ password }) }), env });

  assert.equal((await statsApi({ request: new Request('https://festanow.com/api/admin/stats'), env })).status, 401);
  const ok = await post('secret-pw');
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  const st = await statsApi({ request: new Request('https://festanow.com/api/admin/stats?days=30', { headers: { cookie } }), env });
  assert.equal(st.status, 200);
  assert.equal((await st.json()).series.length, 30);
  const state = await (await loginState({ request: new Request('https://festanow.com/api/admin/login', { headers: { cookie } }), env })).json();
  assert.deepEqual(state, { loggedIn: true, setup: { password: true, db: true } });

  for (let i = 0; i < 5; i++) assert.equal((await post('nope')).status, 401);
  assert.equal((await post('secret-pw')).status, 429);
});

test('설정 전: 비밀번호·DB가 없어도 사이트는 멀쩡', async () => {
  const r = await collect({ request: req(UA_PC, '1.1.1.1'), env: {}, waitUntil: () => {} });
  assert.equal(r.status, 204);
  const l = await login({ request: new Request('https://festanow.com/api/admin/login', { method: 'POST', body: '{}' }), env: {} });
  assert.equal(l.status, 503);
});

test('collect: 기록은 waitUntil로', async () => {
  resetSchemaCache();
  const env = { DB: fakeD1(), ADMIN_PASSWORD: 'x' };
  const jobs = [];
  const request = new Request('https://festanow.com/api/collect', { method: 'POST', headers: { 'user-agent': UA_PC }, body: JSON.stringify({ p: '/x/' }) });
  const r = await collect({ request, env, waitUntil: (p) => jobs.push(p) });
  assert.equal(r.status, 204);
  await Promise.all(jobs);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM pageviews').get().n, 1);
});

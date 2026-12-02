// 방문자 통계: 페이지마다 보내는 작은 기록(/api/collect)을 Cloudflare D1에 쌓고,
// 관리자 화면(/admin/)이 로그인한 뒤 /api/admin/stats 로 모아 본다.
//
// - 쿠키나 개인정보를 남기지 않는다. 방문자는 "IP+브라우저+날짜+비밀값"의 해시로만 구분해서
//   하루가 지나면 같은 사람인지 알 수 없다(그래서 기간 방문자 수는 "날마다 센 방문자의 합"이다).
// - Cloudflare 설정: Pages 프로젝트에 D1 데이터베이스를 변수 이름 DB로 연결하고,
//   환경 변수(비밀) ADMIN_PASSWORD를 넣는다. 표는 처음 기록할 때 저절로 만들어진다.

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS pageviews (
    ts INTEGER NOT NULL,
    day TEXT NOT NULL,
    hour INTEGER NOT NULL,
    path TEXT NOT NULL,
    ref TEXT NOT NULL DEFAULT '',
    visitor TEXT NOT NULL,
    first INTEGER NOT NULL DEFAULT 0,
    country TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    device TEXT NOT NULL DEFAULT '',
    browser TEXT NOT NULL DEFAULT ''
  )`,
  'CREATE INDEX IF NOT EXISTS pageviews_day ON pageviews(day)',
  'CREATE INDEX IF NOT EXISTS pageviews_ts ON pageviews(ts)',
  `CREATE TABLE IF NOT EXISTS login_fail (
    who TEXT NOT NULL,
    ts INTEGER NOT NULL
  )`,
];

let schemaReady = null;
export function ensureSchema(db) {
  // 같은 작업자(isolate) 안에서는 한 번만 확인한다.
  if (!schemaReady) schemaReady = db.batch(SCHEMA.map((s) => db.prepare(s))).catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}
export function resetSchemaCache() {
  schemaReady = null;
}

const KST = 9 * 3600 * 1000;
export function kstParts(ms) {
  const d = new Date(ms + KST);
  return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
}

export const BOT_RE = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch|facebookexternalhit|kakaotalk-scrap|yeti|daum/i;

export function deviceOf(ua) {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function browserOf(ua) {
  if (/kakaotalk/i.test(ua)) return '카카오톡';
  if (/naver\(inapp|whale/i.test(ua)) return /whale/i.test(ua) ? '웨일' : '네이버 앱';
  if (/instagram/i.test(ua)) return '인스타그램';
  if (/samsungbrowser/i.test(ua)) return '삼성 인터넷';
  if (/edg\//i.test(ua)) return 'Edge';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  if (/chrome|crios/i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua)) return 'Safari';
  return '기타';
}

// 들어온 곳은 도메인만 남긴다(검색어·개인 주소가 남지 않게). 같은 사이트 안 이동은 빈 값.
export function refHost(ref, ownHost) {
  try {
    const h = new URL(ref).hostname.replace(/^www\./, '').replace(/^m\./, '');
    return !h || h === String(ownHost || '').replace(/^www\./, '') ? '' : h;
  } catch {
    return '';
  }
}

// 페이지 주소는 경로만, 길이 제한.
export function cleanPath(p) {
  let s = String(p || '/').split(/[?#]/)[0];
  try {
    s = decodeURI(s);
  } catch {}
  if (!s.startsWith('/')) s = '/' + s;
  return s.slice(0, 200);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function visitorId({ ip, ua, day, secret }) {
  return (await sha256Hex(`${secret}|${day}|${ip}|${ua}`)).slice(0, 16);
}

// /api/collect 한 건을 기록한다. 기록하지 않을 요청이면 false.
export async function recordPageview({ db, request, body, secret, now = Date.now() }) {
  const ua = request.headers.get('user-agent') || '';
  if (!ua || BOT_RE.test(ua)) return false;
  const url = new URL(request.url);
  const { day, hour } = kstParts(now);
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
  const cf = request.cf || {};
  await ensureSchema(db);
  await db
    .prepare('INSERT INTO pageviews (ts, day, hour, path, ref, visitor, first, country, region, device, browser) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(
      now,
      day,
      hour,
      cleanPath(body?.p),
      refHost(body?.r, url.hostname),
      await visitorId({ ip, ua, day, secret }),
      body?.n ? 1 : 0,
      String(cf.country || '').slice(0, 2),
      String(cf.region || '').slice(0, 60),
      deviceOf(ua),
      browserOf(ua),
    )
    .run();
  return true;
}

// ---- 관리자 로그인: 비밀번호를 맞히면 서명한 쿠키(7일)를 준다. ----

export const COOKIE = 'fn_admin';
const SESSION_MS = 7 * 24 * 3600 * 1000;

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// 길이·내용에 따라 걸리는 시간이 달라지지 않게 해시끼리 비교한다.
export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha256Hex(String(a)), sha256Hex(String(b))]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

export async function makeSession(password, now = Date.now()) {
  const exp = now + SESSION_MS;
  return `${exp}.${await hmac(password, `admin.${exp}`)}`;
}

export async function checkSession(request, password, now = Date.now()) {
  if (!password) return false;
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!(Number(exp) > now) || !sig) return false;
  return safeEqual(sig, await hmac(password, `admin.${exp}`));
}

export function sessionCookie(value, { secure = true } = {}) {
  const maxAge = value ? Math.floor(SESSION_MS / 1000) : 0;
  return `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

// 비밀번호를 15분 안에 5번 틀리면 그 IP는 15분 동안 막는다.
const FAIL_WINDOW = 15 * 60 * 1000;
const FAIL_LIMIT = 5;

export async function tooManyFails(db, who, now = Date.now()) {
  if (!db) return false;
  await ensureSchema(db);
  await db.prepare('DELETE FROM login_fail WHERE ts < ?').bind(now - FAIL_WINDOW).run();
  const row = await db.prepare('SELECT COUNT(*) AS n FROM login_fail WHERE who = ?').bind(who).first();
  return (row?.n || 0) >= FAIL_LIMIT;
}

export async function noteFail(db, who, now = Date.now()) {
  if (!db) return;
  await db.prepare('INSERT INTO login_fail (who, ts) VALUES (?, ?)').bind(who, now).run();
}

export async function clearFails(db, who) {
  if (!db) return;
  await db.prepare('DELETE FROM login_fail WHERE who = ?').bind(who).run();
}

export async function loginKey(request, secret) {
  return (await sha256Hex(`login|${secret}|${request.headers.get('cf-connecting-ip') || ''}`)).slice(0, 16);
}

// ---- 관리자 화면용 통계 ----

export function dayList(endDay, days) {
  const end = Date.parse(endDay + 'T00:00:00Z');
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * 86400000).toISOString().slice(0, 10));
}

export async function getStats(db, { days = 7, now = Date.now() } = {}) {
  days = Math.min(Math.max(Math.round(Number(days)) || 7, 1), 365);
  await ensureSchema(db);
  const today = kstParts(now).day;
  const list = dayList(today, days);
  const from = list[0];
  const prevList = dayList(dayList(from, 2)[0], days);
  const yesterday = dayList(today, 2)[0];
  const top = (col, limit, extra = '') =>
    db
      .prepare(`SELECT ${col} AS key, COUNT(*) AS views, COUNT(DISTINCT day || visitor) AS visitors FROM pageviews WHERE day >= ? ${extra} GROUP BY ${col} ORDER BY views DESC LIMIT ${limit}`)
      .bind(from)
      .all()
      .then((r) => r.results || []);

  const [daily, prev, realtime, pages, refs, regions, countries, devices, browsers, hours, firsts] = await Promise.all([
    db.prepare('SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM pageviews WHERE day >= ? GROUP BY day').bind(yesterday < from ? yesterday : from).all(),
    db
      .prepare('SELECT COUNT(*) AS views, COUNT(DISTINCT day || visitor) AS visitors FROM pageviews WHERE day >= ? AND day <= ?')
      .bind(prevList[0], prevList[prevList.length - 1])
      .first(),
    db.prepare('SELECT COUNT(DISTINCT visitor) AS n FROM pageviews WHERE ts >= ?').bind(now - 5 * 60 * 1000).first(),
    top('path', 30),
    top('ref', 20, "AND ref != ''"),
    top('region', 20, "AND country = 'KR' AND region != ''"),
    top('country', 15, "AND country != ''"),
    top('device', 5),
    top('browser', 10),
    db.prepare('SELECT hour, COUNT(*) AS views FROM pageviews WHERE day >= ? GROUP BY hour').bind(from).all(),
    db.prepare('SELECT COUNT(DISTINCT day || visitor) AS n FROM pageviews WHERE day >= ? AND first = 1').bind(from).first(),
  ]);

  const byDay = new Map((daily.results || []).map((r) => [r.day, r]));
  const series = list.map((day) => ({ day, views: byDay.get(day)?.views || 0, visitors: byDay.get(day)?.visitors || 0 }));
  const sum = (k) => series.reduce((a, r) => a + r[k], 0);
  const byHour = new Map((hours.results || []).map((r) => [r.hour, r.views]));
  const views = sum('views');
  const visitors = sum('visitors');
  return {
    days,
    from,
    to: today,
    generatedAt: new Date(now).toISOString(),
    totals: {
      views,
      visitors,
      newVisitors: firsts?.n || 0,
      viewsPerVisitor: visitors ? Math.round((views / visitors) * 10) / 10 : 0,
      prevViews: prev?.views || 0,
      prevVisitors: prev?.visitors || 0,
      today: byDay.get(today) || { views: 0, visitors: 0 },
      yesterday: byDay.get(yesterday) || { views: 0, visitors: 0 },
      realtime: realtime?.n || 0,
    },
    series,
    hours: Array.from({ length: 24 }, (_, h) => ({ hour: h, views: byHour.get(h) || 0 })),
    pages,
    refs,
    regions,
    countries,
    devices,
    browsers,
  };
}

export function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(init.headers || {}) },
  });
}

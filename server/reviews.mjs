// 행사 후기(댓글 + 사진) API. Cloudflare Pages Functions(functions/api/[[path]].js)에서 부른다.
// 필요한 연결(Cloudflare Pages 프로젝트 → 설정 → 바인딩):
//   DB     : D1 데이터베이스 (표는 첫 요청 때 자동으로 만든다)
//   PHOTOS : KV 네임스페이스 (후기 사진)
// 선택 환경변수(비밀):
//   TURNSTILE_SECRET : Cloudflare Turnstile 비밀 키. 넣으면 글쓰기 때 로봇 확인을 한다.
//   ADMIN_TOKEN      : 관리자 삭제용 토큰. x-admin-token 헤더로 보내면 비밀번호 없이 지운다.
//   IP_SALT          : 접속 IP를 그대로 저장하지 않고 이 값과 섞어 해시로만 남긴다.

export const LIMITS = {
  nickname: 20,
  textMin: 2,
  textMax: 1000,
  passwordMin: 4,
  passwordMax: 32,
  photos: 3,
  photoBytes: 1_500_000,
  perTenMinutes: 5,
  perDay: 30,
  hideAtReports: 3,
  links: 2,
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    nickname TEXT NOT NULL,
    text TEXT NOT NULL,
    rating INTEGER,
    photos TEXT NOT NULL DEFAULT '[]',
    pw_hash TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    reports INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS reviews_event ON reviews (event_id, created_at)',
  'CREATE INDEX IF NOT EXISTS reviews_ip ON reviews (ip_hash, created_at)',
  `CREATE TABLE IF NOT EXISTS event_stats (
    event_id TEXT PRIMARY KEY,
    views INTEGER NOT NULL DEFAULT 0,
    likes INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS event_likes (
    event_id TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    PRIMARY KEY (event_id, ip_hash)
  )`,
  `CREATE TABLE IF NOT EXISTS review_reports (
    review_id TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    PRIMARY KEY (review_id, ip_hash)
  )`,
];

let schemaReady = null;
async function ensureSchema(db) {
  if (!schemaReady) schemaReady = db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => ((schemaReady = null), Promise.reject(e)));
  return schemaReady;
}
export function resetSchemaCache() {
  schemaReady = null;
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    // CDN-Cache-Control: Cloudflare 캐시 규칙이 있어도 API 답(숫자·후기)은 저장하지 않게 한다.
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'cdn-cache-control': 'no-store', ...headers },
  });
const fail = (status, message) => json({ error: message }, status);

const EVENT_ID = /^[\w.:-]{1,100}$/;
const REVIEW_ID = /^[a-z0-9]{16}$/;
const PHOTO_KEY = /^([a-z0-9]{16})-(\d)\.(jpg|png|webp)$/;

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 16);
}

const hex = (buf) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function ipHash(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'local';
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.IP_SALT || 'festanow'}|${ip}`))).slice(0, 32);
}

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 50_000 }, key, 256);
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${b64(salt)}:${b64(await pbkdf2(password, salt))}`;
}
export async function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const got = b64(await pbkdf2(password, unb64(salt)));
  if (got.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

// 파일 앞부분으로 실제 그림 형식을 확인한다(확장자·브라우저가 알려 준 형식은 믿지 않는다).
export function sniffImage(bytes) {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' };
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}

const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();

function publicReview(r) {
  return { id: r.id, nickname: r.nickname, text: r.text, rating: r.rating ?? null, photos: JSON.parse(r.photos || '[]'), createdAt: r.created_at };
}

async function verifyTurnstile(token, request, env) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) body.append('remoteip', ip);
  try {
    const res = await (env.fetch || fetch)('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    return Boolean((await res.json()).success);
  } catch {
    return false;
  }
}

async function listReviews(url, env) {
  const eventId = url.searchParams.get('event') || '';
  if (!EVENT_ID.test(eventId)) return fail(400, '행사 정보가 올바르지 않아요.');
  const { results } = await env.DB.prepare(
    'SELECT id, nickname, text, rating, photos, created_at FROM reviews WHERE event_id = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 200',
  )
    .bind(eventId)
    .all();
  return json({ reviews: results.map(publicReview) });
}

async function createReview(request, env) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail(400, '보낸 내용을 읽지 못했어요.');
  }
  const eventId = clean(form.get('event'));
  const nickname = clean(form.get('nickname')).slice(0, LIMITS.nickname) || '방문객';
  const text = clean(form.get('text')).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  const password = String(form.get('password') ?? '');
  const ratingRaw = clean(form.get('rating'));
  const rating = ratingRaw ? Number(ratingRaw) : null;
  const files = form.getAll('photos').filter((f) => f && typeof f === 'object' && f.size > 0);

  if (!EVENT_ID.test(eventId)) return fail(400, '행사 정보가 올바르지 않아요.');
  if (form.get('website')) return fail(400, '글을 올리지 못했어요.'); // 사람 눈엔 안 보이는 칸: 채워져 있으면 스팸 봇
  if (text.length < LIMITS.textMin) return fail(400, `후기를 ${LIMITS.textMin}글자 이상 적어 주세요.`);
  if (text.length > LIMITS.textMax) return fail(400, `후기는 ${LIMITS.textMax}글자까지 쓸 수 있어요.`);
  if ((text.match(/https?:\/\/|www\./gi) || []).length > LIMITS.links) return fail(400, '링크는 2개까지만 넣을 수 있어요.');
  if (password.length < LIMITS.passwordMin || password.length > LIMITS.passwordMax)
    return fail(400, `비밀번호는 ${LIMITS.passwordMin}~${LIMITS.passwordMax}글자로 정해 주세요. 지울 때 필요해요.`);
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return fail(400, '별점이 올바르지 않아요.');
  if (files.length > LIMITS.photos) return fail(400, `사진은 ${LIMITS.photos}장까지 올릴 수 있어요.`);

  const photos = [];
  for (const f of files) {
    if (f.size > LIMITS.photoBytes) return fail(400, '사진 한 장이 너무 커요.');
    const bytes = await f.arrayBuffer();
    const kind = sniffImage(bytes);
    if (!kind) return fail(400, '사진은 JPG·PNG·WEBP만 올릴 수 있어요.');
    photos.push({ bytes, ...kind });
  }

  if (!(await verifyTurnstile(clean(form.get('cf-turnstile-response')), request, env))) return fail(403, '로봇 확인을 다시 해 주세요.');

  const ip = await ipHash(request, env);
  const now = new Date();
  const since = (ms) => new Date(now.getTime() - ms).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(CASE WHEN created_at > ? THEN 1 END) AS short, COUNT(*) AS day FROM reviews WHERE ip_hash = ? AND created_at > ?')
    .bind(since(10 * 60_000), ip, since(86_400_000))
    .first();
  if ((recent?.short || 0) >= LIMITS.perTenMinutes || (recent?.day || 0) >= LIMITS.perDay) return fail(429, '잠시 뒤에 다시 올려 주세요.');

  const id = newId();
  const keys = [];
  for (const [i, p] of photos.entries()) {
    const key = `${id}-${i}.${p.ext}`;
    await env.PHOTOS.put(key, p.bytes, { metadata: { type: p.type, event: eventId } });
    keys.push(key);
  }
  const row = {
    id,
    event_id: eventId,
    nickname,
    text,
    rating,
    photos: JSON.stringify(keys),
    pw_hash: await hashPassword(password),
    ip_hash: ip,
    created_at: now.toISOString(),
  };
  await env.DB.prepare(
    'INSERT INTO reviews (id, event_id, nickname, text, rating, photos, pw_hash, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(row.id, row.event_id, row.nickname, row.text, row.rating, row.photos, row.pw_hash, row.ip_hash, row.created_at)
    .run();
  return json({ review: publicReview(row) }, 201);
}

async function isAdmin(request, env) {
  const token = request.headers.get('x-admin-token') || '';
  if (!env.ADMIN_TOKEN || !token) return false;
  const [a, b] = await Promise.all([token, env.ADMIN_TOKEN].map((s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
  return hex(a) === hex(b);
}

async function deleteReview(id, request, env) {
  const row = await env.DB.prepare('SELECT id, photos, pw_hash FROM reviews WHERE id = ?').bind(id).first();
  if (!row) return fail(404, '이미 지워진 후기예요.');
  if (!(await isAdmin(request, env))) {
    let password = '';
    try {
      password = String((await request.json()).password ?? '');
    } catch {}
    if (!password || !(await checkPassword(password, row.pw_hash))) return fail(403, '비밀번호가 맞지 않아요.');
  }
  for (const key of JSON.parse(row.photos || '[]')) await env.PHOTOS.delete(key);
  await env.DB.batch([env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id), env.DB.prepare('DELETE FROM review_reports WHERE review_id = ?').bind(id)]);
  return json({ ok: true });
}

async function reportReview(id, request, env) {
  const row = await env.DB.prepare('SELECT id FROM reviews WHERE id = ?').bind(id).first();
  if (!row) return fail(404, '이미 지워진 후기예요.');
  const ip = await ipHash(request, env);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO review_reports (review_id, ip_hash) VALUES (?, ?)').bind(id, ip).run();
  if (res.meta?.changes) {
    await env.DB.prepare('UPDATE reviews SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= ? THEN 1 ELSE hidden END WHERE id = ?')
      .bind(LIMITS.hideAtReports, id)
      .run();
  }
  return json({ ok: true });
}

async function getPhoto(key, env) {
  const m = PHOTO_KEY.exec(key);
  if (!m) return new Response('Not found', { status: 404 });
  const { value, metadata } = await env.PHOTOS.getWithMetadata(key, { type: 'arrayBuffer' });
  if (!value) return new Response('Not found', { status: 404 });
  return new Response(value, {
    headers: {
      'content-type': metadata?.type || 'image/jpeg',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}

// 카드에 붙는 숫자(조회·좋아요·후기). 조회수는 같은 브라우저에서 하루 한 번만 보내고(브라우저에서 거른다),
// 좋아요는 브라우저마다 한 번이다. 브라우저가 처음 만든 무작위 표시(x-fn-uid)를 해시로만 저장하고,
// 표시가 없으면(오래된 화면 등) 접속지(IP 해시)로 대신한다. IP 기준이면 와이파이↔LTE 전환 때 다른 사람이 되고,
// 회사·카페처럼 IP를 같이 쓰는 곳에서는 한 명만 누를 수 있어서 브라우저 기준으로 바꿨다.
const BOT_UA = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;
// D1은 쿼리 하나에 넣을 수 있는 값이 100개까지라(넘으면 too many SQL variables), 좋아요 확인 쿼리(IP 1개 + id들)에 맞춰 50개로 자른다.
const MAX_STATS_IDS = 50;

const UID = /^[a-f0-9]{32}$/;
async function likerKey(request, env) {
  const uid = request.headers.get('x-fn-uid') || '';
  if (!UID.test(uid)) return ipHash(request, env);
  return 'u' + hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.IP_SALT || 'festanow'}|uid|${uid}`))).slice(0, 31);
}

async function getStats(url, request, env) {
  const ids = [...new Set((url.searchParams.get('ids') || '').split(',').filter((x) => EVENT_ID.test(x)))].slice(0, MAX_STATS_IDS);
  if (!ids.length) return json({ stats: {} });
  const marks = ids.map(() => '?').join(',');
  const ip = await likerKey(request, env);
  const [base, counts, liked] = await Promise.all([
    env.DB.prepare(`SELECT event_id, views, likes FROM event_stats WHERE event_id IN (${marks})`).bind(...ids).all(),
    env.DB.prepare(`SELECT event_id, COUNT(*) AS n FROM reviews WHERE hidden = 0 AND event_id IN (${marks}) GROUP BY event_id`).bind(...ids).all(),
    env.DB.prepare(`SELECT event_id FROM event_likes WHERE ip_hash = ? AND event_id IN (${marks})`).bind(ip, ...ids).all(),
  ]);
  const stats = Object.fromEntries(ids.map((id) => [id, { views: 0, likes: 0, reviews: 0, liked: false }]));
  for (const r of base.results) Object.assign(stats[r.event_id], { views: r.views, likes: r.likes });
  for (const r of counts.results) stats[r.event_id].reviews = r.n;
  for (const r of liked.results) stats[r.event_id].liked = true;
  return json({ stats });
}

async function addView(id, request, env) {
  if (BOT_UA.test(request.headers.get('user-agent') || '')) return json({ ok: true });
  await env.DB.prepare('INSERT INTO event_stats (event_id, views) VALUES (?, 1) ON CONFLICT(event_id) DO UPDATE SET views = views + 1').bind(id).run();
  return json({ ok: true });
}

// 화면이 원하는 상태({ liked: true|false })를 보내면 그대로 맞춘다. 뒤로 가기로 돌아온 목록처럼 화면 숫자가
// 오래된 경우에도 누른 사람이 본 대로(빈 하트 → 좋아요) 저장되게 하려는 것. 값이 없으면 예전처럼 뒤집는다.
async function toggleLike(id, request, env) {
  const ip = await likerKey(request, env);
  let want = null;
  try {
    const body = await request.json();
    if (typeof body?.liked === 'boolean') want = body.liked;
  } catch {}
  let liked;
  if (want === false) {
    await env.DB.prepare('DELETE FROM event_likes WHERE event_id = ? AND ip_hash = ?').bind(id, ip).run();
    liked = false;
  } else {
    const added = await env.DB.prepare('INSERT OR IGNORE INTO event_likes (event_id, ip_hash) VALUES (?, ?)').bind(id, ip).run();
    liked = true;
    if (want === null && !added.meta?.changes) {
      await env.DB.prepare('DELETE FROM event_likes WHERE event_id = ? AND ip_hash = ?').bind(id, ip).run();
      liked = false;
    }
  }
  await env.DB.prepare(
    'INSERT INTO event_stats (event_id, likes) VALUES (?, (SELECT COUNT(*) FROM event_likes WHERE event_id = ?)) ON CONFLICT(event_id) DO UPDATE SET likes = excluded.likes',
  )
    .bind(id, id)
    .run();
  const row = await env.DB.prepare('SELECT likes FROM event_stats WHERE event_id = ?').bind(id).first();
  return json({ liked, likes: row?.likes || 0 });
}

// /api/reviews, /api/reviews/<id>, /api/reviews/<id>/report, /api/photos/<key>, /api/stats?ids=, /api/stats/<id>/view|like
export async function handle(request, env) {
  if (!env.DB || !env.PHOTOS) return fail(503, '후기 기능을 준비하고 있어요.');
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const method = request.method;
  try {
    if (parts[0] === 'photos' && parts.length === 2 && method === 'GET') return await getPhoto(parts[1], env);
    if (parts[0] !== 'reviews' && parts[0] !== 'stats') return fail(404, '없는 주소예요.');
    await ensureSchema(env.DB);
    if (parts[0] === 'stats') {
      if (parts.length === 1 && method === 'GET') return await getStats(url, request, env);
      if (parts.length === 3 && EVENT_ID.test(parts[1]) && method === 'POST' && parts[2] === 'view') return await addView(parts[1], request, env);
      if (parts.length === 3 && EVENT_ID.test(parts[1]) && method === 'POST' && parts[2] === 'like') return await toggleLike(parts[1], request, env);
      return fail(404, '없는 주소예요.');
    }
    if (parts.length === 1 && method === 'GET') return await listReviews(url, env);
    if (parts.length === 1 && method === 'POST') return await createReview(request, env);
    if (parts.length >= 2 && !REVIEW_ID.test(parts[1])) return fail(404, '없는 후기예요.');
    if (parts.length === 2 && method === 'DELETE') return await deleteReview(parts[1], request, env);
    if (parts.length === 3 && parts[2] === 'report' && method === 'POST') return await reportReview(parts[1], request, env);
    return fail(405, '지원하지 않는 요청이에요.');
  } catch (e) {
    console.error('[reviews]', e);
    return fail(500, '잠시 문제가 생겼어요. 조금 뒤에 다시 해 주세요.');
  }
}

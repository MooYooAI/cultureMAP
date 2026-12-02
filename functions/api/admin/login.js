// 관리자 로그인/로그아웃. 비밀번호는 Cloudflare Pages 환경 변수(비밀) ADMIN_PASSWORD.
import { json, safeEqual, makeSession, sessionCookie, loginKey, tooManyFails, noteFail, clearFails, checkSession } from '../../../server/analytics.js';

const secure = (request) => new URL(request.url).protocol === 'https:';

export async function onRequestPost({ request, env }) {
  const password = env.ADMIN_PASSWORD;
  if (!password) return json({ error: 'setup', message: 'ADMIN_PASSWORD가 설정되지 않았어요.' }, { status: 503 });
  const who = await loginKey(request, password);
  if (await tooManyFails(env.DB, who)) {
    return json({ error: 'locked', message: '비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.' }, { status: 429 });
  }
  let given = '';
  try {
    given = String((await request.json()).password || '');
  } catch {}
  if (!given || !(await safeEqual(given, password))) {
    await noteFail(env.DB, who);
    return json({ error: 'wrong', message: '비밀번호가 맞지 않아요.' }, { status: 401 });
  }
  await clearFails(env.DB, who);
  return json({ ok: true }, { headers: { 'set-cookie': sessionCookie(await makeSession(password), { secure: secure(request) }) } });
}

// 로그인 상태 확인
export async function onRequestGet({ request, env }) {
  return json({ loggedIn: await checkSession(request, env.ADMIN_PASSWORD), setup: { password: !!env.ADMIN_PASSWORD, db: !!env.DB } });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, { headers: { 'set-cookie': sessionCookie('', { secure: secure(request) }) } });
}

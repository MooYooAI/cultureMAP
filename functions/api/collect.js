// 페이지를 볼 때마다 assets/track.js 가 보내는 방문 기록을 D1에 쌓는다.
// DB가 아직 연결되지 않았으면 조용히 넘어간다(사이트는 그대로 동작).
import { recordPageview } from '../../server/analytics.js';

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return new Response(null, { status: 204 });
  let body = {};
  try {
    body = JSON.parse((await request.text()).slice(0, 2000) || '{}');
  } catch {}
  const secret = env.ADMIN_PASSWORD || 'festanow';
  waitUntil(recordPageview({ db: env.DB, request, body, secret }).catch((err) => console.error('[collect]', err)));
  return new Response(null, { status: 204 });
}

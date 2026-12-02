// 관리자 화면용 방문 통계. 로그인 쿠키가 있어야 한다.
import { json, checkSession, getStats } from '../../../server/analytics.js';

export async function onRequestGet({ request, env }) {
  if (!(await checkSession(request, env.ADMIN_PASSWORD))) return json({ error: 'login' }, { status: 401 });
  if (!env.DB) return json({ error: 'setup', message: 'D1 데이터베이스(DB)가 연결되지 않았어요.' }, { status: 503 });
  const days = new URL(request.url).searchParams.get('days') || 7;
  return json(await getStats(env.DB, { days }));
}

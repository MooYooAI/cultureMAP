// 방문 통계: 페이지를 열 때 경로와 들어온 곳(도메인)만 /api/collect 로 보낸다. 쿠키는 쓰지 않는다.
// 처음 온 사람인지는 이 브라우저에만 남는 표시(localStorage)로 알려 준다.
(() => {
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  if (navigator.webdriver) return;
  let first = 0;
  try {
    if (!localStorage.getItem('fn_seen')) {
      localStorage.setItem('fn_seen', '1');
      first = 1;
    }
  } catch {}
  const body = JSON.stringify({ p: location.pathname, r: document.referrer, n: first });
  const url = '/api/collect';
  if (!(navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' })))) {
    fetch(url, { method: 'POST', body, keepalive: true }).catch(() => {});
  }
})();

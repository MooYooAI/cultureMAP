// 일정 카드·행사 상세의 조회수·좋아요·후기 수. 화면에 [data-stats] 줄이 생기면 모아서 한 번에 불러온다.
const API = '/api/stats';
const cache = new Map();
let pending = new Set();
let timer = 0;
let disabled = false;
let ready = false;

// 좋아요를 브라우저마다 한 번으로 세려고 처음 한 번 만드는 무작위 표시. 누구인지 알 수 있는 정보는 없다.
const uid = (() => {
  try {
    let v = localStorage.getItem('fn-uid');
    if (!/^[a-f0-9]{32}$/.test(v || '')) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('fn-uid', v);
    }
    return v;
  } catch {
    return '';
  }
})();
const uidHeaders = uid ? { 'x-fn-uid': uid } : {};

const fmt = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : n >= 1000 ? `${(n / 1000).toFixed(1)}천` : String(n));

function paint(row, s) {
  for (const b of row.querySelectorAll('[data-k]')) b.textContent = fmt(s[b.dataset.k] || 0);
  const like = row.querySelector('.like-btn');
  like.setAttribute('aria-pressed', String(Boolean(s.liked)));
  like.setAttribute('aria-label', s.liked ? '좋아요 취소' : '좋아요');
  row.hidden = false;
}

function paintAll(id) {
  const s = cache.get(id);
  if (s) for (const row of document.querySelectorAll(`[data-stats="${CSS.escape(id)}"]`)) paint(row, s);
}

const BATCH = 50; // 서버(/api/stats)가 한 번에 받는 id 수와 같게

async function flush() {
  timer = 0;
  const ids = [...pending].filter((id) => !cache.has(id));
  pending = new Set();
  for (let i = 0; i < ids.length && !disabled; i += BATCH) {
    try {
      // 주소 끝에 시각을 붙이고 캐시를 쓰지 않게 해서, 브라우저나 Cloudflare가 예전 숫자를 돌려주지 않게 한다.
      const res = await fetch(`${API}?ids=${ids.slice(i, i + BATCH).map(encodeURIComponent).join(',')}&t=${Date.now()}`, { cache: 'no-store', headers: uidHeaders });
      const isJson = (res.headers.get('content-type') || '').includes('json');
      // API가 아예 없으면(로컬 미리보기 등) 숫자 줄을 숨긴 채로 둔다. 잠깐 난 오류는 다음에 다시 불러온다.
      if (!isJson || res.status === 404 || res.status === 503) return void (disabled = true);
      if (!res.ok) continue;
      const { stats } = await res.json();
      for (const [id, st] of Object.entries(stats)) {
        cache.set(id, st);
        paintAll(id);
      }
    } catch {
      // 네트워크 오류: 다음 스크롤·새로고침 때 다시 시도
    }
  }
}

function want(id) {
  if (disabled || cache.has(id)) return;
  pending.add(id);
  if (!timer) timer = setTimeout(flush, 80);
}

// 목록에는 행사가 1,000개 넘게 그려지므로, 화면 근처에 온 카드의 숫자만 불러온다.
// 넓은 화면의 목록은 자기 안에서 스크롤되므로, 그 스크롤 칸을 기준으로 미리(800px) 불러온다.
const observers = new Map();
// 스크롤 칸은 목록(ul)마다 한 번만 찾는다. 카드 1,000여 개마다 조상 요소의 스타일을 읽으면
// 브라우저가 매번 화면 배치를 다시 계산해서 첫 화면(지도 포함)이 몇 초씩 늦어졌다.
const rootOfList = new WeakMap();
function scrollParent(el) {
  const list = el.closest('ul, ol') || el.parentElement;
  if (rootOfList.has(list)) return rootOfList.get(list);
  let root = null;
  for (let n = list; n && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if (o === 'auto' || o === 'scroll') {
      root = n;
      break;
    }
  }
  rootOfList.set(list, root);
  return root;
}
function observerFor(el) {
  if (!('IntersectionObserver' in window)) return null;
  const root = scrollParent(el);
  if (!observers.has(root)) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          io.unobserve(en.target);
          want(en.target.dataset.stats);
        }
      },
      { root, rootMargin: '800px 0px' },
    );
    observers.set(root, io);
  }
  return observers.get(root);
}

function scan(root = document) {
  if (disabled) return;
  for (const row of root.querySelectorAll?.('[data-stats][hidden]') || []) {
    const id = row.dataset.stats;
    if (cache.has(id)) paint(row, cache.get(id));
    else {
      const io = observerFor(row);
      if (io) io.observe(row);
      else want(id);
    }
  }
}

// 상세 페이지를 열면 조회수 +1 (같은 브라우저에서 하루 한 번)
async function countView() {
  const row = document.querySelector('[data-view][data-stats]');
  if (!row) return;
  const id = row.dataset.stats;
  const key = `fn-view:${id}`;
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch {}
  await fetch(`${API}/${encodeURIComponent(id)}/view`, { method: 'POST', keepalive: true }).catch(() => null);
}

document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('.like-btn');
  if (!btn) return;
  ev.preventDefault();
  ev.stopPropagation();
  const id = btn.closest('[data-stats]').dataset.stats;
  const s = cache.get(id);
  if (!s || btn.disabled) return;
  // 먼저 화면부터 바꾸고(빠르게 느껴지도록) 서버 답으로 맞춘다.
  btn.disabled = true;
  const before = { ...s };
  s.liked = !s.liked;
  s.likes = Math.max(0, s.likes + (s.liked ? 1 : -1));
  paintAll(id);
  if (s.liked) btn.classList.add('pop');
  try {
    const res = await fetch(`${API}/${encodeURIComponent(id)}/like`, {
      method: 'POST',
      // 하트를 누르자마자 행사 페이지로 넘어가도 요청이 끊기지 않게 한다.
      keepalive: true,
      headers: { 'content-type': 'application/json', ...uidHeaders },
      body: JSON.stringify({ liked: s.liked }),
    });
    if (!res.ok) throw new Error();
    Object.assign(s, await res.json());
  } catch {
    Object.assign(s, before);
  }
  paintAll(id);
  btn.disabled = false;
  setTimeout(() => btn.classList.remove('pop'), 400);
});

// 목록이 다시 그려지면 새 숫자 줄을 찾는다. 지도 핀·타일도 계속 추가되므로, 숫자 줄이 들어온 경우에만
// 한 프레임에 한 번 모아서 찾는다.
let scanQueued = false;
new MutationObserver((muts) => {
  if (!ready || scanQueued) return;
  for (const m of muts)
    for (const n of m.addedNodes)
      if (n.nodeType === 1 && (n.matches('[data-stats]') || n.querySelector('[data-stats]'))) {
        scanQueued = true;
        requestAnimationFrame(() => ((scanQueued = false), scan()));
        return;
      }
}).observe(document.body, { childList: true, subtree: true });
// 조회수를 먼저 올리고 숫자를 불러와서, 방금 본 것까지 숫자에 들어가게 한다.
countView().finally(() => ((ready = true), scan()));

// 후기를 쓰거나 지우면 숫자도 맞춘다(assets/reviews.js가 알려 준다).
window.addEventListener('reviews:count', (ev) => {
  const { id, count } = ev.detail;
  if (cache.has(id)) {
    cache.get(id).reviews = count;
    paintAll(id);
  }
});

// 상세 페이지에서 좋아요를 누르고 뒤로 가기로 목록에 돌아오면, 브라우저가 예전 화면을 그대로 꺼내 보여 준다.
// 그때와 다른 탭에 갔다 돌아왔을 때 숫자를 새로 불러온다.
function refreshAll() {
  if (disabled || !ready) return;
  cache.clear();
  // 보이던 줄은 그대로 둔 채 새로 받아 바꾸고, 멀리 있는 줄은 다시 화면 근처에 올 때 불러온다.
  for (const row of document.querySelectorAll('[data-stats]')) {
    if (row.hidden) continue;
    const r = row.getBoundingClientRect();
    if (r.bottom > -800 && r.top < innerHeight + 800) want(row.dataset.stats);
    else {
      row.hidden = true;
      const io = observerFor(row);
      if (io) io.observe(row);
    }
  }
}

window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) refreshAll();
});
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 5000) refreshAll();
});

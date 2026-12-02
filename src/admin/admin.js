// 관리자 대시보드: 로그인 → /api/admin/stats 로 받은 숫자를 카드·그래프·순위로 보여 준다.
import { listHeading } from '../assets/lib/render.js';
import { CATEGORIES } from '../assets/lib/events.js';
import { REGION_BY_SLUG } from '../assets/lib/regions.js';
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
const VIEWS = '#e0391a';
const VISITORS = '#5b3df5';

let days = Number(new URLSearchParams(location.search).get('days')) || 7;
let stats = null;
let titles = new Map();

function show(id) {
  for (const s of ['login', 'setup', 'dash']) $(s).hidden = s !== id;
  $('logout').hidden = id !== 'dash';
}

async function api(path, opts) {
  const res = await fetch(path, { credentials: 'same-origin', ...opts });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function start() {
  const { data } = await api('/api/admin/login');
  if (!data.setup?.password) return showSetup('비밀번호(ADMIN_PASSWORD)가 아직 없어요.');
  if (!data.loggedIn) return show('login');
  if (!data.setup?.db) return showSetup('방문 기록을 쌓을 데이터베이스(DB)가 아직 연결되지 않았어요.');
  show('dash');
  loadTitles();
  load();
}

function showSetup(msg) {
  $('setup-msg').textContent = msg + ' 아래 순서대로 한 번만 해 주면 그때부터 방문자가 쌓여요.';
  show('setup');
}

$('login-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const btn = ev.target.querySelector('button');
  btn.disabled = true;
  $('login-msg').textContent = '';
  const { res, data } = await api('/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: $('pw').value }),
  }).catch(() => ({ res: { ok: false }, data: { message: '연결이 안 돼요. 잠시 뒤에 다시 해 주세요.' } }));
  btn.disabled = false;
  if (!res.ok) {
    $('login-msg').textContent = data.message || '로그인하지 못했어요.';
    $('pw').select();
    return;
  }
  $('pw').value = '';
  start();
});

$('logout').addEventListener('click', async () => {
  await api('/api/admin/login', { method: 'DELETE' });
  show('login');
});

for (const b of document.querySelectorAll('[data-days]')) {
  b.addEventListener('click', () => {
    days = Number(b.dataset.days);
    history.replaceState(null, '', `?days=${days}`);
    load();
  });
}
$('reload').addEventListener('click', () => load());

async function loadTitles() {
  try {
    const res = await fetch('../data/events.json');
    const { events } = await res.json();
    titles = new Map(events.map((e) => [`/events/${e.id}/`, e.title]));
    if (stats) render();
  } catch {}
}

async function load() {
  for (const b of document.querySelectorAll('[data-days]')) b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
  $('dash').classList.add('loading');
  const { res, data } = await api(`/api/admin/stats?days=${days}`);
  $('dash').classList.remove('loading');
  if (res.status === 401) return show('login');
  if (data.error === 'setup') return showSetup(data.message);
  if (!res.ok) {
    $('range').textContent = '불러오지 못했어요. 잠시 뒤에 새로고침해 주세요.';
    return;
  }
  stats = data;
  render();
}

// ---- 그리기 ----

function el(tag, attrs = {}, text) {
  const n = tag.includes(':') || ['svg', 'path', 'line', 'rect', 'text', 'g', 'circle'].includes(tag) ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}

const shortDay = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

function change(now, before) {
  if (!before) return now ? { text: '새로 생김', cls: 'up' } : null;
  const p = Math.round(((now - before) / before) * 100);
  return { text: `${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${Math.abs(p)}%`, cls: p > 0 ? 'up' : p < 0 ? 'down' : '' };
}

function render() {
  const s = stats;
  const t = s.totals;
  $('range').textContent = s.days === 1 ? `${s.to} (한국 시간)` : `${s.from} ~ ${s.to} (한국 시간)`;
  const label = s.days === 1 ? '어제보다' : `앞 ${s.days}일보다`;
  const tiles = [
    { name: s.days === 1 ? '오늘 방문자' : '방문자', value: t.visitors, sub: change(t.visitors, t.prevVisitors), note: label },
    { name: '페이지뷰', value: t.views, sub: change(t.views, t.prevViews), note: label },
    { name: '지금 보고 있는 사람', value: t.realtime, note: '최근 5분', live: true },
    { name: '처음 온 방문자', value: t.newVisitors, note: t.visitors ? `방문자의 ${Math.round((t.newVisitors / t.visitors) * 100)}%` : '' },
    { name: '1인당 페이지', value: t.viewsPerVisitor, note: '페이지뷰 ÷ 방문자' },
  ];
  if (s.days !== 1) tiles.splice(2, 0, { name: '오늘 방문자', value: t.today.visitors, note: `어제 ${fmt(t.yesterday.visitors)}명` });
  $('tiles').replaceChildren(
    ...tiles.map((x) => {
      const card = el('div', { class: 'tile' });
      card.append(el('span', { class: 'tile-name' }, x.name));
      const v = el('b', { class: 'tile-value' }, fmt(x.value));
      if (x.live) v.prepend(el('i', { class: 'dot', 'aria-hidden': 'true' }));
      card.append(v);
      const foot = el('span', { class: 'tile-note' });
      if (x.sub) foot.append(el('em', { class: x.sub.cls }, x.sub.text), ' ');
      foot.append(x.note || '');
      card.append(foot);
      return card;
    }),
  );

  $('trend-title').textContent = s.days === 1 ? '시간대별 페이지뷰 (오늘)' : '날짜별 방문';
  if (s.days === 1) barChart($('trend'), s.hours.map((h) => ({ label: `${h.hour}시`, value: h.views })), { height: 220, unit: '회', tickEvery: 3 });
  else lineChart($('trend'), s.series);
  $('hours').closest('.card').hidden = s.days === 1;
  barChart($('hours'), s.hours.map((h) => ({ label: `${h.hour}시`, value: h.views })), { height: 150, unit: '회', tickEvery: 6 });

  rank($('pages'), s.pages, pageLabel, { link: true });
  rank($('refs'), s.refs, refLabel);
  rank($('regions'), s.regions, (k) => REGION_KO[k] || k);
  rank($('devices'), s.devices, (k) => ({ mobile: '휴대폰', desktop: '컴퓨터', tablet: '태블릿' })[k] || k);
  rank($('browsers'), s.browsers, (k) => k);
  rank($('countries'), s.countries, countryName);
}

function rank(box, rows, labelOf, { link = false } = {}) {
  if (!rows.length) {
    box.replaceChildren(el('p', { class: 'empty' }, '아직 기록이 없어요.'));
    return;
  }
  const max = Math.max(...rows.map((r) => r.views));
  const total = rows.reduce((a, r) => a + r.views, 0);
  const table = el('table');
  const head = el('tr');
  head.append(el('th', { scope: 'col' }, '이름'), el('th', { scope: 'col', class: 'num' }, '방문자'), el('th', { scope: 'col', class: 'num' }, '페이지뷰'));
  table.append(el('thead', {}).appendChild(head).parentNode);
  const body = el('tbody');
  for (const r of rows) {
    const tr = el('tr');
    const name = el('td', { class: 'name' });
    const barWrap = el('span', { class: 'bar-wrap' });
    barWrap.append(el('span', { class: 'bar', style: `width:${Math.max(2, (r.views / max) * 100)}%` }));
    const text = labelOf(r.key);
    if (link && r.key.startsWith('/')) {
      const a = el('a', { href: r.key, target: '_blank', rel: 'noopener', title: r.key }, text);
      name.append(barWrap, a);
    } else name.append(barWrap, el('span', { title: r.key }, text));
    tr.append(name, el('td', { class: 'num' }, fmt(r.visitors)), el('td', { class: 'num', title: `${Math.round((r.views / total) * 100)}%` }, fmt(r.views)));
    body.append(tr);
  }
  table.append(body);
  box.replaceChildren(table);
}

function niceMax(v) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
}

function lineChart(box, series) {
  const W = Math.max(box.clientWidth, 300);
  const H = 260;
  const m = { l: 44, r: 16, t: 28, b: 28 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const max = niceMax(Math.max(1, ...series.map((d) => d.views)));
  const x = (i) => m.l + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
  const y = (v) => m.t + ih - (v / max) * ih;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': '날짜별 방문자와 페이지뷰' });
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    svg.append(el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: i ? 'grid' : 'axis' }));
    svg.append(el('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'tick' }, fmt(v)));
  }
  const step = Math.ceil(series.length / Math.max(2, Math.floor(iw / 56)));
  series.forEach((d, i) => {
    if (i % step === 0 || i === series.length - 1) svg.append(el('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, shortDay(d.day)));
  });
  const legend = el('g', { class: 'legend' });
  [
    ['visitors', '방문자', VISITORS],
    ['views', '페이지뷰', VIEWS],
  ].forEach(([key, name, color], k) => {
    const d = series.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
    svg.append(el('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    if (series.length <= 45) series.forEach((r, i) => svg.append(el('circle', { cx: x(i), cy: y(r[key]), r: 3, fill: color, stroke: '#fff', 'stroke-width': 1.5 })));
    const lx = m.l + k * 96;
    legend.append(el('line', { x1: lx, x2: lx + 16, y1: 10, y2: 10, stroke: color, 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    legend.append(el('text', { x: lx + 22, y: 14, class: 'legend-text' }, name));
  });
  svg.append(legend);
  // 마우스를 올리면 가장 가까운 날짜에 세로선과 숫자.
  const hair = el('line', { y1: m.t, y2: m.t + ih, class: 'hair', visibility: 'hidden' });
  svg.append(hair);
  const hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', tabindex: 0 });
  const at = (clientX) => {
    const r = svg.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(series.length - 1, Math.round(((px - m.l) / iw) * (series.length - 1))));
  };
  const showAt = (i, ev) => {
    const d = series[i];
    hair.setAttribute('x1', x(i));
    hair.setAttribute('x2', x(i));
    hair.setAttribute('visibility', 'visible');
    tip([
      [d.day, ''],
      [fmt(d.visitors), '방문자', VISITORS],
      [fmt(d.views), '페이지뷰', VIEWS],
    ], ev, svg, x(i) / W, m.t / H);
  };
  let focusI = series.length - 1;
  hit.addEventListener('pointermove', (ev) => showAt(at(ev.clientX), ev));
  hit.addEventListener('pointerleave', () => {
    hair.setAttribute('visibility', 'hidden');
    $('tip').hidden = true;
  });
  hit.addEventListener('focus', () => showAt(focusI));
  hit.addEventListener('blur', () => ((hair.setAttribute('visibility', 'hidden')), ($('tip').hidden = true)));
  hit.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowLeft') focusI = Math.max(0, focusI - 1);
    else if (ev.key === 'ArrowRight') focusI = Math.min(series.length - 1, focusI + 1);
    else return;
    ev.preventDefault();
    showAt(focusI);
  });
  svg.append(hit);
  box.replaceChildren(svg);
}

function barChart(box, rows, { height, unit, tickEvery }) {
  const W = Math.max(box.clientWidth, 240);
  const H = height;
  const m = { l: 36, r: 8, t: 10, b: 22 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const max = niceMax(Math.max(1, ...rows.map((r) => r.value)));
  const bw = iw / rows.length;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': '시간대별 페이지뷰' });
  for (const v of [0, max / 2, max]) {
    const yy = m.t + ih - (v / max) * ih;
    svg.append(el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: v ? 'grid' : 'axis' }));
    svg.append(el('text', { x: m.l - 6, y: yy + 4, 'text-anchor': 'end', class: 'tick' }, fmt(v)));
  }
  rows.forEach((r, i) => {
    const h = (r.value / max) * ih;
    const bx = m.l + i * bw + 1;
    const g = el('g', { class: 'barg', tabindex: 0 });
    g.append(el('rect', { x: m.l + i * bw, y: m.t, width: bw, height: ih, fill: 'transparent' }));
    if (r.value) g.append(el('path', { d: roundTop(bx, m.t + ih, Math.max(bw - 2, 1), h, Math.min(4, (bw - 2) / 2)), fill: VIEWS, class: 'barmark' }));
    const on = (ev) => tip([[`${fmt(r.value)}${unit}`, r.label]], ev, svg, (bx + bw / 2) / W, (m.t + ih - h) / H);
    g.addEventListener('pointermove', on);
    g.addEventListener('focus', on);
    g.addEventListener('pointerleave', () => ($('tip').hidden = true));
    g.addEventListener('blur', () => ($('tip').hidden = true));
    svg.append(g);
    if (i % tickEvery === 0) svg.append(el('text', { x: bx + bw / 2 - 1, y: H - 6, 'text-anchor': 'middle', class: 'tick' }, r.label));
  });
  box.replaceChildren(svg);
}

// 막대 위쪽 모서리만 둥글게(바닥은 기준선에 붙인다).
function roundTop(x, base, w, h, r) {
  r = Math.min(r, h);
  return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
}

function tip(lines, ev, svg, fx, fy) {
  const t = $('tip');
  t.replaceChildren(
    ...lines.map(([value, name, color]) => {
      const row = el('div', { class: 'tip-row' });
      if (color) row.append(el('i', { class: 'key', style: `background:${color}` }));
      row.append(el('b', {}, value));
      if (name) row.append(el('span', {}, name));
      return row;
    }),
  );
  t.hidden = false;
  const r = svg.getBoundingClientRect();
  const px = ev?.clientX ?? r.left + fx * r.width;
  const py = r.top + fy * r.height;
  const left = Math.min(window.innerWidth - t.offsetWidth - 8, Math.max(8, px + 12));
  t.style.left = `${left + window.scrollX}px`;
  t.style.top = `${py + window.scrollY - 8}px`;
}

// ---- 이름 붙이기 ----

// 목록 페이지 주소(landingPath)를 거꾸로 읽어 화면 제목으로 보여 준다.
function landingFilter(p) {
  const seg = p.split('/').filter(Boolean);
  if (!seg.length) return {};
  if (seg[0] === 'nearby' && seg.length === 1) return { near: true };
  if (seg[0] === 'weekend' && seg.length === 1) return { period: 'weekend' };
  if (seg[0] === 'this-month' && seg.length === 1) return { period: 'month' };
  if (seg[0] === 'month' && seg.length === 2) return { month: Number(seg[1]) };
  if (seg[0] === 'category' && CATEGORIES[seg[1]] && seg.length === 2) return { category: seg[1] };
  if (seg[0] === 'keyword' && seg.length === 2) return { tag: seg[1] };
  if (seg[0] === 'region' && REGION_BY_SLUG[seg[1]]) {
    const region = seg[1];
    if (seg.length === 2) return { region };
    if (seg[2] === 'weekend') return { region, period: 'weekend' };
    if (seg[2] === 'month' && seg[3]) return { region, month: Number(seg[3]) };
    if (CATEGORIES[seg[2]]) return { region, category: seg[2] };
    return { region, city: seg[2] };
  }
  return null;
}

function pageLabel(p) {
  if (titles.has(p)) return titles.get(p);
  if (p === '/') return '첫 화면 (전국)';
  if (p.startsWith('/admin/')) return '관리자 화면';
  if (p.startsWith('/events/')) return `지난 행사 ${p.slice(8, -1)}`;
  const f = landingFilter(p);
  if (f) {
    try {
      return listHeading({ ...f, today: new Date().toISOString().slice(0, 10) });
    } catch {}
  }
  return p;
}

const REF_NAMES = [
  [/(^|\.)google\./, '구글'],
  [/(^|\.)naver\.com$/, '네이버'],
  [/(^|\.)daum\.net$/, '다음'],
  [/(^|\.)kakao\.com$/, '카카오'],
  [/(^|\.)bing\.com$/, '빙'],
  [/(^|\.)instagram\.com$/, '인스타그램'],
  [/(^|\.)facebook\.com$/, '페이스북'],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'X(트위터)'],
  [/(^|\.)youtube\.com$/, '유튜브'],
];
function refLabel(h) {
  const hit = REF_NAMES.find(([re]) => re.test(h));
  return hit ? `${hit[1]} · ${h}` : h;
}

const countryNames = (() => {
  try {
    return new Intl.DisplayNames(['ko'], { type: 'region' });
  } catch {
    return null;
  }
})();
const countryName = (c) => (countryNames && /^[A-Z]{2}$/.test(c) ? countryNames.of(c) : c);

// Cloudflare가 알려 주는 지역 이름(영문)을 시·도 이름으로.
const REGION_KO = {
  Seoul: '서울',
  Busan: '부산',
  Daegu: '대구',
  Incheon: '인천',
  Gwangju: '광주',
  Daejeon: '대전',
  Ulsan: '울산',
  Sejong: '세종',
  'Sejong-si': '세종',
  'Gyeonggi-do': '경기',
  Gyeonggi: '경기',
  'Gangwon-do': '강원',
  Gangwon: '강원',
  'Chungcheongbuk-do': '충북',
  'North Chungcheong': '충북',
  'Chungcheongnam-do': '충남',
  'South Chungcheong': '충남',
  'Jeollabuk-do': '전북',
  'North Jeolla': '전북',
  Jeonbuk: '전북',
  'Jeollanam-do': '전남',
  'South Jeolla': '전남',
  'Gyeongsangbuk-do': '경북',
  'North Gyeongsang': '경북',
  'Gyeongsangnam-do': '경남',
  'South Gyeongsang': '경남',
  'Jeju-do': '제주',
  Jeju: '제주',
};

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => stats && render(), 150);
});

start().catch(() => show('login'));

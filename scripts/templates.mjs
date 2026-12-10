// 빌드 때 만드는 HTML 페이지 템플릿. root는 페이지 위치에서 사이트 맨 위까지의 상대 경로('./', '../../').
import config from '../site.config.mjs';
import { esc, renderCard, statsRow, eventPath, placeLabel, landingPath, listHeading } from '../src/assets/lib/render.js';
import { CATEGORIES, PERIODS, formatRange, hasLocation, eventStatus, periodRange, monthRange } from '../src/assets/lib/events.js';
import { REGIONS, REGION_BY_SLUG, cityLabel, isCityName } from '../src/assets/lib/regions.js';
import { renderHot } from '../src/assets/lib/hot.js';
import { LANGS } from '../src/assets/lib/i18n.js';
import { KEYWORDS, KEYWORD_BY_SLUG, seasonalKeywords } from '../src/assets/lib/keywords.js';

function abs(path) {
  return `${config.siteUrl}/${path}`;
}

// 링크를 카톡·SNS에 공유할 때 보이는 대표 이미지(1200×630). 행사 페이지는 행사 사진이 있으면 그 사진을 쓴다.
const OG_IMAGE = 'assets/og.png';

export function layout({ root, path, canonical = path, title, description, body, head = '', scripts = '', noindex, sources, bodyAttrs = '', image = '', search = false, ogType = 'website' }) {
  const fullTitle = title.startsWith(config.siteName) ? title : `${title} | ${config.siteName}`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<link rel="canonical" href="${esc(abs(canonical))}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(config.siteName)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(abs(path))}">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="${esc(image || abs(OG_IMAGE))}">
${image ? '' : '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f7f4f0">
${config.verification?.naver ? `<meta name="naver-site-verification" content="${esc(config.verification.naver)}">\n` : ''}<link rel="alternate" type="application/rss+xml" title="${esc(config.siteName)} 새 행사" href="${esc(abs('rss.xml'))}">\n<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${root}assets/styles.css">
<script>${LANG_BOOT}</script>
${head}
</head>
<body data-root="${root}" ${bodyAttrs}>
<a class="skip" href="#main">본문 바로가기</a>
${sources.includes('sample') ? '<p class="sample-note">미리보기: 지금은 샘플 데이터예요. 날짜와 내용은 실제와 다를 수 있어요.</p>\n' : ''}<header class="topbar">
  <a class="brand" href="${root}"><img src="${root}assets/icon.svg" alt="" width="28" height="28"><span>${esc(config.siteName)}</span></a>
  ${langPicker()}
  ${search ? '<button type="button" id="search-toggle" class="search-toggle" aria-label="행사 검색" aria-controls="q" aria-expanded="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>' : ''}
  <p class="tagline"><span class="hook">${esc(config.hook)}</span> <span class="tagline-text">${esc(config.tagline)}</span></p>
</header>
${body}
${footer({ root, sources })}
<script type="module" src="${root}assets/lang.js"></script>
${scripts}
<script src="${root}assets/season.js" defer></script>
<script type="module" src="${root}assets/stats.js"></script>
<script src="${root}assets/track.js" defer></script>
</body>
</html>
`;
}

// 오른쪽 위 언어 선택. 고른 언어는 assets/lang.js가 화면 글자에 적용한다(페이지 원문은 한국어 그대로).
function langPicker() {
  return `<div class="lang" id="lang"><button type="button" class="lang-btn" id="lang-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="lang-menu" aria-label="언어 선택 · Language"><span class="lang-ico" aria-hidden="true">🌐</span><span id="lang-cur">한국어</span><svg class="lang-caret" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button><ul class="lang-menu" id="lang-menu" role="listbox" aria-label="Language" hidden>${LANGS.map(
    (l) => `<li role="option" tabindex="-1" data-lang="${l.code}" lang="${l.html}" aria-selected="${l.code === 'ko'}">${esc(l.label)}</li>`,
  ).join('')}</ul></div>`;
}

// 한국어가 아닌 언어를 골라 둔 방문자에게는 번역이 끝날 때까지 한국어 글이 번쩍 보이지 않게 잠깐 가린다(최대 1.5초).
const LANG_BOOT = `try{var l=new URLSearchParams(location.search).get('lang')||localStorage.getItem('festanow:lang');if(/^(en|zh|ja)/.test(l||'')){var d=document.documentElement;d.classList.add('i18n-wait');setTimeout(function(){d.classList.remove('i18n-wait')},1500)}}catch(e){}`;

// 검색엔진이 모든 목록 페이지를 찾아갈 수 있도록 바닥글에 링크를 모아 둔다.
const TOPIC_LINKS = [
  [{ near: true }, '내 주변 축제'],
  [{ period: 'weekend' }, '이번 주말 축제·공연'],
  [{ period: 'month' }, '이달의 축제·공연·전시'],
  ...Object.entries(CATEGORIES).map(([category, name]) => [{ category }, `전국 ${name}`]),
  ...KEYWORDS.map((k) => [{ tag: k.slug }, `#${k.name} 축제`]),
];

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

function footer({ root, sources }) {
  const notes = sources.map((s) => config.attributions[s]).filter(Boolean);
  return `<footer class="footer">
  <nav aria-label="테마별 행사">
    <h2>테마별 행사</h2>
    <ul class="region-links">${TOPIC_LINKS.map(([f, t]) => `<li><a href="${root}${landingPath(f)}">${esc(t)}</a></li>`).join('')}</ul>
  </nav>
  <nav aria-label="월별 축제">
    <h2>월별 축제</h2>
    <ul class="region-links">${MONTHS.map((m) => `<li><a href="${root}${landingPath({ month: m })}">${m}월 축제</a></li>`).join('')}</ul>
  </nav>
  <nav aria-label="지역별 행사">
    <h2>지역별 축제·공연</h2>
    <ul class="region-links">${REGIONS.map((r) => `<li><a href="${root}region/${r.slug}/">${esc(r.searchName)} 축제</a></li>`).join('')}</ul>
  </nav>
  ${notes.map((n) => `<p class="attribution">${esc(n)}</p>`).join('\n  ')}
  <p class="attribution">지도: &copy; OpenStreetMap contributors</p>
  <p class="attribution">날씨: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p>
  ${contact()}
  <p class="copyright">&copy; ${new Date().getFullYear()} ${esc(config.siteName)}</p>
</footer>`;
}

// 사업자 정보 대신 이메일과 문의하기 버튼만 둔다. 행사 정보가 틀렸다는 제보도 여기로 받는다.
function contact() {
  const email = config.contactEmail;
  if (!email) return '';
  const subject = encodeURIComponent(`[${config.siteName}] 문의`);
  return `<div class="contact">
    <span>문의·제보 <a href="mailto:${esc(email)}">${esc(email)}</a></span>
    <a class="contact-btn" href="mailto:${esc(email)}?subject=${subject}">문의하기</a>
  </div>`;
}

// 지역·기간·종류는 모두 눌러서 고르는 칸(select). 기본값이 아닌 걸 고르면 칸이 분홍으로 바뀐다.
function picker(id, label, items, selected) {
  const value = items.some(([v]) => v === selected) ? selected : items[0][0];
  return `<select id="${id}" aria-label="${label}"${value !== items[0][0] ? ' class="is-set"' : ''}>${items
    .map(([v, t]) => `<option value="${v}"${v === value ? ' selected' : ''}>${esc(t)}</option>`)
    .join('')}</select>`;
}

// 첫 화면과 지역별 페이지가 같이 쓰는 지도+목록 화면.
// region·category·period가 있으면 "서울 축제", "이번 주말"처럼 조건이 미리 걸린 검색어 맞춤 페이지가 된다.
// cities: 지역 페이지 아래에 잇는 시·군·구 목록([이름, 행사 수]).
export function appPage({ root, path, region = '', city = '', category = '', period = 'all', month = 0, tag = '', near = false, events, cities = [], hot = [], kfesIds = new Set(), keywordEvents = events, today, sources, noindex }) {
  const r = region ? REGION_BY_SLUG[region] : null;
  const f = { region, city, category, period, month, tag, near };
  const heading = listHeading({ ...f, today });
  const isHome = !region && !category && period === 'all' && !tag && !month && !near;
  const description = isHome ? config.description : landingDescription({ r, ...f, today });
  const title = landingTitle({ r, ...f, heading, isHome, today });
  // "이달의 행사"는 그달 월별 페이지(10월 축제)와 내용이 같아, 검색엔진에는 월별 페이지를 대표 주소로 알린다.
  const canonical = !region && !category && period === 'month' ? landingPath({ month: Number(today.slice(5, 7)) }) : path;
  const place = r && city ? cityLabel(r.slug, city) : r ? r.searchName : '';
  const intro = near
    ? `<p class="intro">지금 있는 곳에서 가까운 축제·공연·전시를 가까운 순으로 보여 드려요. 위치 사용을 허용하면 바로 정렬되고, 위치는 이 기기에서만 쓰고 저장하지 않아요.</p>`
    : place && !category && !month && period === 'all'
      ? `<p class="intro">${esc(place)} 가볼만한곳을 찾는다면 지금 열리는 ${esc(place)} 축제·공연·전시부터 확인해 보세요. 이번 주말 갈 만한 곳과 무료 행사까지 지도와 목록으로 모았어요.</p>`
      : '';
  const list = events.slice(0, 60).map((e) => renderCard(e, { root, today })).join('\n');
  // 검색창 옆에 지역·기간·종류 고르는 칸을 한 줄로 둔다(모바일은 검색창이 접혀 세 칸만 보인다).
  const body = `<section class="filters" aria-label="검색 조건">
  <div class="search-row">
    <input type="search" id="q" placeholder="행사 이름, 장소로 검색" aria-label="행사 검색" enterkeyhint="search" autocomplete="off">
    ${picker('region', '지역', [['', '전국'], ...REGIONS.map((x) => [x.slug, x.name])], region)}
    ${picker('period', '기간', [['all', '전체 기간'], ...Object.entries(PERIODS).filter(([v]) => v !== 'all')], period)}
    ${picker('category', '종류', [['', '모든 종류'], ...Object.entries(CATEGORIES)], category)}
  </div>
</section>
<div class="view-toggle" role="tablist" aria-label="보기 방식">
  <button type="button" role="tab" data-view="list" aria-selected="true">목록</button>
  <button type="button" role="tab" data-view="map" aria-selected="false">지도</button>
</div>
<main id="main" class="layout" data-view="list">
  <section class="list-pane" aria-labelledby="heading">
    <h1 id="heading">${esc(heading)}</h1>
    ${intro}<p id="count" class="count" aria-live="polite">${events.length}개 행사</p>
    ${isHome || tag ? keywordNav({ root, events: keywordEvents, today, current: tag }) : ''}
    ${tag ? '' : topicNav({ root, ...f, today })}
    ${cityNav({ root, region, city, cities })}
    <section id="hot" class="hot" aria-labelledby="hot-title"${hot.length ? '' : ' hidden'}>
      <header class="hot-head"><h2 id="hot-title">🔥 지금 많이 찾는 축제</h2><span class="hot-sub">${hotLabel(hot, kfesIds)}</span></header>
      <div class="hot-track at-start">
        <ol id="hot-list" class="hot-list">${renderHot(hot, { root, today })}</ol>
        <button type="button" class="hot-nav hot-prev" aria-label="이전 축제" hidden></button>
        <button type="button" class="hot-nav hot-next" aria-label="다음 축제" hidden></button>
      </div>
    </section>
    <div id="wx-strip" class="wx-strip" hidden></div>
    <div class="filter-extra">
      <label class="toggle"><input type="checkbox" id="free"> 무료만</label>
      <button type="button" id="near" class="near-btn" aria-pressed="false">📍 내 주변 순으로</button>
    </div>
    <ul id="list" class="cards">
${list}
    </ul>
    <div id="empty" class="empty" hidden>
      <p>조건에 맞는 행사가 없어요.</p>
      <button type="button" id="reset" class="btn">조건 초기화</button>
    </div>
  </section>
  <div id="splitter" class="splitter" role="separator" aria-orientation="vertical" aria-controls="main" aria-label="목록과 지도 크기 조절" title="끌어서 목록·지도 크기 조절 (두 번 누르면 처음 크기)" tabindex="0" hidden></div>
  <section class="map-pane" aria-label="행사 지도">
    <div id="map"></div>
  </section>
  <aside class="ad-pane" aria-label="${config.showAds ? '날씨와 광고' : '날씨'}">
    <section id="wx" class="wx-card" aria-label="날씨 예보" hidden></section>
    ${config.showAds ? `<div class="ad-slot ad-tall"><span class="ad-label">AD</span><p>광고 배너 자리<br><small>300 × 600</small></p></div>
    <div class="ad-slot ad-square"><span class="ad-label">AD</span><p>광고 배너 자리<br><small>300 × 250</small></p></div>` : ''}
  </aside>
</main>`;
  const head = `<link rel="stylesheet" href="${root}assets/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="${root}assets/vendor/leaflet/MarkerCluster.css">
<link rel="stylesheet" href="${root}assets/vendor/leaflet/MarkerCluster.Default.css">
<link rel="preload" href="${root}data/events.json" as="fetch" crossorigin>
<script type="application/ld+json">${jsonLd({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: config.siteName,
    alternateName: config.alternateNames,
    url: abs(''),
  })}</script>`;
  const scripts = `<script>window.SITE_TILES=${JSON.stringify(config.tiles)}</script>
<script src="${root}assets/vendor/leaflet/leaflet.js" defer></script>
<script src="${root}assets/vendor/leaflet/leaflet.markercluster.js" defer></script>
<script type="module" src="${root}assets/app.js"></script>`;
  return layout({
    root,
    path,
    canonical,
    title,
    description,
    body,
    head,
    scripts,
    noindex,
    sources,
    search: true,
    bodyAttrs: `data-page="app" data-preset-region="${region}" data-preset-city="${esc(city)}" data-preset-category="${category}" data-preset-period="${period}" data-preset-month="${month || ''}" data-preset-tag="${tag}"${near ? ' data-preset-near="1"' : ''}`,
  });
}

// 행사 내용 목록: 한 줄이 한 항목. 줄 앞의 -, ·, ○, ▶ 같은 표시는 떼고, 공연·출연 줄은 🎤로 강조한다.
const STAR_LINE = /공연|출연|가수|초대|콘서트|라인업|버스킹|밴드|DJ|뮤지컬|마술|퍼포먼스|쇼\b/i;
function programBlock(title, text, cls) {
  const items = String(text || '')
    .split(/\n+/)
    .map((x) => x.replace(/^[\s\-–·•○●◎◇◆□■▶▷►※*]+/, '').trim())
    .filter(Boolean);
  if (!items.length) return '';
  return `<section class="${cls}" aria-label="${title}"><h2>${title}</h2><ul>${items
    .map((x) => `<li${STAR_LINE.test(x) ? ' class="star"' : ''}>${esc(x)}</li>`)
    .join('')}</ul></section>`;
}

function weekendLabel(today) {
  const { from, to } = periodRange('weekend', today);
  return formatRange(from, to);
}

// 검색 결과에 보이는 제목. 사람들이 치는 검색어(전국 축제, 강원도 축제, 11월 축제, 강릉 축제, 내 주변 축제)를 앞에 두고 연도를 붙인다.
function landingTitle({ r, city, category, period, month, tag, near, heading, isHome, today }) {
  const year = today.slice(0, 4);
  if (isHome) return `전국 축제 일정 ${year} · 축제·공연·전시 지도`;
  if (tag) return heading;
  if (near) return '내 주변 축제 · 지금 가까운 축제·공연·전시 찾기';
  const what = category ? CATEGORIES[category] : '축제';
  if (r && city) return `${cityLabel(r.slug, city)} ${what} 일정 ${year} · ${cityLabel(r.slug, city)} 가볼만한곳 축제·공연·전시`;
  if (month) {
    const y = monthRange(month, today).year;
    return r ? `${y}년 ${month}월 ${r.searchName} 축제 일정 · ${month}월 ${r.searchName} 가볼만한곳` : `${y}년 ${month}월 축제 일정 · 전국 ${month}월 축제·공연·전시`;
  }
  if (period === 'weekend') return `${heading} (${weekendLabel(today)})`;
  if (period === 'month') return `${Number(today.slice(5, 7))}월 축제 일정 ${year} · 이달의 전국 축제·공연·전시`;
  if (r && !category) return `${r.searchName} 축제 일정 ${year} · ${r.searchName} 가볼만한곳 축제·공연·전시`;
  if (r && category === 'festival') return `${r.searchName} 축제 ${year} · ${r.fullName} 지역 축제 모음`;
  if (r) return `${r.searchName} ${what} 일정 ${year} · ${r.fullName}`;
  return `전국 ${what} 일정 ${year}`;
}

function landingDescription({ r, city, category, period, month, tag, near, today }) {
  if (tag) return `${KEYWORD_BY_SLUG[tag].name} 테마로 고른 전국 축제·행사 일정을 지도와 목록으로 확인하세요. 지금 열리는 행사와 곧 시작하는 행사를 한눈에 볼 수 있어요.`;
  if (near) return '내 위치에서 가까운 축제, 공연, 전시를 가까운 순으로 찾아보세요. 지금 열리는 행사와 이번 주말 갈 만한 곳, 무료 행사까지 지도와 목록으로 한눈에 볼 수 있어요.';
  const where = r && city ? `${r.fullName} ${city}에서` : r ? `${r.fullName}(${r.searchName})에서` : '전국에서';
  const what = category ? CATEGORIES[category] : '축제, 공연, 전시';
  const when = month
    ? `${monthRange(month, today).year}년 ${month}월에 `
    : period === 'weekend'
      ? `이번 주말(${weekendLabel(today)}) `
      : period === 'month'
        ? `${Number(today.slice(5, 7))}월 한 달 동안 `
        : '';
  const place = r && city ? cityLabel(r.slug, city) : r ? r.searchName : '';
  const lead = place ? `${place} 가볼만한곳, ${place} 축제를 찾고 있다면 여기서. ` : '';
  return `${lead}${when}${where} 열리는 ${what} 일정을 지도와 목록으로 확인하세요. 진행 중인 행사, 곧 시작하는 행사, 무료 행사까지 한눈에 볼 수 있어요.`;
}

// 순위 출처 표시: 모두 관광공사 순위면 그렇게, 블로그 순위가 섞이면 둘 다 적는다.
function hotLabel(hot, kfesIds) {
  const k = hot.filter((e) => kfesIds.has(e.id)).length;
  if (k && k === hot.length) return '한국관광공사 · 많이 본 순';
  if (k) return '관광공사 많이 본 순 · 블로그 글 수';
  return '블로그 글 수 · 최근 7일';
}

// 추천 축제 키워드(한국관광공사 축제 페이지처럼 계절에 맞는 주제). 지금 보는 키워드는 강조한다.
function keywordNav({ root, events, today, current }) {
  const list = seasonalKeywords(events, today);
  if (current && !list.some((k) => k.slug === current)) list.unshift({ ...KEYWORD_BY_SLUG[current], count: 0 });
  if (!list.length) return '';
  return `<nav class="keywords" aria-labelledby="kw-title"><h2 id="kw-title">추천 축제 <b>키워드</b></h2><ul>${list
    .map((k) => `<li><a href="${root}${landingPath({ tag: k.slug })}"${k.slug === current ? ' aria-current="page"' : ''}>#${esc(k.name)}</a></li>`)
    .join('')}</ul></nav>`;
}

// 목록 위 바로가기: 지금 페이지와 이웃한 검색어 맞춤 페이지(같은 지역의 종류별, 이번 주말)를 잇는다.
// 앞으로 석 달(이번 달 포함)은 월별 페이지로 바로 잇는다.
function topicNav({ root, region, city, category, period, month, near, today }) {
  const r = region ? REGION_BY_SLUG[region] : null;
  const place = r ? r.searchName : '전국';
  const m0 = Number(today.slice(5, 7));
  const months = [0, 1, 2].map((i) => ((m0 - 1 + i) % 12) + 1);
  const links = [
    ...(r ? [] : [[{ near: true }, '내 주변 축제']]),
    [{ region, period: 'weekend' }, `${place} 이번 주말`],
    ...months.map((m) => [{ region, month: m }, `${r ? place + ' ' : ''}${m}월 축제`]),
    ...Object.entries(CATEGORIES).map(([c, name]) => [{ region, category: c }, `${place} ${name}`]),
  ].filter(([f]) => city || !((f.category || '') === category && (f.period || 'all') === period && (f.month || 0) === month && Boolean(f.near) === near));
  return `<nav class="topic-links" aria-label="바로가기"><ul>${links
    .map(([f, t]) => `<li><a href="${root}${landingPath(f)}">${esc(t)}</a></li>`)
    .join('')}</ul></nav>`;
}

// 지역 페이지 아래 시·군·구 바로가기("강릉 축제", "부산 해운대구 축제").
function cityNav({ root, region, city, cities }) {
  if (!region || !cities.length) return '';
  return `<nav class="topic-links city-links" aria-label="시·군·구별 행사"><ul>${cities
    .map(([c]) => `<li><a href="${root}${landingPath({ region, city: c })}"${c === city ? ' aria-current="page"' : ''}>${esc(cityLabel(region, c))}</a></li>`)
    .join('')}</ul></nav>`;
}

function jsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function eventJsonLd(e) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': e.category === 'festival' ? 'Festival' : e.category === 'exhibition' ? 'ExhibitionEvent' : 'Event',
    name: e.title,
    startDate: e.startDate,
    endDate: e.endDate,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    isAccessibleForFree: !!e.isFree,
    location: {
      '@type': 'Place',
      name: e.venue,
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'KR',
        addressRegion: REGION_BY_SLUG[e.region].fullName,
        ...(e.city ? { addressLocality: e.city } : {}),
        ...(e.address ? { streetAddress: e.address } : {}),
      },
      ...(hasLocation(e) ? { geo: { '@type': 'GeoCoordinates', latitude: e.lat, longitude: e.lng } } : {}),
    },
  };
  if (e.description) ld.description = e.description;
  if (e.image?.url) ld.image = [e.image.url];
  // url은 이 상세 페이지(검색엔진이 행사와 페이지를 짝지을 수 있게), 공식 누리집은 sameAs로 둔다.
  ld.url = abs(eventPath(e));
  if (e.url) ld.sameAs = e.url;
  if (e.isFree) ld.offers = { '@type': 'Offer', price: 0, priceCurrency: 'KRW', availability: 'https://schema.org/InStock', url: abs(eventPath(e)) };
  return jsonLd(ld);
}

// 검색 결과에 "페스타나우 › 강원 › 강원 축제"처럼 위치가 보이게 하는 빵부스러기 구조화 데이터.
function breadcrumbLd(items) {
  return jsonLd({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })),
  });
}

// 상세 페이지 제목: 사람들이 치는 "OO축제 2026 일정"이 앞에 오게, 이름에 연도가 없으면 연도를 붙인다.
export function eventTitle(e) {
  const year = e.startDate.slice(0, 4);
  const named = e.title.includes(year) || e.title.includes(`${year.slice(2)}년`) ? e.title : `${e.title} ${year}`;
  const md = (d) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  const when = e.startDate === e.endDate ? md(e.startDate) : `${md(e.startDate)}~${md(e.endDate)}`;
  return `${named} 일정·장소 (${when})`;
}

// 방문 후기: 목록과 글쓰기 칸. 실제 내용은 assets/reviews.js가 /api/reviews에서 불러온다.
// API가 없으면(로컬 미리보기 등) 스크립트가 이 칸을 숨긴 채로 둔다.
function reviewsBlock(e) {
  const site = config.turnstileSiteKey;
  return `<section class="reviews" id="reviews" data-event="${esc(e.id)}" hidden>
    <h2>방문 후기 <span class="rv-count" id="rv-count"></span></h2>
    <form class="rv-form" id="rv-form" novalidate>
      <div class="rv-stars" role="radiogroup" aria-label="별점(선택)">${[5, 4, 3, 2, 1]
        .map((n) => `<label><input type="radio" name="rating" value="${n}"><span aria-hidden="true">★</span><span class="sr">${n}점</span></label>`)
        .join('')}</div>
      <textarea name="text" rows="3" maxlength="1000" required placeholder="다녀온 후기, 꿀팁(주차·먹거리·사람 많은 시간)을 남겨 주세요."></textarea>
      <div class="rv-photos" id="rv-previews"></div>
      <div class="rv-row">
        <label class="btn rv-add">📷 사진 <small>(3장까지)</small><input type="file" id="rv-file" accept="image/*" multiple hidden></label>
        <input name="nickname" maxlength="20" placeholder="닉네임" autocomplete="nickname">
        <input name="password" type="password" minlength="4" maxlength="32" required placeholder="비밀번호(삭제용)" autocomplete="new-password">
        <input name="website" class="rv-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div>
      ${site ? `<div class="cf-turnstile" data-sitekey="${esc(site)}" data-size="flexible"></div>` : ''}
      <div class="rv-row rv-submit"><p class="rv-msg" id="rv-msg" role="status"></p><button type="submit" class="btn primary">후기 올리기</button></div>
    </form>
    <ul class="rv-list" id="rv-list"></ul>
  </section>${site ? '\n  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ''}`;
}

export function eventPage({ e, related, today, sources, noindex }) {
  const root = '../../';
  const r = REGION_BY_SLUG[e.region];
  const status = eventStatus(e, today);
  const ended = status.key === 'ended';
  const dateText = formatRange(e.startDate, e.endDate, true);
  const summary = e.description ? e.description.replace(/\s+/g, ' ').slice(0, 110) + (e.description.length > 110 ? '…' : '') : '';
  // 지역 검색어("홍천 가볼만한곳", "강원도 축제")로도 이 페이지가 잡히게 설명과 본문 링크에 넣는다.
  const hasCity = isCityName(e.region, e.city);
  const place = hasCity ? cityLabel(e.region, e.city) : r.searchName;
  const description = `${dateText} ${placeLabel(e)}. ${summary || `${r.name}에서 열리는 ${CATEGORIES[e.category]} 정보와 위치를 확인하세요.`} ${place} 가볼만한곳·${r.searchName} 축제 정보.`;
  const placeLinks = `<nav class="topic-links place-links" aria-label="이 지역 더 보기"><ul>${[
    ...(hasCity ? [[landingPath({ region: r.slug, city: e.city }), `${place} 가볼만한곳`]] : []),
    [`region/${r.slug}/`, `${r.searchName} 가볼만한곳`],
    [landingPath({ region: r.slug, category: 'festival' }), `${r.searchName} 축제`],
    [landingPath({ region: r.slug, period: 'weekend' }), `${r.searchName} 이번 주말`],
  ]
    .map(([href, t]) => `<li><a href="${root}${href}">${esc(t)}</a></li>`)
    .join('')}</ul></nav>`;
  // 행사 내용(프로그램·출연진)이 가장 중요해서 크게 보여 주고, 긴 개요는 접어 둔다.
  const overview = !e.description
    ? ''
    : e.description.length < 20
      ? `<p class="desc">${esc(e.description)}</p>`
      : `<details class="overview"><summary><b>행사 소개</b><span class="ov-preview">${esc(e.description.replace(/\s+/g, ' ').slice(0, 60))}…</span></summary>${e.description
          .split(/\n+/)
          .map((x) => x.trim())
          .filter(Boolean)
          .map((x) => `<p>${esc(x)}</p>`)
          .join('')}</details>`;
  const program = programBlock('행사 내용', e.program, 'program');
  const subevent = programBlock('부대 행사', e.subevent, 'subevent');
  const mapQuery = encodeURIComponent(`${e.venue} ${e.address || r.name}`.trim());
  const kakao = hasLocation(e)
    ? `https://map.kakao.com/link/to/${encodeURIComponent(e.venue || e.title)},${e.lat},${e.lng}`
    : `https://map.kakao.com/?q=${mapQuery}`;
  const naver = `https://map.naver.com/p/search/${mapQuery}`;
  const rows = [
    ['기간', dateText],
    ['시간', e.time],
    ['장소', e.venue],
    ['주소', e.address],
    ['요금', e.price || (e.isFree ? '무료' : '')],
  ].filter(([, v]) => v);
  const image = e.image?.url
    ? `<figure class="event-image"><img src="${esc(e.image.url)}" alt="${esc(e.title)} 대표 이미지" decoding="async"></figure>`
    : '';
  const body = `<main id="main" class="event">
  <nav class="crumbs" aria-label="위치"><a href="${root}">전국</a> › <a href="${root}region/${r.slug}/">${esc(r.name)}</a> › <a href="${root}${landingPath({ region: r.slug, category: e.category })}">${esc(r.name)} ${esc(CATEGORIES[e.category])}</a></nav>
  ${ended ? `<p class="ended-note">이 행사는 끝났어요. 아래에서 ${esc(r.name)}의 다른 행사를 찾아보세요.</p>` : ''}
  <article>
    <div class="card-tags"><span class="badge cat-${esc(e.category)}">${esc(CATEGORIES[e.category])}</span><span class="badge status-${status.key}" data-start="${e.startDate}" data-end="${e.endDate}" id="status">${esc(status.label)}</span>${e.isFree ? '<span class="badge free">무료</span>' : ''}</div>
    <h1>${esc(e.title)}</h1>
    ${statsRow(e.id, { big: true }).replace('data-stats=', 'data-view data-stats=')}
    ${image}
    ${program}
    <dl class="info">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${subevent}
    ${overview}
    <div class="actions">
      <a class="btn primary" href="${esc(kakao)}" target="_blank" rel="noopener">카카오맵 길찾기</a>
      <a class="btn" href="${esc(naver)}" target="_blank" rel="noopener">네이버 지도</a>
      ${e.url ? `<a class="btn" href="${esc(e.url)}" target="_blank" rel="noopener">공식·예매 정보</a>` : ''}
      <button type="button" class="btn" id="share">공유하기</button>
    </div>
    ${hasLocation(e) ? `<div id="mini-map" class="mini-map" data-lat="${e.lat}" data-lng="${e.lng}" data-title="${esc(e.title)}"></div>` : ''}
    <p class="note">일정과 요금은 주최 측 사정으로 바뀔 수 있어요. 방문 전에 공식 안내를 확인하세요.</p>
    ${placeLinks}
  </article>
  ${reviewsBlock(e)}
  ${
    related.length
      ? `<section class="related"><h2>${ended ? `지금 ${esc(r.name)}에서 열리는 행사` : `${esc(place)} 근처 가볼만한곳`}</h2><ul class="cards">${related
          .map((x) => renderCard(x, { root, today }))
          .join('\n')}</ul></section>`
      : ''
  }
</main>`;
  const crumbs = breadcrumbLd([
    [config.siteName, ''],
    [`${r.searchName} 축제`, `region/${r.slug}/`],
    [`${r.name} ${CATEGORIES[e.category]}`, landingPath({ region: r.slug, category: e.category })],
    [e.title, eventPath(e)],
  ]);
  const head = `${hasLocation(e) ? `<link rel="stylesheet" href="${root}assets/vendor/leaflet/leaflet.css">\n` : ''}<script type="application/ld+json">${eventJsonLd(e)}</script>
<script type="application/ld+json">${crumbs}</script>`;
  const scripts = `<script>window.SITE_TILES=${JSON.stringify(config.tiles)}</script>
${hasLocation(e) ? `<script src="${root}assets/vendor/leaflet/leaflet.js" defer></script>\n` : ''}<script type="module" src="${root}assets/event.js"></script>`;
  return layout({
    root,
    path: eventPath(e),
    title: eventTitle(e),
    ogType: 'article',
    description,
    body,
    head,
    scripts,
    noindex,
    sources,
    bodyAttrs: 'data-page="event"',
    image: e.image?.url || '',
  });
}

export function notFoundPage({ sources, siteRoot }) {
  // 404.html은 어느 경로에서든 보이므로 절대 경로를 쓴다.
  return layout({
    root: siteRoot,
    path: '404.html',
    title: '페이지를 찾을 수 없어요',
    description: config.description,
    body: `<main id="main" class="event"><h1>페이지를 찾을 수 없어요</h1><p>행사가 끝나 정보가 내려갔을 수 있어요.</p><p><a class="btn primary" href="${siteRoot}">전체 행사 보기</a></p></main>`,
    noindex: true,
    sources,
  });
}

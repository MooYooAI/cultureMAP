// 오른쪽 위 언어 선택(한국어·English·中文·日本語).
// 고른 언어는 이 기기에 저장되고(다음 방문·다른 페이지에도 유지), 주소에 ?lang=en 을 붙여 열어도 된다.
// 페이지 글은 한국어 그대로 두고 화면에 보이는 글자만 바꾸므로, 목록·지도·날씨가 다시 그려질 때도 따라서 바꾼다.
import { translate, normalizeLang, googleTranslateUrl, LANGS, NOTE } from './lib/i18n.js';

const KEY = 'festanow:lang';
const ATTRS = ['placeholder', 'aria-label', 'title'];
// 데이터에서 오는 글(행사 이름·소개·출처 문구)과 언어 칸 자체는 건드리지 않는다.
const SKIP = 'script, style, noscript, #lang, .card-title, .hot-title, .event article > h1, .program li, .subevent li, .overview p, .ov-preview, .desc, .city-links, .leaflet-control-attribution, .i18n-note';
const WEEKDAY_CTX = '.wx-week';
const PLACE_CTX = '.card-place, .popup span, .hot-meta';

const texts = new WeakMap(); // 텍스트 노드 → { orig, out }
const attrs = new WeakMap(); // 요소 → { [속성]: { orig, out } }
let lang = 'ko';
let observer = null;

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function save(value) {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // 저장소를 못 쓰면 이 페이지에서만 바뀐다.
  }
}

function skipped(el) {
  return !el || el.closest(SKIP);
}

function doText(node) {
  const el = node.parentElement;
  if (skipped(el)) return;
  const prev = texts.get(node);
  // 화면 코드가 글자를 새로 쓴 경우(우리가 바꾼 결과가 아니면) 그 글을 원문으로 본다.
  const orig = prev && node.nodeValue === prev.out ? prev.orig : node.nodeValue;
  const out = lang === 'ko' ? orig : translate(orig, lang, { weekday: !!el.closest(WEEKDAY_CTX), placePrefix: !!el.closest(PLACE_CTX) });
  if (out === orig && !prev) return;
  texts.set(node, { orig, out });
  if (node.nodeValue !== out) node.nodeValue = out;
}

function doAttrs(el) {
  if (skipped(el)) return;
  let saved = attrs.get(el);
  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (value == null) continue;
    const prev = saved?.[name];
    const orig = prev && value === prev.out ? prev.orig : value;
    const out = lang === 'ko' ? orig : translate(orig, lang);
    if (out === orig && !prev) continue;
    if (!saved) attrs.set(el, (saved = {}));
    saved[name] = { orig, out };
    if (value !== out) el.setAttribute(name, out);
  }
}

function walk(rootNode) {
  if (rootNode.nodeType === Node.TEXT_NODE) return doText(rootNode);
  if (rootNode.nodeType !== Node.ELEMENT_NODE) return;
  doAttrs(rootNode);
  const tw = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n);
    else doAttrs(n);
  }
}

function observe() {
  if (observer) return;
  observer = new MutationObserver((records) => {
    observer.disconnect();
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttrs(r.target);
    }
    connect();
  });
  connect();
}

function connect() {
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// 행사 이름·소개는 한국어라, 다른 언어일 때는 구글 번역으로 여는 링크를 위에 한 줄 둔다.
function note() {
  document.querySelector('.i18n-note')?.remove();
  if (lang === 'ko') return;
  const url = googleTranslateUrl(lang, location.href.replace(/([?&])lang=[^&]*&?/, '$1').replace(/[?&]$/, ''));
  const [text, link] = NOTE[lang];
  const p = document.createElement('p');
  p.className = 'i18n-note';
  p.lang = LANGS.find((l) => l.code === lang).html;
  p.append(`🌐 ${text} `);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  a.textContent = `${link} →`;
  p.append(a);
  document.querySelector('.topbar')?.after(p);
}

export function setLang(next, { persist = true } = {}) {
  lang = normalizeLang(next) || 'ko';
  if (persist) save(lang);
  document.documentElement.lang = LANGS.find((l) => l.code === lang).html;
  document.documentElement.dataset.lang = lang;
  const cur = document.getElementById('lang-cur');
  if (cur) cur.textContent = LANGS.find((l) => l.code === lang).label;
  for (const li of document.querySelectorAll('#lang-menu [data-lang]')) li.setAttribute('aria-selected', String(li.dataset.lang === lang));
  if (observer) observer.disconnect();
  walk(document.body);
  note();
  if (lang === 'ko') observer = null;
  else if (observer) connect();
  else observe();
  document.documentElement.classList.remove('i18n-wait');
}

// 화면 코드(알림창 등)에서 쓰는 번역.
window.festaT = (text) => translate(text, lang);


// 언어 메뉴: 버튼을 누르면 펼치고, 고르거나 바깥을 누르거나 Esc를 누르면 닫는다. 위아래 화살표로도 고를 수 있다.
const btn = document.getElementById('lang-btn');
const menu = document.getElementById('lang-menu');
const items = () => [...menu.querySelectorAll('[data-lang]')];

function openMenu(open, focus = true) {
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  if (open && focus) (items().find((li) => li.dataset.lang === lang) || items()[0]).focus();
}

function choose(li) {
  openMenu(false);
  btn.focus();
  if (li.dataset.lang !== lang) setLang(li.dataset.lang);
}

if (btn && menu) {
  btn.addEventListener('click', () => openMenu(menu.hidden));
  btn.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      openMenu(true);
    }
  });
  menu.addEventListener('click', (ev) => {
    const li = ev.target.closest('[data-lang]');
    if (li) choose(li);
  });
  menu.addEventListener('keydown', (ev) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      list[(i + (ev.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus();
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      if (i >= 0) choose(list[i]);
    } else if (ev.key === 'Escape' || ev.key === 'Tab') {
      openMenu(false);
      if (ev.key === 'Escape') btn.focus();
    }
  });
  document.addEventListener('click', (ev) => {
    if (!menu.hidden && !ev.target.closest('#lang')) openMenu(false, false);
  });
}

// 메뉴를 먼저 연결해 두고 번역을 적용한다. 번역 중 문제가 생겨도 메뉴는 눌리고, 가려 둔 화면도 다시 보인다.
const fromUrl = normalizeLang(new URLSearchParams(location.search).get('lang'));
try {
  setLang(fromUrl || normalizeLang(stored()) || 'ko', { persist: Boolean(fromUrl) });
} catch (err) {
  document.documentElement.classList.remove('i18n-wait');
  console.error(err);
}

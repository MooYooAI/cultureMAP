// 행사 상세 페이지의 방문 후기: 목록 불러오기, 글쓰기(사진은 올리기 전에 줄인다), 삭제, 신고.
const API = '/api';
const MAX_PHOTOS = 3;
const MAX_SIDE = 1280;
const MAX_BYTES = 1_400_000;

const box = document.getElementById('reviews');
if (box) init();

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) n.append(c);
  return n;
}

function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`;
  const d = new Date(iso);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
}

async function init() {
  const eventId = box.dataset.event;
  const list = document.getElementById('rv-list');
  const count = document.getElementById('rv-count');
  const formEl = document.getElementById('rv-form');
  const msg = document.getElementById('rv-msg');
  const fileInput = document.getElementById('rv-file');
  const previews = document.getElementById('rv-previews');
  let photos = []; // { blob, url }

  let reviews;
  try {
    const res = await fetch(`${API}/reviews?event=${encodeURIComponent(eventId)}&t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return; // API가 없으면 칸을 숨긴 채로 둔다
    reviews = (await res.json()).reviews;
  } catch {
    return;
  }
  box.hidden = false;

  const render = () => {
    count.textContent = reviews.length ? `${reviews.length}` : '';
    window.dispatchEvent(new CustomEvent('reviews:count', { detail: { id: eventId, count: reviews.length } }));
    list.replaceChildren(...(reviews.length ? reviews.map(item) : [el('li', { class: 'rv-empty' }, '아직 후기가 없어요. 첫 후기를 남겨 주세요! 🙌')]));
  };

  const item = (r) =>
    el(
      'li',
      { class: 'rv-item' },
      el(
        'div',
        { class: 'rv-head' },
        el('b', {}, r.nickname),
        r.rating ? el('span', { class: 'rv-rating', 'aria-label': `별점 ${r.rating}점` }, '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating)) : null,
        el('time', { datetime: r.createdAt }, timeAgo(r.createdAt)),
      ),
      el('p', { class: 'rv-text' }, r.text),
      r.photos.length
        ? el(
            'div',
            { class: 'rv-pics' },
            r.photos.map((k) => el('a', { href: `${API}/photos/${k}`, target: '_blank', rel: 'noopener' }, el('img', { src: `${API}/photos/${k}`, alt: '후기 사진', loading: 'lazy', decoding: 'async' }))),
          )
        : null,
      el(
        'div',
        { class: 'rv-tools' },
        el('button', { type: 'button', onclick: () => remove(r) }, '삭제'),
        el('button', { type: 'button', onclick: (ev) => report(r, ev.target) }, '신고'),
      ),
    );

  async function remove(r) {
    const password = prompt('후기를 쓸 때 정한 비밀번호를 넣어 주세요.');
    if (!password) return;
    const res = await fetch(`${API}/reviews/${r.id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 404) return alert(data.error || '지우지 못했어요.');
    reviews = reviews.filter((x) => x.id !== r.id);
    render();
  }

  async function report(r, btn) {
    if (!confirm('이 후기를 신고할까요? 신고가 여러 번 쌓이면 숨겨져요.')) return;
    await fetch(`${API}/reviews/${r.id}/report`, { method: 'POST' }).catch(() => {});
    btn.textContent = '신고됨';
    btn.disabled = true;
  }

  const drawPreviews = () =>
    previews.replaceChildren(
      ...photos.map((p, i) =>
        el(
          'span',
          { class: 'rv-thumb' },
          el('img', { src: p.url, alt: '' }),
          el('button', { type: 'button', 'aria-label': '사진 빼기', onclick: () => (URL.revokeObjectURL(p.url), photos.splice(i, 1), drawPreviews()) }, '×'),
        ),
      ),
    );

  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files].filter((f) => f.type.startsWith('image/'));
    fileInput.value = '';
    if (photos.length + files.length > MAX_PHOTOS) msg.textContent = `사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요.`;
    for (const f of files.slice(0, MAX_PHOTOS - photos.length)) {
      try {
        const blob = await shrink(f);
        photos.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        msg.textContent = '이 사진은 열 수 없어요. 다른 사진을 골라 주세요.';
      }
    }
    drawPreviews();
  });

  formEl.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(formEl);
    if (String(fd.get('text')).trim().length < 2) return (msg.textContent = '후기를 2글자 이상 적어 주세요.');
    if (String(fd.get('password')).length < 4) return (msg.textContent = '삭제할 때 쓸 비밀번호를 4글자 이상 정해 주세요.');
    fd.append('event', eventId);
    photos.forEach((p, i) => fd.append('photos', p.blob, `photo${i}.jpg`));
    const btn = formEl.querySelector('button[type=submit]');
    btn.disabled = true;
    msg.textContent = '올리는 중…';
    try {
      const res = await fetch(`${API}/reviews`, { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '올리지 못했어요. 잠시 뒤 다시 해 주세요.');
      reviews.unshift(data.review);
      render();
      const nick = fd.get('nickname');
      formEl.reset();
      formEl.nickname.value = nick || '';
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      photos = [];
      drawPreviews();
      msg.textContent = '후기를 올렸어요. 고마워요! 🎉';
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      btn.disabled = false;
      window.turnstile?.reset();
    }
  });

  render();
}

// 휴대폰 사진(수 MB)을 긴 변 1280px JPEG로 줄인다. 위치정보(EXIF)도 이때 함께 빠진다.
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('too big');
}

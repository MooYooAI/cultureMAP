// 가로로 넘기는 줄("지금 많이 찾는 축제")을 PC에서도 자연스럽게 넘기게 한다.
// - 스크롤바는 숨기고, 넘칠 때만 좌우 화살표와 가장자리 흐림을 보인다.
// - 마우스 휠(세로)을 가로 이동으로 바꾼다. 끝에 닿으면 휠은 다시 페이지(목록)를 내린다.
// - 마우스로 끌어서 넘길 수 있다. 끈 뒤에는 카드 링크가 눌리지 않는다.
// 터치는 브라우저 기본 밀기를 그대로 쓴다.
export function initHScroll(track) {
  const list = track?.querySelector('ol, ul');
  if (!list) return null;
  const prev = track.querySelector('.hot-prev');
  const next = track.querySelector('.hot-next');
  const EDGE = 2;

  function update() {
    const max = list.scrollWidth - list.clientWidth;
    const overflow = max > EDGE;
    track.classList.toggle('is-overflow', overflow);
    track.classList.toggle('at-start', list.scrollLeft <= EDGE);
    track.classList.toggle('at-end', list.scrollLeft >= max - EDGE);
    for (const b of [prev, next]) if (b) b.hidden = !overflow;
    if (prev) prev.disabled = list.scrollLeft <= EDGE;
    if (next) next.disabled = list.scrollLeft >= max - EDGE;
  }

  // 한 번에 보이는 너비의 80%쯤, 카드 단위로 맞춰 넘긴다
  function page(dir) {
    const item = list.querySelector('li');
    const step = item ? item.getBoundingClientRect().width + 8 : 160;
    const n = Math.max(1, Math.floor((list.clientWidth * 0.8) / step));
    list.scrollBy({ left: dir * n * step, behavior: 'smooth' });
  }
  prev?.addEventListener('click', () => { stopGlide(); page(-1); });
  next?.addEventListener('click', () => { stopGlide(); page(1); });

  // 휠: 부드럽게 따라가도록 목표 위치를 쌓아 두고 매 프레임 조금씩 다가간다
  // (scrollLeft는 화면 픽셀 단위로 반올림되므로 위치는 따로 소수로 들고 있는다)
  let target = null;
  let pos = 0;
  let raf = 0;
  function stopGlide() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    target = null;
  }
  function glide() {
    const diff = target - pos;
    if (Math.abs(diff) < 1.5) { list.scrollLeft = target; stopGlide(); return; }
    pos += diff * 0.25;
    list.scrollLeft = pos;
    raf = requestAnimationFrame(glide);
  }
  list.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // 트랙패드 가로 밀기는 그대로
    const max = list.scrollWidth - list.clientWidth;
    if (max <= EDGE) return;
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? list.clientWidth : 1;
    const from = target ?? list.scrollLeft;
    const to = Math.max(0, Math.min(max, from + e.deltaY * unit));
    if (to === from) return; // 끝에 닿았으면 페이지가 내려가게 둔다
    e.preventDefault();
    if (!raf) pos = list.scrollLeft;
    target = to;
    if (!raf) raf = requestAnimationFrame(glide);
  }, { passive: false });

  // 마우스 끌기
  let drag = null;
  let moved = false;
  list.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    stopGlide();
    drag = { x: e.clientX, left: list.scrollLeft, id: e.pointerId };
    moved = false;
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) < 6) return;
    if (!moved) {
      moved = true;
      list.setPointerCapture(e.pointerId);
      track.classList.add('dragging');
    }
    list.scrollLeft = drag.left - dx;
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    track.classList.remove('dragging');
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
  // 끌고 나서 손을 뗀 자리의 링크는 열지 않는다
  list.addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
  }, true);
  list.addEventListener('dragstart', (e) => e.preventDefault());

  list.addEventListener('scroll', update, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(update).observe(list);
  update();

  return {
    // 목록을 새로 그렸을 때(지역을 바꿨을 때) 처음으로 돌린다
    refresh(reset) {
      if (reset) { stopGlide(); list.scrollLeft = 0; }
      update();
    },
  };
}

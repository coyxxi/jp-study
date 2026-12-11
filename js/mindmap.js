/* 일본어 공부방 · 마인드맵 (지식 지도 · 공부일지 메모 · 자료 정리에서 같이 써요)
   node: { t: 글자, sub: 작은 글자, html: 직접 쓴 내용, cls: 'st-m|st-l|st-n|weak|chk|off|on', lang: 'ja', kids: [...], on: 누르면 할 일, title }
   PC: 가운데 뿌리에서 양쪽으로 가지가 퍼지는 그림 / 폰: 같은 내용을 접고 펴는 가지 목록 */
'use strict';
const mmPhone = () => window.innerWidth <= 760;
const mmEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function mmLabel(n) { return n.html || (mmEsc(n.t) + (n.sub ? ` <small>${mmEsc(n.sub)}</small>` : '')); }
/* 진행 막대 (익힘·학습 중·미학습) */
function mmBar(m, l, n) { const t = Math.max(1, m + l + n); return `<span class="mm-pb"><i style="width:${m / t * 100}%" class="m"></i><i style="width:${l / t * 100}%" class="l"></i></span>`; }

/* 어느 기기든 알아서: 폰이면 목록, PC면 그림 */
function mindView(tree, opts = {}) { return mmPhone() ? mindtree(tree, opts) : mindmap(tree, opts); }

function mindmap(tree, { gapX = 36, gapY = 8, pad = 24, sides = 'both' } = {}) {
  const box = h('div', { class: 'mm' });
  const inner = h('div', { class: 'mm-in' }); box.append(inner);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); inner.append(svg);
  const all = [];
  const mk = (n, d) => {
    const el = h(n.on ? 'button' : 'div', { class: 'mm-n ' + (d === 0 ? 'root ' : d === 1 ? 'd1 ' : '') + (n.cls || '') + (n.on ? ' click' : ''), lang: n.lang || null, title: n.title || null, html: mmLabel(n) });
    if (n.on) { el.type = 'button'; el.addEventListener('click', e => { if (e.target.closest('[data-act]')) return; n.on(e); }); }
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); n.act && n.act(b.dataset.act, e); }));
    inner.append(el); n._el = el; n._d = d; all.push(n); (n.kids || []).forEach(k => mk(k, d + 1));
  };
  mk(tree, 0);
  const layout = () => {
    if (!box.isConnected || !box.clientWidth) return;
    inner.style.transform = ''; box.style.height = '';
    all.forEach(n => { n._w = n._el.offsetWidth; n._h = n._el.offsetHeight; });
    const kids = tree.kids || [];
    let L = [], R = [];
    if (sides === 'right' || kids.length < 3) R = kids; else { const half = Math.ceil(kids.length / 2); R = kids.slice(0, half); L = kids.slice(half); }
    const hgt = n => n._sh = (n.kids && n.kids.length) ? Math.max(n._h, n.kids.reduce((a, k) => a + hgt(k), 0) + gapY * (n.kids.length - 1)) : n._h;
    const colW = {}; all.forEach(n => { if (n._d) colW[n._d] = Math.max(colW[n._d] || 0, n._w); });
    const place = (n, x, y, dir) => {
      n._x = dir > 0 ? x : x - n._w; n._y = y + n._sh / 2 - n._h / 2;
      let cy = y; const nx = dir > 0 ? x + colW[n._d] + gapX : x - colW[n._d] - gapX;
      (n.kids || []).forEach(k => { place(k, nx, cy, dir); cy += k._sh + gapY; });
    };
    const sideH = arr => arr.reduce((a, k) => a + hgt(k), 0) + gapY * Math.max(0, arr.length - 1);
    const hR = sideH(R), hL = sideH(L), H = Math.max(hR, hL, tree._h) + pad * 2;
    let leftW = 0; if (L.length) for (let d = 1; colW[d]; d++) leftW += colW[d] + gapX;
    const rootX = pad + leftW, cy = H / 2;
    tree._x = rootX; tree._y = cy - tree._h / 2;
    let y = cy - hR / 2; R.forEach(k => { place(k, rootX + tree._w + gapX, y, 1); y += k._sh + gapY; });
    y = cy - hL / 2; L.forEach(k => { place(k, rootX - gapX, y, -1); y += k._sh + gapY; });
    let W = 0; all.forEach(n => { n._el.style.left = n._x + 'px'; n._el.style.top = n._y + 'px'; W = Math.max(W, n._x + n._w); });
    W += pad; inner.style.width = W + 'px'; inner.style.height = H + 'px'; svg.setAttribute('width', W); svg.setAttribute('height', H);
    let p = '';
    const link = (a, b) => { const right = b._x > a._x; const x1 = right ? a._x + a._w : a._x, y1 = a._y + a._h / 2, x2 = right ? b._x : b._x + b._w, y2 = b._y + b._h / 2, mx = (x1 + x2) / 2; p += `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`; };
    all.forEach(n => (n.kids || []).forEach(k => link(n, k)));
    svg.innerHTML = p;
    // 카드보다 넓으면 한 화면에 들어오게 줄여요
    const avail = box.clientWidth - 2;
    if (W > avail) { const sc = Math.max(.55, avail / W); inner.style.transform = `scale(${sc})`; inner.style.transformOrigin = '0 0'; box.style.height = (H * sc + 2) + 'px'; }
  };
  box._layout = layout;
  // 화면에 붙은 뒤·크기가 바뀔 때 다시 그려요
  requestAnimationFrame(() => requestAnimationFrame(layout));
  if (window.ResizeObserver) { let last = 0; new ResizeObserver(() => { const w = box.clientWidth; if (w && w !== last) { last = w; layout(); } }).observe(box); }
  if (document.fonts?.ready) document.fonts.ready.then(layout);
  return box;
}

/* 폰: 접고 펴는 가지 목록 */
function mindtree(tree) {
  const box = h('div', { class: 'mt' });
  box.append(h('div', { class: 'mt-root' + (tree.on ? ' click' : ''), onclick: tree.on || null, html: mmEsc(tree.t) + (tree.sub ? `<small>${mmEsc(tree.sub)}</small>` : '') }));
  const leaf = (n, host) => {
    const el = h(n.on ? 'button' : 'div', { class: 'mt-lf ' + (n.cls || '') + (n.on ? ' click' : ''), lang: n.lang || null, title: n.title || null, html: n.mhtml || mmLabel(n) });
    if (n.on) { el.type = 'button'; el.addEventListener('click', e => { if (e.target.closest('[data-act]')) return; n.on(e); }); }
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); n.act && n.act(b.dataset.act, e); }));
    host.append(el);
    if (n.kids?.length) { const sub = h('div', { class: 'mt-kids' }); n.kids.forEach(c => leaf(c, sub)); host.append(sub); }
  };
  for (const k of tree.kids || []) {
    const d = h('details', { class: 'mt-br' + (k.cls ? ' ' + k.cls : '') });
    if (k.open) d.open = true;
    d.append(h('summary', { html: mmEsc(k.mt || k.t) + (k.msub ? `<small>${mmEsc(k.msub)}</small>` : '') }));
    if (k.onOpen) d.addEventListener('toggle', () => { if (d.open) k.onOpen(); });
    const kd = h('div', { class: 'mt-kids' });
    (k.kids || []).forEach(n => leaf(n, kd));
    if (!(k.kids || []).length && k.empty) kd.append(h('div', { class: 'muted sm' }, k.empty));
    d.append(kd); box.append(d);
  }
  return box;
}

/* 보기 바꾸기 버튼 줄: [마인드맵 | 글로 보기] + 범례 */
function mmViewBar(cur, opts, onPick, legend = true, extra = null) {
  return h('div', { class: 'mm-bar' },
    h('div', { class: 'mm-seg' }, opts.map(([k, t]) => h('button', { class: k === cur ? 'on' : '', onclick: () => onPick(k) }, t))),
    h('span', { class: 'sp' }), extra,
    legend ? h('div', { class: 'mm-leg' }, ...(legend === 'weak' ? [h('span', {}, h('i', { class: 'lg-w' }), '약점')] : []), h('span', {}, h('i', { class: 'lg-m' }), '익힘'), h('span', {}, h('i', { class: 'lg-l' }), '학습 중'), h('span', {}, h('i', { class: 'lg-n' }), '미학습')) : null);
}

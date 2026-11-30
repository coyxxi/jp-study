/* 일본어 공부방 · 문법 지도 (기능별 묶음 + 비교표 + 미니 대화) */
'use strict';
// data/gmap.json: { cats: [{ id, name, ids, cmp: [{p, feel, ex, ko}], tip, dlg: [{scene, used, lines: [{who, g, jp, ko}]}] }] }
// 일본어 표기: {漢字|かんじ} = 후리가나, [[…]] = 이 묶음 문법 하이라이트
let GMAP = null, GMAP_P = null;
function loadGmap() { return GMAP_P = GMAP_P || fetch('data/gmap.json').then(r => r.json()).then(d => (GMAP = d)).catch(() => (GMAP = { cats: [] })); }
const furiOn = () => studyPrefs.furi !== false;
function rubyHtml(s, furi = furiOn()) {
  const esc = String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/\[\[(.+?)\]\]/g, '<span class="ghl">$1</span>')
    .replace(/\{([^|{}]+)\|([^{}]*)\}/g, (_, b, r) => furi && r ? `<ruby>${b}<rt>${r}</rt></ruby>` : b);
}
const rubyPlain = s => String(s || '').replace(/\[\[|\]\]/g, '').replace(/\{([^|{}]+)\|[^{}]*\}/g, '$1');
function catStats(c) { let m = 0, l = 0; for (const id of c.ids) { const s = status(id); if (s === 'm') m++; else if (s === 'l') l++; } return { m, l, n: c.ids.length }; }
// 오늘의 묶음: 날짜마다 돌아가며 하나씩
function todayCat() { if (!GMAP?.cats?.length) return null; const d = Math.floor(new Date(App.today + 'T00:00:00').getTime() / 864e5); return GMAP.cats[d % GMAP.cats.length]; }

/* ---------- 홈: 오늘의 문법 묶음 한 줄 ---------- */
function gmapStrip() {
  const box = h('section', { class: 'card gstrip' });
  loadGmap().then(() => {
    const c = todayCat(); if (!c) { box.remove(); return; }
    const st = catStats(c);
    box.append(
      h('div', { class: 'gs-t' }, h('span', { class: 'gs-lab' }, '오늘의 문법 묶음'), h('b', {}, c.name), h('span', { class: 'gs-p', lang: 'ja' }, [...new Set(c.cmp.map(r => r.p.split(/ ↔ | \(/)[0]))].slice(0, 4).join(' · ')),
        h('span', { class: 'muted sm' }, `${st.n}개 중 익힘 ${st.m}`)),
      h('div', { class: 'gs-b' },
        h('button', { class: 'btn ghost sm', onclick: () => openGmap(c.id, 'dlg') }, '💬 대화 보기'),
        h('button', { class: 'btn sm', onclick: () => openGmap(c.id) }, '🗺 문법 지도')));
  });
  return box;
}

/* ---------- 문법 지도 화면 ---------- */
async function openGmap(catId, mode) {
  await loadGmap();
  const o = overlay('문법 지도');
  let cur = GMAP.cats.find(c => c.id === catId) || todayCat() || GMAP.cats[0];
  const tiles = h('div', { class: 'gm-grid' }), panel = h('div', { class: 'gm-panel' });
  o.body.append(h('p', { class: 'muted sm' }, 'N5·N4 문법을 쓰임새별로 묶었어요. 칸을 누르면 헷갈리는 문형 비교와 미니 대화를 볼 수 있어요.'), tiles, panel);
  function drawTiles() {
    tiles.innerHTML = '';
    for (const c of GMAP.cats) {
      const st = catStats(c);
      tiles.append(h('button', { class: 'gm-t' + (c === cur ? ' on' : ''), onclick: () => { cur = c; drawTiles(); drawPanel(); panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
        h('b', {}, c.name), h('small', {}, `${st.n}개 · 익힘 ${st.m}` + (st.l ? ` · 학습 중 ${st.l}` : '')),
        h('div', { class: 'gm-bar' }, h('i', { class: 'm', style: `width:${st.m / st.n * 100}%` }), h('i', { class: 'l', style: `width:${st.l / st.n * 100}%` }))));
    }
  }
  function drawPanel(show) {
    panel.innerHTML = '';
    const c = cur;
    const furiBtn = h('button', { class: 'btn ghost sm', onclick: () => { studyPrefs.furi = !furiOn(); savePrefs(); drawPanel(dlgBox.dataset.open ? 'dlg' : null); } }, furiOn() ? 'ふりがな 끄기' : 'ふりがな 켜기');
    const dlgBox = h('div', { class: 'gm-dlgs' });
    panel.append(
      h('div', { class: 'gm-head' }, h('h2', {}, c.name), furiBtn),
      h('div', { class: 'gm-chips' }, c.ids.map(id => App.byId[id]).filter(Boolean).map(g => h('button', { class: 'gm-chip st-' + status(g.id), lang: 'ja', title: g.m, onclick: () => itemDetail(g, () => drawPanel(dlgBox.dataset.open ? 'dlg' : null)) }, g.p))),
      h('table', { class: 'gm-cmp' }, h('tr', {}, h('th', {}, '문형'), h('th', {}, '느낌·쓰임'), h('th', { class: 'gm-exh' }, '예문')),
        c.cmp.map(r => h('tr', {}, h('td', { class: 'gm-p', lang: 'ja' }, r.p), h('td', {}, r.feel, h('div', { class: 'gm-exm', lang: 'ja', html: rubyHtml(r.ex) }), h('small', { class: 'gm-exm muted' }, r.ko)),
          h('td', { class: 'gm-ex' }, h('div', { lang: 'ja', html: rubyHtml(r.ex) }), h('small', { class: 'muted' }, r.ko))))),
      c.tip ? h('div', { class: 'gm-tip' }, '💡 ', c.tip) : null,
      h('div', { class: 'row gap end' },
        h('button', { class: 'btn ghost', onclick: () => { if (dlgBox.dataset.open) { dlgBox.innerHTML = ''; delete dlgBox.dataset.open; } else drawDlgs(c, dlgBox); } }, '💬 미니 대화'),
        h('button', { class: 'btn', onclick: () => gmapQuiz(c, o) }, `${c.name} 문제 풀기 →`)),
      dlgBox);
    if (show === 'dlg') drawDlgs(c, dlgBox);
  }
  drawTiles(); drawPanel(mode);
  if (mode === 'dlg') setTimeout(() => panel.querySelector('.gm-dlgs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  return o;
}

/* ---------- 미니 대화: 말풍선 + 듣기 + 해석 가리기 ---------- */
function drawDlgs(c, box) {
  box.innerHTML = ''; box.dataset.open = '1';
  for (const d of c.dlg || []) {
    const first = d.lines[0]?.who;
    let hideKo = false;
    const chat = h('div', { class: 'gm-chat' });
    const draw = () => {
      chat.innerHTML = '';
      d.lines.forEach(l => chat.append(h('div', { class: 'gm-msg' + (l.who === first ? '' : ' r') },
        h('div', { class: 'gm-av ' + (l.g === 'm' ? 'b' : 'a') }, l.who),
        h('div', { class: 'gm-bub', onclick: e => { const k = e.currentTarget.querySelector('.gm-ko'); if (k) k.classList.toggle('hide'); } },
          h('div', { class: 'gm-jp', lang: 'ja', html: rubyHtml(l.jp) }), h('div', { class: 'gm-ko' + (hideKo ? ' hide' : '') }, l.ko),
          h('button', { class: 'say', title: '듣기', onclick: e => { e.stopPropagation(); TTS.speak([{ s: l.g === 'm' ? '男' : '女', t: rubyPlain(l.jp) }], 0.95); } }, '🔈')))));
    };
    draw();
    const koBtn = h('button', { class: 'btn ghost sm', onclick: () => { hideKo = !hideKo; koBtn.textContent = hideKo ? '해석 보이기' : '해석 가리기'; draw(); } }, '해석 가리기');
    box.append(h('div', { class: 'gm-dlg' },
      h('div', { class: 'gm-dh' }, h('b', {}, '💬 ' + d.scene),
        h('button', { class: 'btn ghost sm', onclick: () => TTS.speak(d.lines.map(l => ({ s: l.g === 'm' ? '男' : '女', t: rubyPlain(l.jp) })), 0.95) }, '🔊 대화 듣기'), koBtn),
      chat,
      h('div', { class: 'gm-used' }, (d.used || []).map(id => App.byId[id]).filter(Boolean).map(g => h('button', { class: 'gm-u', onclick: () => itemDetail(g) }, h('b', { lang: 'ja' }, g.p), ' ', g.m))),
      h('p', { class: 'muted sm' }, '말풍선을 누르면 해석을 가리거나 다시 볼 수 있어요.')));
  }
}

/* ---------- 묶음 문제: 이 묶음 문법이 들어간 문제 + 순서 맞추기 ---------- */
function gmapQuiz(c, o) {
  const set = new Set(c.ids);
  const score = q => (q.seen ? 0 : 100) + (q.seen && (q.ok || 0) < q.seen ? 30 : 0) - (q.seen || 0) * 3 + Math.random() * 10;
  let qs = bankQuestions(q => q.area === 'g' && (q.items || []).some(id => set.has(id))).map(q => [q, score(q)]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
  for (const id of shuffle(c.ids.slice())) {
    if (qs.length >= 10) break;
    const g = App.byId[id]; if (!g || isMastered(id)) continue;
    const oq = orderQuestion('map', g); if (oq) { delete oq.gg; qs.push(oq); }
  }
  if (!qs.length) return toast('이 묶음 문제가 아직 없어요. 내일 아침 새 문제에 반영돼요.');
  o.body.innerHTML = '';
  runQuiz(o.body, shuffle(qs), { onExit: o.close, onDone: o.close });
}

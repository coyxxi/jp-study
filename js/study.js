/* 일본어 공부방 · 공부 탭 (단어장 · 한자 · 문법) */
'use strict';
const LV_OPTS = [['', '전 레벨'], ['5', 'N5'], ['4', 'N4'], ['3', 'N3'], ['2', 'N2'], ['0', '기타']];
const ST_OPTS = [['', '전 상태'], ['due', '오늘 복습'], ['n', '미학습'], ['l', '학습 중'], ['m', '익힘']];
const sel = (opts, val) => h('select', {}, opts.map(([k, n]) => h('option', { value: k, selected: String(k) === String(val ?? '') }, n)));
const studyPrefs = (() => { try { return JSON.parse(localStorage.getItem('jp.study') || '{}'); } catch { return {}; } })();
const savePrefs = () => { try { localStorage.setItem('jp.study', JSON.stringify(studyPrefs)); } catch { } };
function statusMatch(id, f) {
  if (!f) return true;
  const p = P(id) || {};
  if (f === 'due') return p.nx && p.nx <= App.today;
  if (f === 'learn' || f === 'a') f = 'l'; // 예전 필터값
  return status(id) === f;
}
// 예전엔 '복습·학습 중'을 항상 맨 앞에 둬서 같은 단어만 반복됐어요 → 오래 안 나온 것부터 골고루
function priority(ids) { return balancedPick(ids); }
function grammarCore(p) {
  const s = String(p || '').replace(/[（(].*?[)）]/g, '').replace(/[〜～]/g, ' ');
  return s.split(/[\s・／/、]+/).filter(t => t.length >= 2).sort((a, b) => b.length - a.length)[0] || '';
}
function examplesFor(it, n = 4) {
  const key = it.t === 'v' ? it.w : it.t === 'k' ? it.c : grammarCore(it.p);
  if (!key) return [];
  return App.EX.filter(e => e.j.includes(key)).slice(0, n);
}
function sayBtn(text) { return h('button', { class: 'say', title: '듣기', onclick: e => { e.stopPropagation(); TTS.speak([{ s: 'N', t: text }]); } }, '🔈'); }

function renderStudy(v, sub = 'vocab') {
  v.append(pageHead({ vocab: '단어', kanji: '한자', grammar: '문법' }[sub] || '내 노트', '목록으로 보고, 카드로 외우고, 바로 확인해요',
    segTabs([['vocab', '단어장'], ['kanji', '한자'], ['grammar', '문법']], sub, k => nav('study', k))));
  ({ vocab: studyVocab, kanji: studyKanji, grammar: studyGrammar })[sub](v);
}

/* ---------- 단어장 ---------- */
function studyVocab(v) {
  const pf = studyPrefs.vocab = studyPrefs.vocab || { lv: String(targetLevel()), st: '', src: '' };
  const q = h('input', { placeholder: '단어, 읽기, 뜻 검색…', value: pf.q || '' });
  const fLv = sel(LV_OPTS, pf.lv), fSt = sel(ST_OPTS, pf.st);
  const srcOpts = [['', '전체 출처'], ['lesson-all', '학원 수업에서 나온 단어'], ['memo', '회화 모임에서 모른 단어'], ['sheet', '기존 시트 단어'], ...App.lessons.slice(0, 30).map(L => ['L:' + L.id, '수업 · ' + (L.unit || L.date)])];
  const fSrc = sel(srcOpts, pf.src);
  const info = h('div', { class: 'studybar' });
  const grid = h('div', { class: 'wgrid' });
  const pgBox = h('div');
  const kstrip = h('div', { class: 'kstrip' });
  const vcard = h('div', { class: 'card' }, h('div', { class: 'search' }, q, fLv, fSt, fSrc), kstrip, info, grid, pgBox);
  v.append(vcard);
  const isPhone = () => window.matchMedia('(max-width:900px)').matches;
  const PER = isPhone() ? 10 : 20; // 휴대폰 10개 (2칸×5줄), PC 20개 (4칸×5줄)
  let rows = [], page = 0;
  const memoIds = () => new Set(App.memos.flatMap(m => (m.entries || []).map(e => e.id).filter(Boolean)));
  function compute() {
    Object.assign(pf, { q: q.value, lv: fLv.value, st: fSt.value, src: fSrc.value }); savePrefs();
    const s = q.value.trim().toLowerCase();
    let srcSet = null;
    if (fSrc.value === 'lesson-all') srcSet = new Set(App.lessons.flatMap(L => L.vocabIds || []));
    else if (fSrc.value === 'memo') srcSet = memoIds();
    else if (fSrc.value.startsWith('L:')) srcSet = new Set(App.lessons.find(L => 'L:' + L.id === fSrc.value)?.vocabIds || []);
    rows = allVocab().filter(it => (s || !fLv.value || String(it.l || 0) === fLv.value) && statusMatch(it.id, fSt.value)
      && (fSrc.value !== 'sheet' || it.src === '시트' || chunkOf(it.id) === 'WS') && (!srcSet || srcSet.has(it.id))
      && (!s || [it.w, it.r, it.m].some(x => x && String(x).toLowerCase().includes(s))));
    page = 0; draw(true);
    // 검색했을 때: 검색어와 나온 단어들에 들어 있는 한자를 위에 모아 보여줘요
    kstrip.innerHTML = '';
    if (s) {
      const chars = [...new Set([...q.value, ...rows.slice(0, 40).flatMap(r => [...String(r.w || '')])].filter(ch => /[一-龯々]/.test(ch)))];
      const ks = chars.map(kanjiByChar).filter(Boolean).slice(0, 12);
      if (ks.length) kstrip.append(h('div', { class: 'wkt' }, '검색한 단어 속 한자', h('span', { class: 'muted sm' }, ` ${ks.length}자 · 누르면 한자 상세로`)), h('div', { class: 'wkrow' }, ks.map(k => kanjiCard(k, () => kanjiDetail(k, compute)))));
    }
  }
  function draw(reset) {
    if (reset) {
      grid.innerHTML = ''; info.innerHTML = '';
      const ids = rows.map(r => r.id);
      info.append(h('span', { class: 'muted' }, `${rows.length}개`),
        h('div', { class: 'row tight gap' },
          h('button', { class: 'btn sm', disabled: !rows.length, onclick: () => { const o = overlay('단어 카드'); flashcards(o.body, priority(ids.filter(id => status(id) !== 'm')).slice(0, 30), { onExit: o.close, onDone: () => { o.close(); nav('study', 'vocab'); } }); } }, '카드로 외우기'),
          h('button', { class: 'btn ghost sm', disabled: !rows.length, onclick: () => {
            // 익힘은 빼고 (확인할 날이 된 것만 포함) 골고루
            const pool = ids.filter(id => status(id) !== 'm'); // 익힘은 빼요
            if (!pool.length) return toast('익힘이 아닌 단어가 없어요. 다시 볼 단어는 상태를 학습 중으로 바꿔 주세요.');
            const o = overlay('단어 퀴즈'); runQuiz(o.body, mixPara(priority(pool).slice(0, 15).map(id => ruleQ(id)), 2), { onExit: o.close, onDone: () => { o.close(); nav('study', 'vocab'); } });
          } }, '퀴즈 15문항'), bulkBtn(() => ids, '단어', () => draw(true))));
      if (!rows.length) grid.append(h('div', { class: 'empty sm' }, '조건에 맞는 단어가 없어요.'));
    }
    if (!reset) grid.innerHTML = '';
    for (const it of rows.slice(page * PER, page * PER + PER)) {
      const st = status(it.id);
      // 상태는 카드 아래 버튼으로 바로 바꿔요 (미학습 · 학습 중 · 익힘)
      // 상태 칩을 누를 때마다 미학습 → 학습 중 → 익힘 → 미학습
      const NEXT = { n: 'l', l: 'm', m: 'n' };
      const seg = h('div', { class: 'wfoot' }, h('span', { role: 'button', class: 'stchip s-' + st, title: '눌러서 상태 바꾸기', onclick: e => { e.stopPropagation(); const to = NEXT[st]; setStatus(it.id, to); flushSaves(); toast(`${it.w} → ${STATUS[to]}` + (to === 'm' ? ' (퀴즈에서 빠져요)' : '')); draw(true); } }, STATUS[st], h('i', {}, '↻')));
      grid.append(h('button', { class: 'wcard', onclick: () => itemDetail(it, () => draw(true)) },
        h('div', { class: 'wtop' }, h('span', { class: 'ww', lang: 'ja' }, it.w), h('span', { class: 'wl' }, it.l ? 'N' + it.l : ''), sayBtn(it.w)),
        h('div', { class: 'wr', lang: 'ja' }, it.r && it.r !== it.w ? it.r : '\u00a0'),
        h('div', { class: 'wm' }, it.m),
        (a => a ? h('div', { class: 'relhint' }, h('b', {}, '반대'), ' ', h('span', { lang: 'ja' }, a.w)) : null)(relatedOf(it.id).ant[0]),
        seg));
    }
    pgBox.innerHTML = ''; pgBox.append(...[pager(rows.length, PER, page, p => { page = p; draw(false); scrollTop(vcard); })].filter(Boolean));
  }
  [q, fLv, fSt, fSrc].forEach(el => el.addEventListener('input', compute));
  compute();
}

/* ---------- 한자 ---------- */
function studyKanji(v) {
  const pf = studyPrefs.kanji = studyPrefs.kanji || { lv: String(targetLevel()), st: '' };
  const q = h('input', { placeholder: '한자, 뜻, 읽기 검색…', value: pf.q || '' });
  const fLv = sel([['', '전 레벨'], ['5', 'N5'], ['4', 'N4'], ['3', 'N3'], ['2', 'N2'], ['1', 'N1 이상 (사전)']], pf.lv), fSt = sel(ST_OPTS, pf.st);
  const fG = sel([['', '상용 전체'], ['j', '상용한자만'], ['x', '상용 외']], pf.g || '');
  const info = h('div', { class: 'studybar' }); const grid = h('div', { class: 'kgrid' }); const pgBox = h('div');
  const kcard = h('div', { class: 'card' }, h('div', { class: 'search' }, q, fLv, fG, fSt), info, grid, pgBox);
  v.append(kcard);
  let kpage = 0, lastKey = '';
  function compute() {
    Object.assign(pf, { q: q.value, lv: fLv.value, st: fSt.value, g: fG.value }); savePrefs();
    const s = q.value.trim();
    // 검색할 때는 전 레벨에서 찾아요. 「癒す」처럼 단어로 넣어도 그 안의 한자를 찾아요
    const qk = new Set([...s].filter(ch => /[一-龯々]/.test(ch)));
    const norm = x => String(x || '').replace(/[.\-・]/g, '');
    const rows = App.M.kanji.filter(k => (s || !fLv.value || String(k.l) === fLv.value) && (s || !fG.value || (fG.value === 'j') === !!k.g) && statusMatch(k.id, fSt.value) && (!s || qk.has(k.c) || [k.m, k.on, k.kun].some(x => x && (x.includes(s) || String(x).split('・').some(y => norm(y) === s || norm(y).startsWith(s))))))
      .sort((a, b) => (s ? (qk.has(b.c) - qk.has(a.c)) || (b.l - a.l) : 0));
    info.innerHTML = ''; grid.innerHTML = '';
    const ids = rows.map(r => r.id);
    info.append(h('span', { class: 'muted' }, `${rows.length}자`), h('div', { class: 'row tight gap' },
      h('button', { class: 'btn sm', disabled: !rows.length, onclick: () => { const o = overlay('한자 카드'); flashcards(o.body, priority(ids).slice(0, 25), { onExit: o.close, onDone: () => { o.close(); nav('study', 'kanji'); } }); } }, '카드로 외우기'),
      h('button', { class: 'btn ghost sm', disabled: !rows.length, onclick: () => { const vids = priority(rows.flatMap(k => relatedWords(k.c).slice(0, 2).map(w => w.id))).slice(0, 15); const o = overlay('한자 읽기 퀴즈'); runQuiz(o.body, vids.map(id => ruleQ(id, 'read')).concat(pick(ids, 5).map(id => ruleQ(id))), { onExit: o.close, onDone: () => { o.close(); nav('study', 'kanji'); } }); } }, '읽기 퀴즈'),
      h('button', { class: 'btn ghost sm', onclick: () => groupList('k') }, '🧩 한자 묶음'), bulkBtn(() => ids, '한자', compute)));
    const key = [q.value, fLv.value, fG.value, fSt.value].join('|'); if (key !== lastKey) { kpage = 0; lastKey = key; }
    const PER = window.matchMedia('(max-width:900px)').matches ? 25 : 50; kpage = Math.min(kpage, Math.max(0, Math.ceil(rows.length / PER) - 1));
    for (const k of rows.slice(kpage * PER, kpage * PER + PER)) {
      const st = status(k.id);
      grid.append(h('button', { class: 'ktile st-' + st + (k.g ? '' : ' out'), onclick: () => kanjiDetail(k, compute) }, k.g ? null : h('span', { class: 'kout' }, '상용 외'), h('span', { class: 'kc jp-serif', lang: 'ja' }, k.c), h('span', { class: 'km' }, k.m)));
    }
    pgBox.innerHTML = ''; pgBox.append(...[pager(rows.length, PER, kpage, p => { kpage = p; compute(); scrollTop(kcard); }, '자')].filter(Boolean));
    if (!rows.length) grid.append(h('div', { class: 'empty sm' }, '조건에 맞는 한자가 없어요.'));
  }
  [q, fLv, fG, fSt].forEach(el => el.addEventListener('input', compute));
  compute();
}
/* ---------- 한자 구성: 뜻 부품 · 소리 부품 (자료: KanjiVG, 한자 훈: libhangul hanja) ---------- */
// parts.json: { 한자: [[부품, 역할(m=뜻·s=소리·''=모양), 원래 글자], …], _ko: {부품: 훈}, _on: {부품: 음독} }
let PARTS = null, PARTS_P = null;
// 月은 '몸(肉)'과 '달'이 모양만 같아서 따로 묶어요
const fkey = (c, o) => c === '月' || c === '日' ? c + (o || '') : c;
function loadParts() { return PARTS_P = PARTS_P || fetch('data/parts.json').then(r => r.json()).then(d => {
  const ko = d._ko || {}, on = d._on || {}; delete d._ko; delete d._on;
  const byM = {}, byS = {};
  for (const [c, ps] of Object.entries(d)) for (const [e, role, o] of ps) {
    const map = role === 's' ? byS : role === 'm' ? byM : null; if (!map) continue;
    const key = role === 's' ? e : fkey(e, o); (map[key] = map[key] || []).includes(c) || map[key].push(c);
  }
  return PARTS = { d, byM, byS, ko, on };
}).catch(() => (PARTS = { d: {}, byM: {}, byS: {}, ko: {}, on: {} })); }
// 부수 변형은 뜻을 따로 적어요. 나머지는 그 글자의 훈(뜻)을 써요
const RAD_KO = { '氵': '물', '亻': '사람', '扌': '손', '艹': '풀', '⻌': '가다·길', '忄': '마음', '⻖': '언덕', '⻏': '마을', '刂': '칼', '礻': '신·제사', '⺨': '짐승', '衤': '옷', '飠': '먹다', '灬': '불', '罒': '그물', '攵': '치다·하다', '冫': '얼음', '疒': '병', '宀': '집·지붕', '广': '집·건물', '彳': '걷다', '尸': '몸·지붕', '囗': '둘러싸다', '厂': '언덕·벼랑', '穴': '구멍', '隹': '새', '⺌': '작다', '⺤': '손톱·손', '覀': '덮다', '⺕': '손', '廴': '길게 걷다', '⺦': '허물', '卩': '무릎 꿇다', '勹': '감싸다', '冖': '덮다', '冂': '멀다·테두리', '匚': '상자', '匸': '감추다', '虍': '호랑이', '歹': '죽음', '殳': '치다·창', '彡': '무늬·털', '王': '구슬', '⺮': '대나무', '竹': '대나무', '糸': '실', '言': '말', '貝': '돈·조개', '金': '쇠·금속', '禾': '벼·곡식', '酉': '술', '頁': '머리', '雨': '비·날씨', '門': '문', '車': '수레', '足': '발', '米': '쌀', '衣': '옷', '巾': '천', '羊': '양', '走': '달리다', '戈': '창', '虫': '벌레', '見': '보다', '皿': '그릇', '魚': '물고기', '馬': '말' };
const kanjiOf = c => App.M.kanji.find(x => x.c === c);
const hunOf = c => { const k = kanjiOf(c); return k ? String(k.m).split(/[,·]/)[0].trim().replace(/\s*\S$/, '') : ''; };
function partKo(c, o) { if (c === '月') return o === '肉' ? '몸·고기' : '달'; return RAD_KO[c] || hunOf(o || c) || hunOf(c) || (PARTS && (PARTS.ko[o] || PARTS.ko[c])) || ''; }
function partOn(c, o) { for (const x of [c, o]) { if (!x) continue; const k = kanjiOf(x); if (k && k.on) return String(k.on).split('・').slice(0, 2).join('・'); if (PARTS && PARTS.on[x]) return PARTS.on[x]; } return ''; }
const famSort = (a, b) => (!!b.g - !!a.g) || (b.l - a.l) || String(a.id).localeCompare(String(b.id));
function partsBox(k, close, after) {
  const box = h('div', { class: 'kparts' });
  loadParts().then(P => {
    const ps = (P.d[k.c] || []).map(([e, role, o]) => [e, role === 'm' && !partKo(e, o) ? '' : role, o]); if (ps.length < 2) { box.remove(); return; }
    const go = c => { const x = kanjiOf(c); if (!x) return; close(); kanjiDetail(x, after); };
    const ROLE = { m: '뜻', s: '소리', '': '모양' };
    const piece = ([e, role, o]) => h('span', { class: 'kpiece ' + (role || 'x') }, h('b', { lang: 'ja', class: 'jp-serif' }, e),
      h('span', {}, h('em', {}, ROLE[role]), role === 's' ? h('span', { lang: 'ja' }, partOn(e, o)) : role === 'm' ? partKo(e, o) : ''));
    const formula = h('div', { class: 'kformula' }, h('b', { lang: 'ja', class: 'jp-serif kf-main' }, k.c), h('span', { class: 'kf-op' }, '='));
    ps.forEach((p, i) => { if (i) formula.append(h('span', { class: 'kf-op' }, '+')); formula.append(piece(p)); });
    box.append(h('h3', { class: 'mini' }, '한자 구성'), formula);
    const fam = (list, role) => {
      const xs = list.filter(c => c !== k.c).map(kanjiOf).filter(Boolean).sort(famSort);
      if (!xs.length) return null;
      const LIM = 10, wrap = h('div', { class: 'kfam' });
      const draw = n => { wrap.innerHTML = ''; xs.slice(0, n).forEach(x => wrap.append(h('button', { class: 'kmini st-' + status(x.id) + (x.g ? '' : ' out'), onclick: () => go(x.c) }, h('b', { lang: 'ja', class: 'jp-serif' }, x.c), h('small', { lang: role === 's' ? 'ja' : undefined }, role === 's' ? String(x.on || x.kun || '').split('・')[0] : hunOf(x.c))))); if (xs.length > n) wrap.append(h('button', { class: 'kmore', onclick: () => draw(xs.length) }, `+${xs.length - n}`)); };
      draw(LIM); return [wrap, xs.length];
    };
    // 소리 부품 가족 1줄 + 뜻 부품 가족 최대 2줄 (가족이 큰 순서)
    const rows = [];
    for (const [e, role, o] of ps) {
      if (role === 's') { const f = fam(P.byS[e] || [], 's'); if (f) rows.push({ role, n: 999, el: h('div', { class: 'kfrow p' }, h('div', { class: 'kfhd' }, h('b', { lang: 'ja' }, e), ' 소리가 같은 한자', h('span', { class: 'muted' }, ' · 읽기가 비슷해요')), f[0]) }); }
      else if (role === 'm') { const f = fam(P.byM[fkey(e, o)] || [], 'm'); const ko = partKo(e, o); if (f) rows.push({ role, n: f[1], el: h('div', { class: 'kfrow r' }, h('div', { class: 'kfhd' }, h('b', { lang: 'ja' }, e), ko ? `(${ko}) 부품이 들어간 한자` : ' 부품이 들어간 한자', h('span', { class: 'muted' }, ` ${f[1]}자`)), f[0]) }); }
    }
    const ms = rows.filter(r => r.role === 'm').sort((a, b) => b.n - a.n).slice(0, 2), ss = rows.filter(r => r.role === 's');
    [...ms, ...ss].forEach(r => box.append(r.el));
  });
  return box;
}
function relatedWords(c) { return allVocab().filter(w => w.w.includes(c)).sort((a, b) => (b.l || 0) - (a.l || 0) || a.w.length - b.w.length); }
function kanjiDetail(k, after) {
  const words = relatedWords(k.c).slice(0, 24);
  const p = P(k.id) || {};
  const s = sel(Object.entries(STATUS), status(k.id));
  const m = modal(h('div', { class: 'kdetail' },
    h('div', { class: 'khead' }, h('div', { class: 'kbig jp-serif', lang: 'ja' }, k.c), h('div', {}, h('div', { class: 'big' }, k.m), h('div', { class: 'kv' }, h('span', {}, '음독'), h('b', { lang: 'ja' }, k.on || '-')), h('div', { class: 'kv' }, h('span', {}, '훈독'), h('b', { lang: 'ja' }, k.kun || '-')), h('div', { class: 'row tight gap' }, h('span', { class: 'chip c-gray' }, k.l === 1 ? 'N1 이상 (사전)' : 'N' + k.l), h('span', { class: 'chip ' + (k.g ? 'c-green' : 'c-gray') }, k.g ? '상용한자' : '상용 외')))),
    partsBox(k, () => m.close(), after),
    h('h3', { class: 'mini' }, '획순'), strokeBox(k, { size: 180 }), h('p', { class: 'muted sm stk-credit' }, '획순 자료: KanjiVG (CC BY-SA 3.0)'),
    h('h3', { class: 'mini' }, `이 한자가 들어간 단어 ${words.length}개`),
    words.length ? h('div', { class: 'rwords' }, words.map(w => h('div', { class: 'rw' }, h('span', { lang: 'ja', class: 'jpl' }, w.w), h('span', { lang: 'ja', class: 'muted' }, w.r), h('span', {}, w.m), h('span', { class: 'chip ' + STATUS_CLS[status(w.id)] }, STATUS[status(w.id)]), sayBtn(w.w)))) : h('div', { class: 'muted' }, '단어장에 아직 이 한자가 들어간 단어가 없어요.'),
    h('div', { class: 'row' }, h('label', {}, '상태 ', s), h('button', { class: 'btn sm', onclick: () => { const q = ensureP(k.id); q.s = s.value; if (s.value === 'm') q.c = Math.max(q.c || 0, 3); markDirty('prog:' + chunkOf(k.id)); flushSaves(); m.close(); after && after(); } }, '저장'),
      words.length ? h('button', { class: 'btn ghost sm', onclick: () => { m.close(); const o = overlay(k.c + ' 단어 퀴즈'); runQuiz(o.body, words.slice(0, 10).map(w => ruleQ(w.id, /[一-龯]/.test(w.w) ? 'read' : 'mean')), { onExit: o.close, onDone: o.close }); } }, '이 한자 단어 퀴즈') : null)));
}

/* ---------- 문법 ---------- */
function studyGrammar(v) {
  const pf = studyPrefs.grammar = studyPrefs.grammar || { lv: String(targetLevel()), st: '' };
  const q = h('input', { placeholder: '문형, 뜻 검색… (예: たことがある, ~한 적이)', value: pf.q || '' });
  const fLv = sel([['', '전 레벨'], ['5', 'N5'], ['4', 'N4'], ['3', 'N3'], ['2', 'N2'], ['0', '기타']], pf.lv), fSt = sel([...ST_OPTS, ['weak', '★ 약점만']], pf.st);
  const info = h('div', { class: 'studybar' }); const list = h('div', { class: 'glist' }); const pgBox = h('div');
  const gcard = h('div', { class: 'card' }, h('div', { class: 'search' }, q, fLv, fSt), info, list, pgBox);
  v.append(gcard);
  let gpage = 0, lastKey = '';
  function compute() {
    Object.assign(pf, { q: q.value, lv: fLv.value, st: fSt.value }); savePrefs();
    const s = q.value.trim();
    const rows = allGrammar().filter(g => (s || !fLv.value || String(g.l || 0) === fLv.value) && (fSt.value === 'weak' ? isWeak(g.id) : statusMatch(g.id, fSt.value)) && (!s || [g.p, g.m, g.f, g.ej].some(x => x && x.includes(s))));
    info.innerHTML = ''; list.innerHTML = '';
    const ids = rows.map(r => r.id);
    info.append(h('span', { class: 'muted' }, `${rows.length}개`), h('div', { class: 'row tight gap' },
      h('button', { class: 'btn sm', disabled: !rows.length, onclick: () => { const o = overlay('문법 카드'); flashcards(o.body, priority(ids).slice(0, 20), { onExit: o.close, onDone: () => { o.close(); nav('study', 'grammar'); } }); } }, '카드로 외우기'),
      h('button', { class: 'btn ghost sm', disabled: !rows.length, onclick: () => grammarQuiz(ids) }, '문제 풀기'),
      h('button', { class: 'btn ghost sm', onclick: () => openGmap() }, '지식 지도'), h('button', { class: 'btn ghost sm', onclick: () => groupList('g') }, '비슷한 문법 비교'), bulkBtn(() => ids, '문법', compute)));
    const key = [q.value, fLv.value, fSt.value].join('|'); if (key !== lastKey) { gpage = 0; lastKey = key; }
    const PER = 10; gpage = Math.min(gpage, Math.max(0, Math.ceil(rows.length / PER) - 1));
    for (const g of rows.slice(gpage * PER, gpage * PER + PER)) list.append(grammarCard(g, compute));
    pgBox.innerHTML = ''; pgBox.append(...[pager(rows.length, PER, gpage, p => { gpage = p; compute(); scrollTop(gcard); })].filter(Boolean));
    if (!rows.length) list.append(h('div', { class: 'empty sm' }, '조건에 맞는 문법이 없어요.'));
  }
  [q, fLv, fSt].forEach(el => el.addEventListener('input', compute));
  compute();
}
/* 문법 카드의 '약점' 버튼: 켜면 오늘 세트 '약점 문법'·약점 집중에 나오고, 다음 날 아침 자동 문제에 약점 문제가 따로 만들어져요 */
/* 지금 목록(필터·검색 결과 전체)의 미학습을 한 번에 학습 중으로 */
function bulkBtn(getIds, label, after) {
  return h('button', { class: 'btn ghost sm', onclick: () => {
    const ids = getIds(); const nn = ids.filter(id => status(id) === 'n').length;
    if (!nn) return toast('이 목록에는 미학습이 없어요.');
    const m = modal(h('div', {}, h('h2', {}, '모두 학습 중으로'), h('p', {}, `지금 목록의 ${label} ${ids.length}개 중 미학습 ${nn}개를 학습 중으로 바꿀까요?`), h('p', { class: 'muted sm' }, '익힘·학습 중인 것은 그대로예요. 바꾼 것은 오늘 세트의 새 단어로 조금씩 나와요.'),
      h('div', { class: 'row end gap' }, h('button', { class: 'btn ghost', onclick: () => m.close() }, '취소'), h('button', { class: 'btn', onclick: () => { const n = bulkLearn(ids); m.close(); toast(`${n}개를 학습 중으로 바꿨어요.`); after && after(); } }, `${nn}개 바꾸기`))));
  } }, '모두 학습 중으로');
}
function weakToggle(g, after) {
  const on = isWeak(g.id);
  return h('span', { class: 'wktoggle' + (on ? ' on' : ''), role: 'button', title: on ? '약점 해제' : '약점으로 표시 → 내일 아침 약점 문제가 만들어져요', onclick: e => {
    e.stopPropagation(); setWeak(g.id, !on);
    toast(on ? `${g.p} 약점을 해제했어요.` : `${g.p}를 약점으로 표시했어요. 내일 아침 자동 문제에 약점 문제가 나와요.`);
    after ? after() : null;
  } }, on ? '★ 약점' : '☆ 약점');
}
function grammarCard(g, after) {
  const st = status(g.id);
  const body = h('div', { class: 'gbody', hidden: true });
  const el = h('div', { class: 'gcard st-' + st },
    h('button', { class: 'ghead', onclick: () => { body.hidden = !body.hidden; if (!body.hidden && !body.childElementCount) fill(); } },
      h('span', { class: 'gp', lang: 'ja' }, g.p), h('span', { class: 'gm' }, g.m), h('span', { class: 'chip c-gray' }, g.l ? 'N' + g.l : '-'), h('span', { class: 'chip ' + STATUS_CLS[st] }, STATUS[st]), weakToggle(g, after)),
    body);
  function fill() {
    // 문법 카드를 펼쳐 공부하면 '학습 중'으로 기록 → 새 문제를 만들 때 이 문법도 써요
    { const p = ensureP(g.id); p.sv = App.today; if (!p.s || p.s === 'n') p.s = 'l'; markDirty('prog:' + chunkOf(g.id)); }
    const ex = examplesFor(g, 5);
    const nb = bankQuestions(q => (q.items || []).includes(g.id)).length;
    body.append(...[g.f ? h('div', { class: 'box', lang: 'ja' }, g.f) : null,
      g.ej ? h('div', { class: 'ex' }, h('span', { lang: 'ja' }, g.ej), sayBtn(g.ej), h('small', {}, g.ek)) : null,
      ex.length ? h('h3', { class: 'mini' }, '내 예문에서 찾은 문장') : null,
      ...ex.map(e => h('div', { class: 'ex' }, h('span', { lang: 'ja' }, e.j), sayBtn(e.j), h('small', {}, e.k))),
      h('div', { class: 'row' },
        h('span', { class: 'muted sm' }, `이 문법 문제 ${nb}개`),
        h('div', { class: 'row tight gap' },
          h('button', { class: 'btn ghost sm', onclick: () => { setMastered(g.id, status(g.id) !== 'm'); flushSaves(); after && after(); } }, st === 'm' ? '익힘 해제' : '익힘 표시'),
          h('button', { class: 'btn sm', onclick: () => grammarQuiz([g.id]) }, '이 문법 문제 풀기')))].filter(Boolean));
  }
  return el;
}
async function grammarQuiz(ids) {
  await loadArchive();
  const set = new Set(ids);
  const bank = shuffle(bankQuestions(q => (q.items || []).some(id => set.has(id)))).sort((a, b) => (a.seen || 0) - (b.seen || 0)).slice(0, 12);
  const rule = priority(ids).slice(0, Math.max(3, 12 - bank.length)).map(id => ruleQ(id));
  const qs = shuffle(bank.concat(rule)).slice(0, 15);
  const o = overlay('문법 문제');
  const after = () => { o.close(); nav('study', 'grammar'); };
  runQuiz(o.body, qs, { onExit: o.close, onDone: after });
  if (bank.length < 3 && App.sample && ids.length <= 30) {
    const b = h('button', { class: 'btn ghost sm', onclick: async () => {
      const done = busy(b, 'AI가 문제 만드는 중…');
      try { const bk = await generateQuestions({ ids: ids.slice(0, 10), level: guessLevel(ids) || targetLevel(), source: 'grammar', title: '문법 연습', counts: { '文法形式の判断(g)': 6, '文の組み立て(g)': 3, '文脈規定(v)': 1 } }); toast(`문제 ${bk.qs.length}개를 만들었어요.`); runQuiz(o.body, bk.qs.map(q => ({ bank: bk.id, ...q })), { onExit: o.close, onDone: after }); }
      catch (e) { toast(aiErrorText(e), 'err'); done(); }
    } }, 'AI로 실전형 문제 만들기');
    $('.ovtitle', o.body.parentElement)?.append(' ', b);
  }
}

/* ---------- 플래시카드 ---------- */
function flashcards(root, ids, opts = {}) {
  let list = ids.map(id => App.byId[id]).filter(Boolean);
  const res = { ok: 0, no: 0, missed: [] };
  let i = 0, flipped = false;
  if (!list.length) { root.append(h('div', { class: 'empty' }, '외울 카드가 없어요.')); return; }
  const onKey = e => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    else if (flipped && e.key === '1') mark(false); else if (flipped && e.key === '2') later(); else if (flipped && e.key === '3') mark(true);
  };
  document.addEventListener('keydown', onKey);
  function front(it) {
    if (opts.front === 'ko') return h('div', { class: 'fc-front' }, h('div', { class: 'fc-ko' }, it.m), h('div', { class: 'muted sm' }, it.t === 'g' ? '이 뜻의 문형은?' : '일본어로 떠올려 보세요'));
    if (it.t === 'k') return h('div', { class: 'fc-front' }, h('div', { class: 'fc-k jp-serif', lang: 'ja' }, it.c));
    if (it.t === 'g') return h('div', { class: 'fc-front' }, h('div', { class: 'fc-g', lang: 'ja' }, it.p));
    return h('div', { class: 'fc-front' }, h('div', { class: 'fc-w', lang: 'ja' }, it.w));
  }
  function back(it) {
    const ex = examplesFor(it, 1)[0];
    if (it.t === 'k') {
      const ws = relatedWords(it.c).slice(0, 4);
      return h('div', { class: 'fc-back' }, h('div', { class: 'fc-m' }, it.m), h('div', { class: 'kv' }, h('span', {}, '음독'), h('b', { lang: 'ja' }, it.on || '-')), h('div', { class: 'kv' }, h('span', {}, '훈독'), h('b', { lang: 'ja' }, it.kun || '-')),
        ws.length ? h('div', { class: 'fc-rel' }, ws.map(w => h('div', {}, h('span', { lang: 'ja' }, `${w.w}（${w.r}）`), ' ', h('span', { class: 'muted' }, w.m)))) : null);
    }
    if (it.t === 'g') return h('div', { class: 'fc-back' }, opts.front === 'ko' ? h('div', { class: 'fc-g', lang: 'ja' }, it.p) : h('div', { class: 'fc-m' }, it.m), it.f ? h('div', { class: 'box', lang: 'ja' }, it.f) : null, it.ej ? h('div', { class: 'ex' }, h('span', { lang: 'ja' }, it.ej), sayBtn(it.ej), h('small', {}, it.ek)) : null);
    return h('div', { class: 'fc-back' },
      opts.front === 'ko' ? h('div', { class: 'fc-w', lang: 'ja' }, it.w) : null,
      h('div', { class: 'fc-r', lang: 'ja' }, it.r && it.r !== it.w ? it.r : '', sayBtn(it.w)),
      opts.front === 'ko' ? null : h('div', { class: 'fc-m' }, it.m),
      it.n ? h('div', { class: 'muted sm fc-n' }, it.n) : null,
      ex ? h('div', { class: 'ex' }, h('span', { lang: 'ja' }, ex.j), sayBtn(ex.j), h('small', {}, ex.k)) : null);
  }
  function show() {
    root.innerHTML = ''; flipped = false;
    const it = list[i];
    root.append(h('div', { class: 'qhead' }, opts.onExit ? h('button', { class: 'x', onclick: () => { document.removeEventListener('keydown', onKey); opts.onExit(); } }, '✕') : null,
      h('div', { class: 'qbar' }, h('div', { style: `width:${i / list.length * 100}%` })), h('span', { class: 'qn' }, `${i + 1} / ${list.length}`),
      // 카드 방향 바꾸기: 일본어 → 뜻 / 뜻 → 일본어 (한자 카드는 그대로)
      it.t !== 'k' ? h('button', { class: 'fg on', title: '카드 앞면 바꾸기', onclick: () => { opts.front = opts.front === 'ko' ? '' : 'ko'; show(); } }, opts.front === 'ko' ? '뜻 → 일본어' : '일본어 → 뜻') : null));
    const st = status(it.id);
    const cardEl = h('button', { class: 'fcard', onclick: flip }, h('span', { class: 'chip ' + STATUS_CLS[st] + ' fc-st' }, STATUS[st]), front(it), h('div', { class: 'fc-hint muted sm' }, '눌러서 뒤집기 · Space'));
    root.append(cardEl, h('div', { class: 'fc-actions', hidden: true },
      h('button', { class: 'btn ghost', onclick: () => mark(false) }, '몰라요'),
      h('button', { class: 'btn ghost', onclick: later }, '다시 보기'),
      h('button', { class: 'btn', onclick: () => mark(true) }, '알아요')));
  }
  function flip() {
    if (flipped) return; flipped = true;
    const it = list[i]; const c = $('.fcard', root);
    $('.fc-hint', c)?.remove(); c.append(back(it)); c.classList.add('flipped');
    $('.fc-actions', root).hidden = false;
    if (it.t === 'v' && opts.front !== 'ko') TTS.speak([{ s: 'N', t: it.w }]);
  }
  function later() { list.push(list[i]); list.splice(i, 1); show(); }
  function mark(ok) {
    const it = list[i];
    recordAnswer([it.id], ok, it.t === 'g' ? 'g' : 'v', null);
    if (ok) res.ok++; else { res.no++; res.missed.push(it.id); }
    if (i < list.length - 1) { i++; show(); } else finish();
  }
  function finish() {
    document.removeEventListener('keydown', onKey); flushSaves();
    root.innerHTML = '';
    root.append(h('div', { class: 'result' }, h('div', { class: 'score' }, h('b', {}, `${res.ok} / ${res.ok + res.no}`), h('span', {}, '알아요')),
      res.missed.length ? h('div', {}, h('h3', { class: 'mini' }, '다시 볼 카드'), h('div', { class: 'chips' }, res.missed.map(id => h('span', { class: 'chip c-red', lang: 'ja' }, itemLabel(App.byId[id]))))) : h('p', {}, '모두 알았어요!'),
      h('div', { class: 'row end' },
        res.missed.length ? h('button', { class: 'btn ghost', onclick: () => flashcards(root, res.missed, opts) }, '모른 카드만 다시') : null,
        h('button', { class: 'btn', onclick: () => opts.onDone && opts.onDone(res) }, '완료'))));
  }
  show();
}

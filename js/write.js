/* 일본어 공부방 · 필사·일기
   뉴스 필사: 원문과 글자 단위로 코드가 비교 → AI는 왜 틀렸는지 설명만(다른 AI가 한 번 더 확인)
   일기: AI 첨삭 → 다른 AI가 고친 곳을 확인(의견이 다르면 제안으로만) → 저장할 때 학습 기록에 반영
   저장: copy/<뉴스 날짜> = { date, sents: { i: { t, ok, n, kana, looked, peek, how, at, errs, ai, first } } }
         diary/<id> = { id, date, text, topic, sents, used, looked, at }
   학습 기록: 틀린 곳(두 AI가 모두 틀렸다고 한 것만)은 그 문법·단어의 오답으로, 맞게 쓴 문법은 정답으로, 찾아본 말은 복습 단어로 */
'use strict';
const WR_PUNCT = /[、。，．,.!！?？「」『』（）()・\s　…:：;；"'“”‘’]/g;
const wrNorm = s => String(s || '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(WR_PUNCT, '');
const wrHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* ---------- 글자 비교 ---------- */
/* 뉴스 문장 html(검증된 후리가나만 ruby로 들어 있어요) → 단위: 한자 단어는 '한자 또는 읽기'로 써도 맞게 */
function wrUnits(html) {
  const d = document.createElement('div'); d.innerHTML = html; const out = [];
  const walk = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { for (const ch of c.textContent) if (wrNorm(ch)) out.push({ b: wrNorm(ch) }); }
      else if (c.tagName === 'RUBY') { const rt = c.querySelector('rt'); const b = wrNorm([...c.childNodes].filter(x => x.tagName !== 'RT').map(x => x.textContent).join('')); const r = rt ? wrNorm(wrHira(rt.textContent)) : ''; if (b) out.push(r && r !== b ? { b, r } : { b }); }
      else if (c.nodeType === 1) walk(c);
    }
  };
  walk(d); return out;
}
/* 두 글자열의 편집 거리와 차이 (같음 eq · 바뀜 sub · 더 씀 ins · 빠짐 del) */
function wrEdit(a, b, ops) {
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, (_, i) => { const r = new Array(m + 1).fill(0); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  if (!ops) return D[n][m];
  const out = []; let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { out.push({ t: a[i - 1] === b[j - 1] ? 'eq' : 'sub', e: a[i - 1], g: b[j - 1] }); i--; j--; }
    else if (j > 0 && D[i][j] === D[i][j - 1] + 1) { out.push({ t: 'ins', g: b[j - 1] }); j--; }
    else { out.push({ t: 'del', e: a[i - 1] }); i--; }
  }
  return out.reverse();
}
/* 원문(단위들)과 쓴 글을 맞춰 보기: 한자 단어마다 한자/읽기 중 더 맞는 쪽을 골라요 */
function wrCompare(units, typed) {
  const T = [...wrNorm(typed)], n = units.length, m = T.length, INF = 1e9;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF)), bk = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  dp[0][0] = 0;
  for (let i = 0; i < n; i++) {
    const opts = [];
    opts.push({ s: [...units[i].b], kana: false }); if (units[i].r) opts.push({ s: [...units[i].r], kana: true });
    for (let j = 0; j <= m; j++) {
      if (dp[i][j] >= INF) continue;
      for (const o of opts) {
        const maxK = Math.min(m, j + o.s.length + 3);
        for (let k = j; k <= maxK; k++) {
          const c = dp[i][j] + wrEdit(o.s, T.slice(j, k)) + (o.kana ? 0.001 : 0);
          if (c < dp[i + 1][k]) { dp[i + 1][k] = c; bk[i + 1][k] = { j, o }; }
        }
      }
    }
    // 앞부분만 쓴 경우를 위해 남는 글자는 뒤에서 '더 씀'으로 처리돼요
  }
  // 끝까지 다 쓴 경우 (남은 글자는 마지막 단위에 붙여서 '더 씀')
  let best = INF, bj = m;
  for (let j = 0; j <= m; j++) { const c = dp[n][j] + (m - j); if (c < best) { best = c; bj = j; } }
  const parts = []; let i = n, j = bj;
  while (i > 0) { const b = bk[i][j]; parts.unshift({ u: units[i - 1], o: b.o, g: T.slice(b.j, j) }); j = b.j; i--; }
  const extra = T.slice(bj);
  let errN = 0; const kana = [], errs = []; let html = '';
  parts.forEach((p, k) => {
    const ops = wrEdit(p.o.s, p.g, true); const bad = ops.some(x => x.t !== 'eq');
    if (p.o.kana && /[一-龯々]/.test(p.u.b)) kana.push(p.u.b);
    if (bad) {
      errN += ops.filter(x => x.t !== 'eq').length; const prev = errs[errs.length - 1];
      if (prev && prev.k === k - 1) { prev.e += p.u.b; prev.g += p.g.join(''); prev.k = k; }
      else { // 히라가나 한 글자만 다르면 앞의 한자까지 붙여서 보여줘요 (い→け 대신 開い→開け)
        const pv = parts[k - 1], withPrev = pv && /[一-龯々]/.test(pv.u.b) && !/[一-龯々]/.test(p.u.b);
        errs.push({ k, e: (withPrev ? pv.u.b : '') + p.u.b, g: (withPrev ? pv.g.join('') : '') + p.g.join('') });
      }
    }
    const cls = p.o.kana && /[一-龯々]/.test(p.u.b) ? ' class="kn" title="' + escHtml(p.u.b) + '을(를) 히라가나로 썼어요 (읽기는 맞아요)"' : '';
    let seg = '';
    for (const x of ops) seg += x.t === 'eq' ? escHtml(x.g) : x.t === 'del' ? `<span class="miss" title="빠진 글자">${escHtml(x.e)}</span>` : `<span class="x">${escHtml(x.g)}</span>`;
    html += cls ? `<span${cls}>${seg}</span>` : seg;
  });
  if (extra.length) { errN += extra.length; html += `<span class="x">${escHtml(extra.join(''))}</span>`; const last = errs[errs.length - 1]; if (last && last.k === parts.length - 1) last.g += extra.join(''); else errs.push({ k: parts.length, e: '', g: extra.join('') }); }
  // 설명용 앞뒤 문맥
  for (const e of errs) { const lo = Math.max(0, e.k - 2 - (e.e.length ? 0 : 0)); e.ctxE = parts.slice(Math.max(0, lo), Math.min(parts.length, e.k + 3)).map(p => p.u.b).join(''); delete e.k; }
  return { ok: errN === 0, n: errN, kana, errs, html, done: m > 0 && bj === m && dp[n][bj] < INF };
}

/* ---------- 찾아보기 칸 (단어장·문법·한자 + 단어장에 없으면 AI) ---------- */
function wrLookup({ onInsert, onLook, title = '찾아보기' } = {}) {
  const looked = [];
  const input = h('input', { type: 'search', lang: 'ja', placeholder: '한국어·일본어로 찾기 (예: 건강, 開)', 'aria-label': '찾아보기' });
  const res = h('div', { class: 'wl-res' }, h('div', { class: 'muted sm' }, '쓰다가 모르는 말을 찾아 "넣기"로 바로 넣을 수 있어요.'));
  const hist = h('div', { class: 'wl-hist' });
  const note = h('div', { class: 'wl-note' }, '넣은 단어·문법은 "쓰려다 몰랐던 말"로 기록돼서 복습에 들어가요.');
  const el = h('aside', { class: 'wl-p' }, h('h3', {}, title, h('span', {}, '단어장·문법·한자')), input, res, hist, note);
  const stTag = id => { const s = status(id); return h('span', { class: 'wl-st' }, { n: '미학습', a: '학습 중', l: '학습 중', m: '익힘' }[s] || '미학습'); };
  const drawHist = () => { hist.innerHTML = ''; if (!looked.length) return; hist.append(h('div', { class: 'wl-g' }, '이번에 찾아본 말'), h('div', { class: 'wl-chips' }, looked.map(x => h('span', { lang: 'ja' }, x)))); };
  const look = (label, id, ins) => { if (!looked.includes(label)) looked.push(label); drawHist(); onLook && onLook({ label, id, ins }); };
  const insBtn = (text, label, id) => h('button', { class: 'wl-ins', onclick: () => { onInsert && onInsert(text); look(label, id, true); api.after && api.after(); } }, '넣기');
  async function askAI(q, box) {
    box.innerHTML = ''; box.append(h('div', { class: 'muted sm' }, 'AI가 일본어로 바꾸는 중…'));
    try {
      const lv = typeof studyLevel === 'function' ? studyLevel() : 4;
      const a = await aiJSON(`한국인 일본어 학습자(JLPT N${lv} 공부 중)가 일본어 글을 쓰다가 모르는 표현을 물어봤어요.
한국어: "${q}"
이 뜻을 자연스럽고 쉬운 일본어(です・ます체가 어울리면 그렇게)로 쓰세요. 학습자가 배운 문법: ${learnedContext(lv, 40)}
JSON만: {"ja":"일본어","r":"전체 히라가나 읽기","grammar":["쓰인 문법 패턴"],"note":"한 줄 설명(한국어)"}`, { modelTier: 'default' });
      if (!a?.ja) throw { code: 'empty' };
      const c = await aiJSON(`다음 번역을 검사하세요. 한국어 "${q}" → 일본어 "${a.ja}"
뜻이 정확하고 문법이 맞고 자연스러운가요? 틀렸으면 고친 일본어를 주세요.
JSON만: {"ok":true,"fix":"틀렸을 때만 고친 일본어","why":"틀렸을 때 이유"}`, { modelTier: 'quick' }).catch(() => null);
      const ja = c && c.ok === false && c.fix ? c.fix : a.ja;
      box.innerHTML = '';
      box.append(h('div', { class: 'wl-ai' }, h('span', { class: 'muted sm' }, `"${q}"`), h('b', { lang: 'ja' }, ja),
        h('small', { class: 'muted' }, c ? (c.ok === false ? `다른 AI가 고쳤어요 · ${c.why || ''}` : '다른 AI가 한 번 더 확인했어요') : '검수 응답이 없어서 확인하지 못했어요', (a.grammar || []).length ? ` · 쓰인 문법 ${a.grammar.join(', ')}` : ''),
        a.note ? h('small', {}, a.note) : null,
        h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm', onclick: () => { onInsert && onInsert(ja); look(q, null, true); api.after && api.after(); } }, '넣기'))));
    } catch (e) { box.innerHTML = ''; box.append(h('div', { class: 'note warn' }, aiErrorText(e))); }
  }
  const draw = () => {
    const q = input.value.trim(); res.innerHTML = '';
    if (!q) { res.append(h('div', { class: 'muted sm' }, '쓰다가 모르는 말을 찾아 "넣기"로 바로 넣을 수 있어요.')); return; }
    const r = typeof searchAll === 'function' ? searchAll(q) : { v: findWords(q), g: [], k: [] };
    const v = (r?.v || []).slice(0, 4), g = (r?.g || []).slice(0, 3), k = (r?.k || []).slice(0, 2);
    if (v.length) res.append(h('div', { class: 'wl-g' }, '단어'), ...v.map(x => h('div', { class: 'wl-r' }, h('span', {}, h('b', { lang: 'ja' }, x.w), x.r && x.r !== x.w ? h('span', { class: 'wl-rd', lang: 'ja' }, x.r) : null, stTag(x.id)), h('span', { class: 'wl-m' }, x.m), insBtn(String(x.w).split(/[;；]/)[0].trim(), String(x.w).split(/[;；]/)[0].trim(), x.id))));
    if (g.length) res.append(h('div', { class: 'wl-g' }, '문법'), ...g.map(x => h('div', { class: 'wl-r' }, h('span', {}, h('b', { lang: 'ja' }, x.p), stTag(x.id)), h('span', { class: 'wl-m' }, x.m), insBtn(String(x.p).replace(/[〜～~]|[（(].*?[)）]/g, '').split(/[・／/]/)[0].trim(), x.p, x.id))));
    if (k.length) res.append(h('div', { class: 'wl-g' }, '한자'), ...k.map(x => h('div', { class: 'wl-r' }, h('span', {}, h('b', { lang: 'ja' }, x.c), h('span', { class: 'wl-rd', lang: 'ja' }, [x.on, x.kun].filter(Boolean).join(' · '))), h('span', { class: 'wl-m' }, x.m), h('button', { class: 'wl-ins ghost', onclick: () => kanjiDetail(x) }, '보기'))));
    const aiBox = h('div');
    if (App.sample && /[가-힣]/.test(q)) res.append(h('div', { class: 'wl-g' }, v.length || g.length ? '문장으로 쓰고 싶다면' : '단어장에 없어요'), aiBox, h('button', { class: 'btn ghost sm full', onclick: () => askAI(q, aiBox) }, `AI에게 "${q.length > 14 ? q.slice(0, 14) + '…' : q}" 일본어로 묻기`));
    if (!v.length && !g.length && !k.length && !/[가-힣]/.test(q)) res.append(h('div', { class: 'muted sm' }, '단어장에서 찾지 못했어요.'));
  };
  let t = null; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(draw, 200); });
  const api = { el, looked, focus: () => input.focus(), set: q => { input.value = q; draw(); }, after: null };
  return api;
}
/* 찾아보기 칸 붙이기: PC는 오른쪽, 폰은 아래 버튼 → 시트 */
function wrLookupHost(lk) {
  if (!mmPhone()) return h('div', { class: 'wl-side' }, lk.el);
  const sheet = h('div', { class: 'wl-sheet', hidden: true }, h('div', { class: 'wl-grab', onclick: () => { sheet.hidden = true; } }), h('button', { class: 'wl-close', onclick: () => { sheet.hidden = true; } }, '닫기'), lk.el);
  const fab = h('button', { class: 'wl-fab', onclick: () => { sheet.hidden = !sheet.hidden; if (!sheet.hidden) lk.focus(); } }, '찾아보기');
  lk.after = () => { sheet.hidden = true; }; // 넣으면 시트를 닫고 쓰던 칸으로
  return h('div', {}, fab, sheet);
}
function wrInsertAt(ta, text) {
  if (!ta) return;
  const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0, s) + text + ta.value.slice(e); ta.focus(); ta.selectionStart = ta.selectionEnd = s + text.length;
  ta.dispatchEvent(new Event('input'));
}
/* 찾아서 넣은 단어·문법 → "쓰려다 몰랐던 말": 학습 중으로 두고 내일 복습에 넣어요 */
function wrMarkLooked(id) {
  if (!id || !App.byId[id]) return;
  const p = ensureP(id); const was = p.s;
  setStatus(id, 'l'); p.add = App.today; p.lk = App.today;
  if (was === 'm') (App.droppedMastered = App.droppedMastered || []).push(id);
  markDirty('prog:' + chunkOf(canon(id)));
}
const WR_SKILL = { '한자 표기': 'write', '표기': 'write', '읽기·표기': 'read', '조사': 'form', '활용': 'form', '접속': 'form', '인용': 'form', '시제': 'form', '높임': 'form', '자동사·타동사': 'cmp', '어휘': 'mean', '모름': 'mean', '빠뜨림': 'form', '오타': 'write' };
function wrItemOf(c) {
  const g = c.g && typeof matchGrammar === 'function' ? matchGrammar(c.g) : null;
  if (g) return { id: g.id, area: 'g' };
  if (c.w) { const v = (typeof matchVocab === 'function' ? matchVocab(c.w) : null) || (typeof findWords === 'function' ? findWords(c.w).find(x => x.w.split(/[;；]/)[0] === c.w) : null); if (v) return { id: v.id, area: 'v' }; }
  return null;
}

/* ---------- 뉴스 필사 ---------- */
const copyPath = d => 'copy/' + d;
async function loadCopy(d) { try { const s = await App.db.doc(copyPath(d)).get(); return s.exists ? s.data() : null; } catch { return null; } }
async function loadCopies(days = 60) {
  try { const snap = await App.db.collection('copy').get(); const from = addDays(App.today, -days); return snap.docs.map(d => d.data()).filter(x => x?.date >= from); } catch { return []; }
}
const COPY_HOW = [['see', '보고 쓰기'], ['hide', '가리고 쓰기'], ['listen', '듣고 쓰기']];
async function copyNews(host, doc, P) {
  const sample = !!doc.sample;
  const rec = (!sample && App.db ? await loadCopy(doc.date) : null) || { date: doc.date, title: plainJa(doc.title_ja || ''), sents: {} };
  rec.n = P.sents.length;
  const pf = studyPrefs.copy = studyPrefs.copy || {};
  let how = pf.how || 'hide', active = 0;
  const save = () => { if (sample || !App.db) return; rec.at = Date.now(); writeDoc(copyPath(doc.date), clone(rec)).catch(() => { }); };
  const areas = []; // 문장별 textarea
  const lk = wrLookup({
    onInsert: text => wrInsertAt(areas[active], text),
    onLook: ({ id, ins }) => { const r = rec.sents[active] = rec.sents[active] || {}; if (how !== 'see') r.looked = true; if (ins && id && !sample) wrMarkLooked(id); },
  });
  const sumEl = h('span', { class: 'muted sm' });
  const drawSum = () => { const v = Object.values(rec.sents).filter(x => x.at); sumEl.textContent = `필사 ${v.length}/${P.sents.length} · 정확 ${v.filter(x => x.ok).length}` + (v.some(x => x.looked) ? ` · 찾아보고 씀 ${v.filter(x => x.looked).length}` : ''); };
  const list = h('div', { class: 'cp-list' });
  const bar = h('div', { class: 'cp-bar' }, h('div', { class: 'mm-seg' }, COPY_HOW.map(([k, t]) => h('button', { class: k === how ? 'on' : '', onclick: e => { how = pf.how = k; savePrefs(); [...e.currentTarget.parentElement.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); draw(); } }, t))), h('span', { class: 'sp' }), sumEl);
  host.append(bar, h('div', { class: 'wl' }, list, wrLookupHost(lk)));
  if (sample) host.prepend(h('div', { class: 'nv-sample' }, '예시 기사예요. 필사해도 기록에 남지 않아요.'));
  function card(s, i) {
    const r = rec.sents[i] || {};
    const hideOrig = how !== 'see' && !r.at;
    const orig = h('div', { class: 'cp-orig' + (hideOrig ? ' hid' : ''), lang: 'ja', html: s.html });
    const ko = h('div', { class: 'cp-ko' + (how === 'listen' && !r.at ? ' hid' : '') }, s.ko);
    const ta = h('textarea', { lang: 'ja', rows: 2, placeholder: how === 'listen' ? '듣고 받아 쓰기' : how === 'hide' ? '한국어 뜻을 보고 일본어로' : '원문을 보고 따라 쓰기', onfocus: () => { active = i; } }, r.t || '');
    areas[i] = ta;
    const out = h('div');
    const label = h('span', { class: 'cp-k' }, `문장 ${i + 1}`, r.at ? (r.ok ? h('span', { class: 'cp-ok' }, ' · 정확해요') : h('span', { class: 'cp-no' }, ` · ${r.n}곳 달라요`)) : ' · 쓰는 중', r.looked ? h('span', { class: 'muted' }, ' · 찾아보고 씀') : null, r.peek ? h('span', { class: 'muted' }, ' · 원문 봄') : null);
    const peek = h('button', { class: 'btn ghost sm', onclick: () => { orig.classList.remove('hid'); ko.classList.remove('hid'); (rec.sents[i] = rec.sents[i] || {}).peek = true; setTimeout(() => { if (!(rec.sents[i] || {}).at) { orig.classList.add('hid'); if (how === 'listen') ko.classList.add('hid'); } }, 2500); } }, '원문 잠깐 보기');
    const say = h('button', { class: 'btn ghost sm', onclick: () => TTS.speak([{ s: 'N', t: s.ja }], how === 'listen' ? 0.85 : 0.95) }, '🔈 듣기');
    const chk = h('button', { class: 'btn sm', onclick: () => check() }, '확인');
    const box = h('div', { class: 'cp-s' + (r.at ? (r.ok ? ' ok' : ' no') : '') }, label, how === 'see' || r.at ? orig : orig, ko, ta, h('div', { class: 'row end gap' }, how !== 'see' && !r.at ? peek : null, say, chk), out);
    if (r.at) showResult(r);
    function showResult(r) {
      out.innerHTML = '';
      out.append(h('div', { class: 'cp-res', lang: 'ja', html: r.html || '' }));
      if (r.kana?.length) out.append(h('div', { class: 'muted sm' }, `히라가나로 쓴 곳 ${r.kana.join(', ')} · 읽기는 맞아서 정답으로 쳤어요. 한자 표기도 연습해 보세요.`));
      if (!r.ok) {
        if (r.ai?.length) r.ai.forEach(a => out.append(h('div', { class: 'cp-why' }, h('span', { class: 'cp-tag' }, a.tag || '차이'), h('b', { lang: 'ja' }, `${a.from || '(빠짐)'} → ${a.to || '(필요 없음)'}`), ' ', a.why || '')));
        else if (r.aiWait) out.append(h('div', { class: 'muted sm' }, 'AI가 왜 틀렸는지 설명을 쓰는 중…'));
        else (r.errs || []).forEach(e => out.append(h('div', { class: 'cp-why' }, h('span', { class: 'cp-tag' }, '차이'), h('b', { lang: 'ja' }, `${e.g || '(빠짐)'} → ${e.e || '(필요 없음)'}`))));
        if (r.aiNote) out.append(h('div', { class: 'cp-chk' }, r.aiNote));
      }
    }
    async function check() {
      const t = ta.value.trim(); if (!t) { toast('먼저 써 주세요.'); return; }
      const cmp = wrCompare(wrUnits(s.html), t);
      const prev = rec.sents[i] || {};
      const r = rec.sents[i] = { ...prev, t, ok: cmp.ok, n: cmp.n, kana: cmp.kana, errs: cmp.errs, html: cmp.html, how, at: Date.now(), ai: null, aiNote: '' };
      if (!prev.first) r.first = { ok: cmp.ok, n: cmp.n, how, looked: !!prev.looked, peek: !!prev.peek };
      box.className = 'cp-s ' + (r.ok ? 'ok' : 'no');
      label.replaceWith(h('span', { class: 'cp-k' }, `문장 ${i + 1}`, r.ok ? h('span', { class: 'cp-ok' }, ' · 정확해요') : h('span', { class: 'cp-no' }, ` · ${r.n}곳 달라요`), r.looked ? h('span', { class: 'muted' }, ' · 찾아보고 씀') : null));
      orig.classList.remove('hid'); ko.classList.remove('hid');
      save(); drawSum();
      if (r.ok || !App.sample) { r.aiWait = false; showResult(r); return; }
      r.aiWait = true; showResult(r);
      try {
        const ex = await copyExplain(s.ja, t, cmp.errs);
        r.ai = ex.items; r.aiNote = ex.note; r.aiWait = false;
        // 처음 확인했을 때만 학습 기록에 (고쳐 쓰고 다시 확인한 건 기록하지 않아요)
        if (!sample && !prev.first) for (const a of ex.items) { const it = a.w ? wrItemOf({ w: a.w }) : null; if (it) recordAnswer([it.id], false, it.area, null, '필사', WR_SKILL[a.tag] || 'write'); }
        save(); showResult(r);
      } catch (e) { r.aiWait = false; r.aiNote = 'AI 설명을 받지 못했어요. 차이는 위에 표시한 그대로예요.'; showResult(r); }
    }
    return box;
  }
  function draw() { list.innerHTML = ''; areas.length = 0; P.sents.forEach((s, i) => list.append(card(s, i))); drawSum(); }
  draw();
}
/* 필사 차이 설명: 코드가 찾은 차이만 설명하고, 다른 AI가 설명이 맞는지 확인 */
async function copyExplain(orig, typed, errs) {
  const list = errs.map((e, k) => `${k}. 원문 쪽 "${e.e}" / 학습자 "${e.g}" (주변: ${e.ctxE})`).join('\n');
  const out = await aiJSON(`일본어 필사(따라 쓰기) 채점 설명입니다. 차이는 코드가 이미 찾았어요. 각 차이를 한국어로 짧게 설명하세요.
원문: ${orig}
학습자: ${typed}
차이:
${list}
JSON 배열만: [{"k":0,"tag":"한자 표기|읽기·표기|조사|활용|자동사·타동사|어휘|빠뜨림|오타","from":"학습자 문장에 그대로 있는 틀린 부분(빠뜨렸으면 빈칸)","to":"원문에 그대로 있는 맞는 부분","why":"왜 다른지 한 문장(소리가 같은 한자, 자동사/타동사 등)","w":"관련 단어의 사전형(있으면)"}]
규칙: 원문·학습자 문장에 없는 내용을 지어내지 마세요. 단순히 키보드로 잘못 친 것이면 tag는 오타.`, { modelTier: 'default' });
  let items = (Array.isArray(out) ? out : unwrapArray(out) || []).filter(a => a && (a.to === '' || orig.includes(a.to || '')) && (!a.from || typed.includes(a.from))).slice(0, 6);
  if (!items.length) return { items: [], note: 'AI 설명이 원문과 맞지 않아서 보여주지 않았어요. 차이는 위에 표시한 그대로예요.' };
  const chk = await aiJSON(`일본어 필사 채점 설명을 검사하세요.
원문: ${orig}
학습자: ${typed}
설명: ${JSON.stringify(items.map((a, k) => ({ k, from: a.from, to: a.to, why: a.why })))}
각 설명이 사실과 맞는지(특히 한자 뜻·읽기, 자동사/타동사 구분) 확인하세요. JSON 배열만: [{"k":0,"ok":true}]`, { modelTier: 'quick' }).catch(() => null);
  const okSet = Array.isArray(chk) ? new Set(chk.filter(x => x && x.ok !== false).map(x => +x.k)) : null;
  const kept = okSet ? items.filter((a, k) => okSet.has(k)) : items;
  const dropped = items.length - kept.length;
  return { items: kept, note: okSet ? (dropped ? `다른 AI가 설명 ${dropped}개가 맞지 않다고 해서 뺐어요. 차이는 위 표시를 보세요.` : 'AI 확인 · 코드가 찾은 차이를 AI가 설명했고, 다른 AI가 설명이 맞는지 한 번 더 확인했어요.') : '검수 응답이 없어서 설명을 한 번만 확인했어요.' };
}

/* ---------- 일기 ---------- */
async function loadDiaries() { try { const snap = await App.db.collection('diary').get(); return snap.docs.map(d => d.data()).filter(Boolean).sort((a, b) => String(b.date + b.id).localeCompare(String(a.date + a.id))); } catch { return []; } }
const WR_GRAMMAR_TAGS = new Set(['조사', '활용', '접속', '인용', '시제', '높임', '자동사·타동사']);
async function diaryCorrect(text, topic, objection) {
  const lv = typeof studyLevel === 'function' ? studyLevel() : 4;
  const out = await aiJSON(`한국인 일본어 학습자(JLPT N${lv} 공부 중)가 쓴 일본어 일기를 첨삭하세요. (괄호) 안 한국어는 일본어로 몰라서 쓴 부분이에요.
[일기]
${text}
${topic ? `이번에 써 보려고 한 문형: ${topic}\n` : ''}규칙
- 문장마다 틀린 곳만 최소한으로 고치세요. 맞는 표현을 취향대로 바꾸지 마세요. 문체(です・ます / 보통체)와 내용은 그대로.
- (괄호) 한국어는 자연스러운 일본어로 바꾸고 tag를 "모름"으로.
- '자연스러움'은 틀리지 않았지만 더 자연스러운 표현이 있을 때만 쓰세요.
- 문법 문제면 g에 문형(예: 〜と言う, 〜ために), 단어 문제면 w에 단어 사전형을 넣으세요.
- alts: 고친 부분(to) 대신 빈칸에 넣으면 확실히 틀리는 그럴듯한 오답 2개(학습자가 쓴 from과 달라야 함).
JSON만: {"sents":[{"orig":"원래 문장 그대로","ko":"고친 문장의 한국어 뜻","cors":[{"from":"orig에 그대로 있는 부분","to":"고친 부분","tag":"조사|활용|접속|인용|자동사·타동사|어휘|표기|시제|높임|모름|자연스러움","why":"한국어 이유 한 문장","g":"","w":"","alts":["",""]}]}],"used":["맞게 쓴 학습 문법 문형"]}`, { modelTier: 'default' });
  const sents = (out?.sents || []).filter(s => s && s.orig).map(s => ({ orig: String(s.orig), ko: String(s.ko || ''), cors: (s.cors || []).filter(c => c && c.from && String(s.orig).includes(c.from) && c.to !== undefined && c.from !== c.to).slice(0, 6) }));
  const flat = []; sents.forEach((s, si) => s.cors.forEach((c, ci) => flat.push({ si, ci, orig: s.orig, from: c.from, to: c.to, tag: c.tag, why: c.why })));
  let verdict = null;
  if (flat.length) verdict = await aiJSON(`일본어 일기 첨삭을 검사하세요. 각 고침이 정말 필요한지(원래 표현이 문법적으로 틀렸거나 뜻이 안 통하는지), 고친 표현이 맞는지 확인하세요.${objection ? `\n학습자의 이의: "${objection}" — 이 이의가 맞으면 해당 고침은 ok:false로.` : ''}
${flat.map((x, k) => `${k}. 문장 「${x.orig}」 : 「${x.from}」→「${x.to}」 (${x.tag}) ${x.why}`).join('\n')}
JSON 배열만: [{"k":0,"ok":true,"why":"ok가 false일 때 이유"}]`, { modelTier: 'default' }).catch(() => null);
  const vmap = Array.isArray(verdict) ? Object.fromEntries(verdict.filter(Boolean).map(v => [+v.k, v])) : null;
  flat.forEach((x, k) => { const c = sents[x.si].cors[x.ci]; const v = vmap?.[k]; c.agree = vmap ? v?.ok !== false : false; c.vwhy = v?.why || ''; c.apply = c.agree && c.tag !== '자연스러움'; });
  for (const s of sents) { let f = s.orig; for (const c of s.cors) if (c.apply) { if (f.includes(c.from)) f = f.replace(c.from, c.to); else c.apply = false; } s.fixed = f; }
  // 전체 글에 고친 곳만 반영 (AI가 빠뜨린 문장도 원래대로 남아요)
  let full = text;
  for (const s of sents) { if (s.fixed === s.orig) continue; if (full.includes(s.orig)) full = full.replace(s.orig, s.fixed); else for (const c of s.cors) if (c.apply && full.includes(c.from)) full = full.replace(c.from, c.to); }
  return { sents, full, used: (out?.used || []).filter(x => typeof x === 'string').slice(0, 8), checked: !!vmap };
}
/* 고친 문장 표시: 지운 곳은 빨간 줄, 고친 곳은 남색 밑줄 */
function wrDiffHtml(a, b) {
  const ops = wrEdit([...a], [...b], true); let html = '', del = '', ins = '';
  const flush = () => { if (del) html += `<del>${escHtml(del)}</del>`; if (ins) html += `<ins>${escHtml(ins)}</ins>`; del = ins = ''; };
  for (const o of ops) { if (o.t === 'eq') { flush(); html += escHtml(o.g); } else if (o.t === 'sub') { del += o.e; ins += o.g; } else if (o.t === 'del') del += o.e; else ins += o.g; }
  flush(); return html;
}
/* 반복되는 실수: 최근 21일 일기·필사에서 같은 종류를 3번 이상 */
function wrRepeat(diaries, copies) {
  const from = addDays(App.today, -21), cnt = {};
  for (const d of diaries) if (d.date >= from) for (const s of d.sents || []) for (const c of s.cors || []) if (c.apply && c.tag !== '모름') { const key = c.tag + '|' + (c.g || c.w || c.to); (cnt[key] = cnt[key] || { tag: c.tag, what: c.g || c.w || `${c.from}→${c.to}`, n: 0, src: '일기' }).n++; }
  for (const r of copies) if (r.date >= from) for (const s of Object.values(r.sents || {})) for (const a of s.ai || []) { const key = a.tag + '|' + (a.w || a.to); (cnt[key] = cnt[key] || { tag: a.tag, what: a.w ? a.w : `${a.from}→${a.to}`, pair: `${a.to} ↔ ${a.from}`, n: 0, src: '필사' }).n++; }
  return Object.values(cnt).sort((a, b) => b.n - a.n);
}
/* 내 문장으로 문제 만들기 (qbank/mywrite) */
async function wrAddMyQuestions(qs) {
  if (!qs.length || !App.db) return;
  let b = App.banks.find(x => x.id === 'mywrite');
  if (!b) { b = { id: 'mywrite', created: App.today, source: 'mywrite', title: '내 문장 고치기', level: typeof studyLevel === 'function' ? studyLevel() : 4, qs: [] }; App.banks.push(b); }
  b.qs.push(...qs); b.qs = b.qs.slice(-200);
  await writeDoc('qbank/mywrite', clone(b)); App.base.banks[b.id] = clone(b);
}

/* ---------- 화면: 내 노트 → 필사·일기 ---------- */
async function renderWrite(v, sub = 'copy') {
  v.append(pageHead('필사·일기', '매일 아침 뉴스를 따라 쓰고, 일기를 써서 첨삭받아요. 틀린 곳과 찾아본 말이 학습 기록에 들어가요'));
  const seg = h('div', { class: 'mm-seg' }, [['copy', '뉴스 필사'], ['diary', '일기']].map(([k, t]) => h('button', { class: k === sub ? 'on' : '', onclick: () => nav('write', k) }, t)));
  const stat = h('span', { class: 'muted sm' });
  v.append(h('div', { class: 'mm-bar' }, seg, h('span', { class: 'sp' }), stat));
  const body = h('div', { class: 'wr-body' }); v.append(body);
  body.append(h('div', { class: 'muted' }, '불러오는 중…'));
  const [copies, diaries] = await Promise.all([loadCopies(60), loadDiaries()]);
  const wk = weekStart ? weekStart() : addDays(App.today, -6);
  const wkS = copies.filter(c => c.date >= wk).flatMap(c => Object.values(c.sents || {}).filter(s => s.at));
  stat.textContent = sub === 'copy' ? `이번 주 필사 ${wkS.length}문장 · 정확 ${wkS.filter(s => s.first?.ok ?? s.ok).length}` + (wkS.some(s => s.looked) ? ` · 찾아보고 씀 ${wkS.filter(s => s.looked).length}` : '') : `일기 ${diaries.length}편`;
  body.innerHTML = '';
  if (sub === 'diary') return diaryView(body, diaries, copies);
  // 뉴스 필사
  const top = h('div', { class: 'cp-top' }); body.append(top);
  const today = await loadNews(App.today);
  const todayCard = h('section', { class: 'card cp-today' });
  if (today?.status === 'ok') {
    const P = prepareNews(today), cr = copies.find(c => c.date === App.today), done = cr ? Object.values(cr.sents || {}).filter(s => s.at).length : 0;
    const how = (studyPrefs.copy || {}).how || 'hide';
    todayCard.append(h('div', { class: 'row gap' }, h('span', { class: 'nv-tag' }, '오늘의 뉴스'), h('span', { class: 'muted sm' }, `${md(today.date)} · N${today.level || 4} 쉬운 일본어 · ${P.sents.length}문장`)),
      P.title ? h('div', { class: 'cp-title', lang: 'ja', html: P.title.html }) : null, P.title?.ko ? h('div', { class: 'muted sm' }, P.title.ko) : null,
      h('div', { class: 'muted sm' }, '필사 방법'),
      h('div', { class: 'mm-seg' }, COPY_HOW.map(([k, t]) => h('button', { class: k === how ? 'on' : '', onclick: e => { studyPrefs.copy = Object.assign(studyPrefs.copy || {}, { how: k }); savePrefs(); [...e.currentTarget.parentElement.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); } }, t))),
      h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:wrap;gap:8px' }, h('span', { class: 'muted sm' }, `필사 ${done}/${P.sents.length} · 쓰면서 찾아보기 칸을 같이 쓸 수 있어요`),
        h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onclick: () => openNews(App.today) }, '먼저 읽기'), h('button', { class: 'btn', onclick: () => openNews(App.today, null, { copy: true }) }, done ? '이어서 필사' : '필사 시작'))));
  } else {
    todayCard.append(h('div', { class: 'row gap' }, h('span', { class: 'nv-tag' }, '오늘의 뉴스')), h('p', { class: 'muted' }, today ? '오늘 뉴스를 준비하지 못했어요. 아래 지난 뉴스로 필사할 수 있어요.' : '오늘의 뉴스는 아침에 준비돼요. 그동안 아래 지난 뉴스나 예시 기사로 필사할 수 있어요.'),
      h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onclick: async () => openNews(App.today, await loadSampleNews(), { copy: true }) }, '예시 기사로 필사해 보기')));
  }
  const rep = wrRepeat(diaries, copies).filter(x => x.src === '필사').slice(0, 5);
  const repCard = h('section', { class: 'card cp-rep' }, h('h2', {}, '자주 틀리는 것', h('span', {}, '최근 21일 필사')),
    rep.length ? h('div', {}, rep.map(x => h('div', { class: 'cor' }, h('div', {}, h('span', { class: 'cp-tag' }, x.tag), h('b', { lang: 'ja' }, x.pair || x.what), ` · ${x.n}번`, x.n >= 3 ? h('span', { class: 'cp-no' }, ' · 반복') : null)))) : h('p', { class: 'muted sm' }, '아직 필사 기록이 적어요. 틀린 곳이 쌓이면 여기에 종류별로 모여요.'),
    h('div', { class: 'cp-chk' }, '필사에서 틀린 곳은 코드가 원문과 글자 단위로 비교한 것이라 정확해요. AI는 왜 틀렸는지 설명만 하고, 틀린 단어는 복습에 들어가요.'));
  top.append(todayCard, repCard);
  const news = (await loadNewsList(30)).filter(n => n.status === 'ok' && n.date !== App.today);
  const hist = h('section', { class: 'card' }, h('h2', {}, '지난 뉴스 필사', h('span', {}, '안 한 기사도 다시 쓸 수 있어요')));
  if (!news.length) hist.append(h('p', { class: 'muted sm' }, '아직 지난 뉴스가 없어요.'));
  else hist.append(h('div', { class: 'nv-hist' }, news.map(n => { const c = copies.find(x => x.date === n.date), dn = c ? Object.values(c.sents || {}).filter(s => s.at) : [];
    return h('button', { onclick: () => openNews(n.date, null, { copy: true }) }, h('span', { class: 'd' }, n.date.slice(5).replace('-', '/')), h('span', { class: 't', lang: 'ja' }, plainJa(n.title_ja || '')),
      h('span', { class: 'r' + (dn.length ? '' : ' cp-todo') }, dn.length ? `${dn.length}/${c.n || dn.length} · 정확 ${dn.filter(s => s.first?.ok ?? s.ok).length}` : '아직 안 함')); })));
  body.append(hist);
}

function diaryView(body, diaries, copies) {
  const pf = studyPrefs.diary = studyPrefs.diary || {};
  // 오늘 써 볼 문형: 문제로는 풀어 봤는데 일기에 아직 안 쓴 문법
  const usedSet = new Set(App.state.dUsed || []);
  const lvNow = typeof studyLevel === 'function' ? studyLevel() : 4, seed = +App.today.replace(/-/g, '') % 97;
  const learned = allGrammar().filter(g => ['l', 'm', 'a'].includes(status(g.id))).sort((a, b) => Math.abs((a.l || lvNow) - lvNow) - Math.abs((b.l || lvNow) - lvNow) || ((hashStr(a.id + seed) > hashStr(b.id + seed)) ? 1 : -1)).map(g => g.id);
  const cand = [...new Set(recentGrammar(21).concat(learned))].filter(id => !usedSet.has(id) && App.byId[id]?.t === 'g' && inScope(id)).slice(0, 3);
  let topic = pf.topic && cand.includes(pf.topic) ? pf.topic : (cand[0] || '');
  const left = h('section', { class: 'card wr-edit' });
  const ta = h('textarea', { class: 'wr-diary', lang: 'ja', rows: 9, placeholder: '오늘 있었던 일을 일본어로 써 보세요. 모르는 말은 (한국어)로 써도 돼요.', oninput: () => { pf.draft = ta.value; savePrefs(); cnt.textContent = sentCount(); } }, pf.draft || '');
  const sentCount = () => { const n = ta.value.split(/[。！？!?\n]+/).filter(x => x.trim()).length; return `${n}문장`; };
  const cnt = h('span', { class: 'muted sm' }, sentCount());
  const chips = h('div', { class: 'wr-topic' });
  const hint = h('div', { class: 'muted sm' });
  const drawChips = () => {
    chips.innerHTML = '';
    cand.forEach(id => chips.append(h('button', { class: id === topic ? 'on' : '', lang: 'ja', onclick: () => { topic = id; pf.topic = id; savePrefs(); drawChips(); } }, App.byId[id].p)));
    chips.append(h('button', { class: !topic ? 'on' : '', onclick: () => { topic = ''; pf.topic = ''; savePrefs(); drawChips(); } }, '자유 주제'));
    hint.innerHTML = ''; if (topic) { const g = App.byId[topic]; hint.append(`「${g.p}」 ${g.m} — 일기에 한 번 넣어 보세요. `, h('button', { class: 'linkbtn', onclick: () => itemDetail(g) }, '설명 보기')); }
  };
  drawChips();
  const looked = [];
  const lk = wrLookup({ onInsert: t => wrInsertAt(ta, t), onLook: ({ label, id, ins }) => { if (ins) looked.push({ label, id }); } });
  const runBtn = h('button', { class: 'btn', onclick: () => run() }, 'AI 첨삭');
  left.append(h('h2', {}, '일기 쓰기', h('span', {}, dayTitle(App.today))),
    h('div', { class: 'muted sm' }, cand.length ? '오늘 써 볼 문형 · 문제로는 풀어 봤는데 일기에 아직 안 쓴 문법' : '오늘 써 볼 문형'), chips, hint, ta,
    h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' }, cnt, App.sample ? runBtn : aiMissing()));
  const result = h('div', { class: 'wr-result' });
  // 지난 일기
  const hist = h('section', { class: 'card' });
  const drawHist = () => { hist.innerHTML = ''; hist.append(h('h2', {}, '지난 일기', h('span', {}, `${diaries.length}편`)));
  if (!diaries.length) hist.append(h('p', { class: 'muted sm' }, '아직 저장한 일기가 없어요.'));
  else hist.append(h('div', { class: 'nv-hist' }, diaries.slice(0, 12).map(d => h('button', { onclick: () => showSaved(d) }, h('span', { class: 'd' }, d.date.slice(5).replace('-', '/')), h('span', { class: 't', lang: 'ja' }, (d.full || d.text || '').slice(0, 40)), h('span', { class: 'r' }, `고침 ${(d.sents || []).reduce((a, s) => a + s.cors.filter(c => c.apply).length, 0)}`))))); };
  drawHist();
  body.append(h('div', { class: 'wl' }, h('div', { class: 'wr-main' }, left, result), wrLookupHost(lk)), hist);

  let cur = null; // { text, topic, res }
  async function run(objection) {
    const text = ta.value.trim(); if (!text) { toast('먼저 일기를 써 주세요.'); return; }
    if (text.length > 1500) { toast('한 번에 1,500자까지 첨삭할 수 있어요.'); return; }
    const done = busy(runBtn, objection ? '다시 확인하는 중…' : '첨삭하는 중… (30초쯤)');
    try { const res = await diaryCorrect(text, topic ? App.byId[topic].p : '', objection); cur = { text, topic, res, saved: false }; drawResult(); result.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (e) { toast(aiErrorText(e), 'err'); } finally { done(); }
  }
  function corRow(c) {
    const it = wrItemOf(c);
    return h('div', { class: 'cor' + (c.apply ? '' : ' alt') },
      h('div', { class: 'pair', lang: 'ja' }, c.apply ? [h('span', { class: 'a' }, c.from), ' → ', h('span', { class: 'b' }, c.to)] : [h('span', {}, c.from), ' → ', h('span', { class: 'b' }, c.to)]),
      h('div', {}, h('span', { class: 'cp-tag' }, c.tag || '고침'), c.why || '', !c.apply ? h('span', { class: 'muted' }, c.tag === '자연스러움' ? ' (틀린 건 아니라 제안만 해요)' : ' (두 AI 의견이 달라서 고치지 않고 제안만 해요' + (c.vwhy ? ` · ${c.vwhy}` : '') + ')') : null),
      h('div', { class: 'm' }, it ? h('button', { class: 'linkbtn', onclick: () => itemDetail(App.byId[it.id]) }, `${itemLabel(App.byId[it.id])} 설명 보기`) : null, c.apply ? h('span', {}, '· 2차 검수 일치') : null));
  }
  /* 저장할 때 학습 기록에 들어갈 것 미리 계산 */
  function plan(res) {
    const err = [], know = [], ok = [];
    for (const s of res.sents) for (const c of s.cors) { if (!c.apply) continue; const it = wrItemOf(c); if (c.tag === '모름') { if (it) know.push(it.id); continue; } if (it) err.push({ ...it, skill: WR_SKILL[c.tag] || 'form', c }); }
    const errIds = new Set(err.map(x => x.id));
    for (const p of res.used) { const g = typeof matchGrammar === 'function' ? matchGrammar(p) : null; if (g && !errIds.has(g.id) && !ok.includes(g.id)) ok.push(g.id); }
    const qs = [];
    for (const s of res.sents) for (const c of s.cors) {
      if (!c.apply || c.tag === '모름' || c.tag === '자연스러움' || !c.to || c.to.length > 14 || !s.fixed.includes(c.to)) continue;
      const alts = (c.alts || []).filter(a => a && a !== c.to && a !== c.from).slice(0, 2); if (alts.length < 2) continue;
      const choices = shuffle([c.to, c.from, ...alts]); if (new Set(choices).size !== 4) continue;
      const it = wrItemOf(c);
      qs.push({ id: uid('mw'), area: it?.area === 'v' ? 'v' : 'g', sub: '내 문장 고치기', items: it ? [it.id] : [], prompt: `내가 일기에 쓴 문장이에요. 빈칸에 알맞은 것은?\n${s.fixed.replace(c.to, '（　　）')}`, choices, ans: choices.indexOf(c.to), expl: `내가 쓴 것: ${c.from} → ${c.to}\n${c.why || ''}`, mine: 1 });
    }
    return { err, know: [...new Set(know.concat(looked.map(x => x.id).filter(Boolean)))], ok: ok.slice(0, 5), qs: qs.slice(0, 3) };
  }
  function drawResult() {
    result.innerHTML = ''; if (!cur) return;
    const { res } = cur, p = plan(res);
    const applied = res.sents.reduce((a, s) => a + s.cors.filter(c => c.apply).length, 0), alts = res.sents.reduce((a, s) => a + s.cors.filter(c => !c.apply).length, 0);
    const fixedHtml = wrDiffHtml(cur.text, res.full ?? cur.text);
    const rep = wrRepeat(diaries, copies);
    const repNow = p.err.map(e => { const key = e.c.tag + '|' + (e.c.g || e.c.w || e.c.to); const r = rep.find(x => x.tag + '|' + (x.what) === key || (x.tag === e.c.tag && x.what === (e.c.g || e.c.w))); return r && r.n + 1 >= 3 ? `${r.what} · 최근 21일 ${r.n + 1}번` : null; }).filter(Boolean);
    const card = h('section', { class: 'card wr-res' },
      h('h2', {}, '첨삭 결과', h('span', { class: 'aitag' }, 'AI 첨삭')),
      h('div', { class: 'wr-fixed', lang: 'ja', html: fixedHtml }),
      h('div', {}, res.sents.flatMap(s => s.cors).length ? res.sents.flatMap(s => s.cors).map(corRow) : h('p', { class: 'muted' }, '고칠 곳이 없어요. 잘 썼어요!')),
      h('div', { class: 'cp-chk' }, res.checked ? `✓ 1차 첨삭 뒤 다른 AI가 고친 곳을 다시 확인했어요 (고침 ${applied} · 제안 ${alts})` : '검수 응답이 없어서 고친 곳을 모두 제안으로만 보여줘요', h('br'), '✓ 틀린 곳은 두 AI가 모두 맞다고 한 것만 학습 기록에 들어가요'));
    const recCard = h('section', { class: 'card rec' }, h('h2', {}, cur.saved ? '이번 일기에서 기록된 것' : '저장하면 기록될 것', h('span', {}, cur.saved ? '학습 기록에 들어갔어요' : '아직 저장 전')),
      h('div', { class: 'rw' }, h('b', {}, '맞게 쓴 문법'), h('div', {}, p.ok.length ? p.ok.map(id => h('span', { class: 'chip2 m', lang: 'ja' }, App.byId[id].p)) : h('span', { class: 'muted sm' }, '없음'), p.ok.length ? h('span', { class: 'muted sm' }, ' 직접 써서 맞음 → 정답 기록') : null)),
      h('div', { class: 'rw' }, h('b', {}, '틀린 곳'), h('div', {}, p.err.length ? p.err.map(e => h('span', { class: 'chip2 w', lang: 'ja' }, itemLabel(App.byId[e.id]))) : h('span', { class: 'muted sm' }, '없음'), p.err.length ? h('span', { class: 'muted sm' }, ' 오답 기록 → 학습 중으로') : null)),
      h('div', { class: 'rw' }, h('b', {}, '몰랐던 말'), h('div', {}, p.know.length ? p.know.map(id => h('span', { class: 'chip2', lang: 'ja' }, itemLabel(App.byId[id]))) : h('span', { class: 'muted sm' }, '없음'), p.know.length ? h('span', { class: 'muted sm' }, ' → 내일 복습 단어') : null)),
      repNow.length ? h('div', { class: 'rw' }, h('b', {}, '반복되는 실수'), h('div', {}, h('b', { class: 'cp-no' }, repNow.join(' / ')), ' → 홈 약점 카드에 떠요')) : null,
      h('div', { class: 'rw' }, h('b', {}, '문제로 만들기'), h('div', {}, p.qs.length ? `내 문장 고치기 ${p.qs.length}문제가 문제 은행에 들어가요` : '이번엔 만들 문제가 없어요', applied ? ` · 고친 문장 ${res.sents.filter(s => s.fixed !== s.orig).length}개는 순간 작문에 넣을 수 있어요` : '')));
    const objBtn = h('button', { class: 'btn ghost sm', disabled: cur.saved, onclick: () => objection() }, '이의 있어요 (다시 확인)');
    const drillBtn = h('button', { class: 'btn ghost sm', disabled: !applied, onclick: e => { let n = 0; for (const s of res.sents) if (s.fixed !== s.orig && s.ko) { App.drill.push({ id: uid('d'), ko: s.ko, jp: s.fixed, from: 'diary', at: App.today, ok: 0, ng: 0 }); n++; } markDirty('drill'); flushSaves(); e.currentTarget.disabled = true; toast(`순간 작문에 ${n}문장을 넣었어요.`); } }, '고친 문장 순간 작문에 추가');
    const saveBtn = h('button', { class: 'btn sm', disabled: cur.saved, onclick: () => saveIt(p, saveBtn) }, cur.saved ? '저장했어요' : '저장');
    card.append(h('div', { class: 'row end gap' }, objBtn, drillBtn, saveBtn));
    result.append(card, recCard);
  }
  function objection() {
    const tx = h('textarea', { rows: 3, placeholder: '예) 「行くことにしました」는 맞는 표현 아닌가요?' });
    const m = modal(h('div', { class: 'editdrill' }, h('h2', {}, '이의 있어요'), h('p', { class: 'muted sm' }, '어느 고침이 이상한지 적어 주세요. 다른 AI가 다시 확인해서, 이의가 맞으면 그 고침을 제안으로 바꿔요.'), tx,
      h('div', { class: 'row end gap' }, h('button', { class: 'btn ghost', onclick: () => m.close() }, '취소'), h('button', { class: 'btn', onclick: () => { const t = tx.value.trim(); if (!t) return; m.close(); run(t); } }, '다시 확인'))));
  }
  async function saveIt(p, btn) {
    const done = busy(btn, '저장 중…');
    try {
      const { res } = cur;
      for (const e of p.err) recordAnswer([e.id], false, e.area, null, '일기', e.skill);
      for (const id of p.ok) recordAnswer([id], true, 'g', null, '일기', 'form');
      for (const id of p.know) wrMarkLooked(id);
      App.state.dUsed = [...new Set((App.state.dUsed || []).concat(p.ok))].slice(-300); saveState();
      if (p.qs.length) await wrAddMyQuestions(p.qs);
      const id = App.today + '-' + Math.random().toString(36).slice(2, 6);
      const d = { id, date: App.today, text: cur.text, topic: cur.topic ? App.byId[cur.topic]?.p || '' : '', sents: res.sents, full: res.full, used: res.used, looked: looked.map(x => x.label), checked: res.checked, at: Date.now() };
      await writeDoc('diary/' + id, clone(d)); await flushSaves();
      diaries.unshift(d); cur.saved = true; pf.draft = ''; savePrefs();
      toast('일기를 저장하고 학습 기록에 반영했어요.'); drawResult(); drawHist();
    } catch (e) { console.error(e); toast('저장하지 못했어요.', 'err'); done(); }
  }
  function showSaved(d) {
    const o = overlay(`일기 · ${md(d.date)}`);
    o.body.append(h('section', { class: 'card wr-res' }, h('h2', {}, dayTitle(d.date), d.topic ? h('span', { lang: 'ja' }, `써 본 문형 ${d.topic}`) : null),
      h('div', { class: 'wr-fixed', lang: 'ja', html: d.full ? wrDiffHtml(d.text, d.full) : escHtml(d.text) }),
      h('div', {}, (d.sents || []).flatMap(s => s.cors).map(corRow)),
      d.looked?.length ? h('div', { class: 'muted sm' }, `찾아본 말: ${d.looked.join(', ')}`) : null));
  }
  if (pf.draft && !cur) { /* 쓰던 일기는 그대로 남아 있어요 */ }
}

/* 일본어 공부방 · 오늘의 뉴스 (매일 아침 기사 1개를 쉬운 일본어로) */
'use strict';
/*
  저장: news/<YYYY-MM-DD> = {
    date, status: 'ok' | 'fail', msg, level, topic,
    src: { title, link, outlet, pub },            ← 원문은 제목·링크만 (본문은 저장하지 않아요)
    facts: { nums: [], kata: [], kanji: [] },     ← 원문에 나온 숫자·가타카나·한자 낱말 (대조용)
    title_ja, title_furi, title_ko, sents: [{ ja, furi, ko }], words: [{ w, r, m }], grammar: [{ p, span, ko }],
    quiz: [{ q, choices, ans, ko, expl }], check: { ok, issues: [] }, read: { at, o, n }, reports: []
  }
  잘못된 읽기·오역을 막는 장치
  1) AI 두 번: 쓰는 AI → 따로 검수하는 AI(원문과 사실·읽기·번역·정답 대조, 고칠 수 없으면 문장 빼기)
  2) 코드 대조(이 파일): 숫자·가타카나 이름은 원문에 있는 것만, 아니면 그 문장을 빼요
  3) 후리가나는 AI 것을 그대로 믿지 않아요: 단어장 읽기와 같거나, 한자 하나하나의 음·훈으로 맞춰지는 읽기만 표시하고
     확인이 안 되면 후리가나를 빼고 점선으로 표시해요 (틀린 읽기를 보여주느니 안 보여줘요)
  4) 단어 뜻은 단어장에 있으면 단어장 뜻을 쓰고, 없을 때만 AI 뜻(표시)을 써요
  5) 문장이 2개 미만으로 남으면 그날 뉴스는 보여주지 않아요
*/
const NEWS_SPEC = level => `규칙
- 기사(제목·요약)에 있는 사실만 쓰세요. 숫자·날짜·시간·금액·인명·지명·단체명은 기사와 똑같이 쓰고(숫자는 아라비아 숫자), 기사에 없는 원인·의견·전망·배경 설명을 덧붙이지 마세요. 확실하지 않으면 그 내용을 빼세요.
- 문장 수는 기사 정보의 양에 맞춰 2~5문장. 정보가 적으면 문장을 줄이세요(억지로 늘리지 않기).
- JLPT N${level}~N${Math.max(1, level - 1)} 수준의 쉬운 어휘와 문법, です・ます체. 고유명사 표기는 기사 그대로.
- furi: ja와 글자 하나하나가 완전히 같은 문장에, 모든 한자에 {漢字|よみ} 형식으로 이 문맥에서의 히라가나 읽기를 붙이세요. 예: {毎朝|まいあさ}{起|お}きます. 사람 이름·땅 이름처럼 읽기를 확신할 수 없으면 읽기를 붙이지 말고 한자만 그대로 두세요.
- ko: 일본어 문장의 뜻을 더하거나 빼지 않은 자연스러운 한국어 번역.
- words: 학습할 단어 5~8개 {"w":"사전형 표기","r":"히라가나 읽기","m":"이 문맥에서의 한국어 뜻"} (문장에 실제로 나온 단어만)
- grammar: 문장에 쓰인 학습 문법 2~4개 {"p":"〜そうだ(伝聞)","span":"문장에 나온 부분 그대로","ko":"뜻·쓰임 한 줄"}
- quiz: 기사 내용 이해 문제 2개 {"q":"일본어 질문","choices":["","","",""],"ans":0,"ko":"질문의 한국어 뜻","expl":"한국어 해설(어느 문장이 근거인지)"} 정답은 기사 문장만으로 판단할 수 있고 하나뿐이어야 해요.
- topic: 생활|사회|날씨·계절|문화|과학|일·경제 중 하나`;
const NEWS_SCHEMA = `{"title_ja":"","title_furi":"","title_ko":"","sents":[{"ja":"","furi":"","ko":""}],"words":[],"grammar":[],"quiz":[],"topic":""}`;
function newsWriterPrompt(src, level) {
  return `당신은 일본어 교사입니다. 아래 일본 뉴스 기사를 한국인 학습자(JLPT N${level})가 읽을 수 있게 쉬운 일본어로 다시 쓰세요.
[기사]
제목: ${src.title}
요약: ${src.text}

${NEWS_SPEC(level)}
JSON만 출력: ${NEWS_SCHEMA}`;
}
function newsCheckerPrompt(src, draft, level) {
  return `당신은 꼼꼼한 일본어 교재 검수자입니다. 아래 [기사]를 쉬운 일본어로 다시 쓴 [초안]을 한 줄씩 검사하고 고치세요.
[기사]
제목: ${src.title}
요약: ${src.text}

[초안]
${JSON.stringify(draft)}

검사할 것
1. 사실: 초안의 모든 내용이 기사에 있는가? 숫자·날짜·이름·장소가 기사와 똑같은가? 기사에 없는 내용은 지우세요. 고칠 수 없는 문장은 통째로 빼세요.
2. 일본어: 문법이 맞고 자연스러운가? N${level} 수준인가?
3. 읽기: furi의 모든 {漢字|よみ}가 이 문맥에서 맞는 읽기인가? (예: 今日 きょう/こんにち, 一日 ついたち/いちにち, 人気 にんき/ひとけ 구분, 연탁·촉음 포함) 확신할 수 없는 고유명사는 {}를 없애고 한자만 남기세요. furi에서 {} 표시를 지운 글자는 ja와 완전히 같아야 해요.
4. 번역: ko가 일본어 뜻과 정확히 같은가? 더하거나 뺀 것이 없는가?
5. 단어: w·r·m이 맞는가? 문장에 실제로 나오는가?
6. 문법: span이 문장에 그대로 있는가? 설명이 맞는가?
7. 문제: 정답이 기사 문장만으로 하나로 정해지는가? 오답이 확실히 틀렸는가? 아니면 고치거나 빼세요.
결과를 같은 형태로 고쳐서 돌려주세요. 새 내용은 추가하지 마세요.
JSON만 출력: {"ok":true,"issues":[{"where":"sents[0].furi","what":"무엇이 틀렸고 어떻게 고쳤는지"}],"fixed":${NEWS_SCHEMA}}
ok는 고친 뒤 결과가 기사와 사실이 맞고 학습용으로 안전하면 true, 사실 확인이 안 되면 false.`;
}

/* ---------- 원문 대조용 낱말 뽑기 (원문 본문은 저장하지 않아요) ---------- */
const z2h = s => String(s || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[，、](?=\d{3})/g, '');
function srcFacts(text) {
  const t = z2h(text);
  return { nums: [...new Set(t.match(/\d+(?:[.,]\d+)?/g) || [])].map(x => x.replace(/,/g, '')), kata: [...new Set(t.match(/[ァ-ヺー]{2,}/g) || [])], kanji: [...new Set(t.match(/[一-龯々〆ヶ]{2,}/g) || [])] };
}

/* ---------- 읽기 확인: 단어장 → 한자 하나하나의 음·훈 ---------- */
const toHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const VOICE = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const HALF = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
let _kRead = null;
function kanjiReadings(ch) {
  if (!_kRead) { _kRead = new Map(); for (const k of App.M.kanji) { const set = new Set(); for (const x of String(k.on || '').split('・').concat(String(k.kun || '').split('・'))) { const y = toHira(x).replace(/[-－]/g, '').trim(); if (!y) continue; set.add(y.split('.')[0]); set.add(y.replace('.', '')); } _kRead.set(k.c, [...set].filter(Boolean)); } }
  return _kRead.get(ch) || null;
}
function readingVariants(r, first, last) {
  const out = new Set([r]);
  if (!first) { const v = VOICE[r[0]]; if (v) out.add(v + r.slice(1)); const p = HALF[r[0]]; if (p) out.add(p + r.slice(1)); if (r[0] === 'ち') out.add('じ' + r.slice(1)); if (r[0] === 'つ') out.add('ず' + r.slice(1)); }
  if (!last && r.length > 1 && 'つくちき'.includes(r[r.length - 1])) for (const x of [...out]) out.add(x.slice(0, -1) + 'っ');
  return [...out];
}
/* 한자만으로 된 낱말의 읽기가 한자 하나하나의 음·훈으로 맞춰지는지 */
function readingFits(kan, r) {
  const chars = [...kan]; r = toHira(r);
  const memo = new Map();
  const go = (i, pos) => {
    if (i === chars.length) return pos === r.length;
    const key = i + ':' + pos; if (memo.has(key)) return memo.get(key);
    const ch = chars[i] === '々' && i > 0 ? chars[i - 1] : chars[i];
    const rs = kanjiReadings(ch); let ok = false;
    if (rs) for (const base of rs) { for (const v of readingVariants(base, i === 0, i === chars.length - 1)) if (r.startsWith(v, pos) && go(i + 1, pos + v.length)) { ok = true; break; } if (ok) break; }
    memo.set(key, ok); return ok;
  };
  return chars.every(c => c === '々' || kanjiReadings(c)) && go(0, 0);
}
/* {K|R} 한 쌍 확인 → 'dict'(단어장과 같음) | 'kanji'(음·훈으로 맞음) | null(확인 안 됨) */
function verifyRuby(K, R) {
  R = toHira(R); if (!K || !R || !/^[ぁ-ゖー]+$/.test(R)) return null;
  const dict = kanjiReadMap().get(K);
  if (dict && dict.has(R)) return 'dict';
  const mix = mixedReadMap().get(K);
  if (mix && mix === alignFuri(K, R)) return 'dict';
  if (/^[一-龯々]+$/.test(K)) return readingFits(K, R) ? 'kanji' : null;
  const al = alignFuri(K, R); // 送り仮名가 섞인 경우 한자 부분만 따로
  if (!al) return null;
  let worst = 'dict';
  for (const [, k, r] of al.matchAll(/\{([^|{}]+)\|([^{}]+)\}/g)) { const v = verifyRuby(k, r); if (!v) return null; if (v === 'kanji') worst = 'kanji'; }
  return worst;
}
const escHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* ご飯·お金처럼 가나가 섞인 단어장 단어는 문맥이 정해져 있어서 가장 믿을 만해요: 위치별 읽기 */
function mixedPieces(ja) {
  const mix = mixedReadMap(), keys = [...mix.keys()].sort((a, b) => b.length - a.length), out = [];
  const used = new Array(ja.length).fill(false);
  for (const k of keys) { let from = 0, i; while ((i = ja.indexOf(k, from)) >= 0) { from = i + 1; if (used.slice(i, i + k.length).some(Boolean)) continue;
    if (/[一-龯々]/.test(k[0]) && i > 0 && /[一-龯々]/.test(ja[i - 1])) continue; if (/[一-龯々]/.test(k[k.length - 1]) && /[一-龯々]/.test(ja[i + k.length] || '')) continue;
    for (let j = i; j < i + k.length; j++) used[j] = true;
    let pos = i; for (const part of mix.get(k).split(/(\{[^|{}]+\|[^{}]+\})/)) { const mm = part.match(/^\{([^|{}]+)\|([^{}]+)\}$/); if (mm) { out.push({ s: pos, e: pos + mm[1].length, k: mm[1], r: mm[2] }); pos += mm[1].length; } else pos += part.length; } } }
  return out;
}
/* 후리가나 문장 → 확인된 읽기만 ruby로 (나머지 한자는 점선) */
function safeFuriHtml(ja, furi, stat, marks = []) {
  const mp = mixedPieces(ja);
  const plain = String(furi || '').replace(/\{([^|{}]+)\|[^{}]*\}/g, '$1');
  let segs = [];
  if (furi && plain === ja) {
    let last = 0;
    let pos = 0;
    for (const m of furi.matchAll(/\{([^|{}]+)\|([^{}]*)\}/g)) { if (m.index > last) { const t = furi.slice(last, m.index); segs.push({ t }); pos += t.length; } segs.push({ k: m[1], r: m[2], pos }); pos += m[1].length; last = m.index + m[0].length; }
    if (last < furi.length) segs.push({ t: furi.slice(last) });
  } else { stat.mismatch++; segs = [{ t: ja }]; }
  // AI가 읽기를 안 붙인 한자는 단어장 읽기로만 (autoFuri)
  const out = [];
  for (const s of segs) {
    if (s.t !== undefined) {
      const af = autoFuri(s.t);
      for (const m of af.split(/(\{[^|{}]+\|[^{}]+\})/)) { const mm = m.match(/^\{([^|{}]+)\|([^{}]+)\}$/); if (mm) { stat.dict++; out.push(`<ruby>${escHtml(mm[1])}<rt>${escHtml(mm[2])}</rt></ruby>`); } else out.push(escHtml(m).replace(/([一-龯々]+)/g, (x) => { stat.none++; return `<span class="nv-unv" title="읽기를 확인하지 못해서 후리가나를 붙이지 않았어요">${x}</span>`; })); }
      continue;
    }
    const pos = s.pos, end = pos + s.k.length, over = mp.filter(m => m.s < end && m.e > pos);
    if (over.length) { // 단어장 단어 안에 들어 있으면 단어장 읽기가 이겨요 (昼ご飯의 飯 → はん)
      if (over.length === 1 && over[0].s === pos && over[0].e === end) { if (toHira(s.r) !== over[0].r) stat.fixed = (stat.fixed || 0) + 1; else stat.dict++; out.push(`<ruby>${escHtml(s.k)}<rt>${escHtml(over[0].r)}</rt></ruby>`); continue; }
      stat.none++; out.push(`<span class="nv-unv" title="단어장 단어와 읽기 구간이 맞지 않아 표시하지 않았어요">${escHtml(s.k)}</span>`); continue;
    }
    const v = verifyRuby(s.k, s.r);
    if (v) { stat[v]++; const al = /[ぁ-ゖ]/.test(s.k) ? alignFuri(s.k, toHira(s.r)) : null; out.push(al ? al.split(/(\{[^|{}]+\|[^{}]+\})/).map(x => { const mm = x.match(/^\{([^|{}]+)\|([^{}]+)\}$/); return mm ? `<ruby>${escHtml(mm[1])}<rt>${escHtml(mm[2])}</rt></ruby>` : escHtml(x); }).join('') : `<ruby>${escHtml(s.k)}<rt>${escHtml(toHira(s.r))}</rt></ruby>`); }
    else { stat.none++; out.push(`<span class="nv-unv" title="AI 읽기 「${escHtml(s.r)}」를 단어장·한자 자료로 확인하지 못해서 표시하지 않았어요">${escHtml(s.k)}</span>`); }
  }
  let html = out.join('');
  for (const sp of marks) if (sp) { const e = escHtml(sp); if (!html.includes(e)) continue; html = html.replace(e, `<span class="nv-g">${e}</span>`); }
  return html;
}

/* ---------- 문서 → 화면용으로 검사·정리 ---------- */
function prepareNews(doc) {
  const f = doc.facts || { nums: [], kata: [], kanji: [] };
  const dictKata = new Set(allVocab().map(v => v.w).filter(w => /^[ァ-ヺー]+$/.test(w)));
  const stat = { dict: 0, kanji: 0, none: 0, mismatch: 0 }, dropped = [];
  const marks = (doc.grammar || []).map(g => String(g.span || '').trim()).filter(Boolean);
  const sents = [];
  (doc.sents || []).forEach((s, i) => {
    const ja = String(s.ja || '').trim(); if (!ja) return;
    const nums = (z2h(ja).match(/\d+(?:\.\d+)?/g) || []).filter(n => !f.nums.includes(n));
    const kata = (ja.match(/[ァ-ヺー]{3,}/g) || []).filter(k => !f.kata.some(x => x.includes(k) || k.includes(x)) && !dictKata.has(k));
    if (nums.length) return dropped.push({ i, why: `원문에 없는 숫자 ${nums.join(', ')}` });
    if (kata.length) return dropped.push({ i, why: `원문에 없는 이름 ${kata.join(', ')}` });
    if (!/[ぁ-ん]/.test(ja) || ja.length > 120) return dropped.push({ i, why: '문장 형태 이상' });
    sents.push({ ja, ko: String(s.ko || ''), html: safeFuriHtml(ja, s.furi, stat, marks.filter(m => ja.includes(m))) });
  });
  const allJa = sents.map(s => s.ja).join('');
  // 단어: 문장에 나온 것만, 단어장 우선
  const words = [];
  for (const w of doc.words || []) {
    const W = String(w.w || '').trim(), R = toHira(w.r || '').trim(); if (!W || !R) continue;
    const stem = W.replace(/[るうくすつぬぶむぐい]$/, '');
    if (!allJa.includes(W) && !(stem.length >= 1 && /[一-龯]/.test(stem) && allJa.includes(stem))) continue;
    const hit = allVocab().find(v => v.w === W && toHira(v.r) === R) || allVocab().find(v => v.w === W && allVocab().filter(x => x.w === W).length === 1);
    if (hit) { if (!words.some(x => x.id === hit.id)) words.push({ id: hit.id, w: hit.w, r: hit.r, m: hit.m, src: 'dict' }); continue; }
    const ok = /[一-龯]/.test(W) ? verifyRuby(W, R) : (/^[ぁ-ゖァ-ヺー]+$/.test(W) && toHira(W) === toHira(R) ? 'kana' : null);
    if (!ok) continue; // 읽기를 확인할 수 없는 새 단어는 빼요
    words.push({ id: null, w: W, r: R, m: String(w.m || ''), src: 'ai' });
  }
  // 문법: 문장에 실제로 있는 것만, 문법 목록과 연결
  const coreOf = p => String(p || '').replace(/[〜～~\s]|[（(].*?[)）]/g, '').split(/[・／/]/)[0];
  const grammar = [];
  for (const g of doc.grammar || []) {
    if (!g.span || !allJa.includes(g.span)) continue;
    const core = coreOf(g.p);
    const cands = core.length >= 2 ? allGrammar().filter(x => coreOf(x.p) === core) : [];
    const PAREN = { 伝聞: '전문', 様態: '양태', 推量: '추측', 理由: '이유', 目的: '목적', 条件: '조건', 仮定: '가정', 方向: '방향', 時間: '시간', 場所: '장소', 手段: '수단', 逆接: '역접', 進行: '진행', 状態: '상태' };
    const tag = (String(g.p).match(/[（(](.*?)[)）]/) || [])[1] || '';
    let hit = cands.length === 1 ? cands[0] : cands.find(x => tag && (x.p.includes(tag) || (PAREN[tag] && x.p.includes(PAREN[tag])))) || null; // 여러 개면 확실할 때만 연결
    if (hit && g.ko && !meanOverlap(hit.m, g.ko)) hit = null; // 뜻이 다르면(ために 목적↔이유 등) 연결하지 않아요
    grammar.push({ id: hit?.id || null, p: hit?.p || g.p, ko: hit?.m || g.ko, src: hit ? 'dict' : 'ai' });
  }
  // 문제: 형태가 바른 것만 (+ 단어장 단어로 만든 문제)
  const quiz = (doc.quiz || []).filter(q => q && q.q && Array.isArray(q.choices) && q.choices.length === 4 && new Set(q.choices).size === 4 && Number.isInteger(+q.ans) && +q.ans >= 0 && +q.ans < 4);
  const hold = doc.status !== 'ok' || doc.check?.ok === false || sents.length < 2;
  const title = doc.title_ja ? { html: safeFuriHtml(doc.title_ja, doc.title_furi, stat, []), ko: doc.title_ko || '' } : null;
  return { sents, words, grammar, quiz, dropped, stat, hold, title };
}

/* ---------- 불러오기 / 저장 ---------- */
const newsPath = d => 'news/' + d;
async function loadNews(d = App.today) { try { const s = await App.db.doc(newsPath(d)).get(); return s.exists ? s.data() : null; } catch { return null; } }
async function loadNewsList(days = 14) {
  try { const snap = await App.db.collection('news').get(); const from = addDays(App.today, -days); return snap.docs.map(d => d.data()).filter(x => x && x.date >= from).sort((a, b) => String(b.date).localeCompare(String(a.date))); } catch { return []; }
}

/* ---------- 홈 "지금 할 것" 목록의 한 줄 ---------- */
function newsTodayRow() {
  const row = h('button', { class: 'hli', onclick: () => openNews(App.today) }, h('span', { class: 'ck' }), h('span', { class: 't' }, h('b', {}, '오늘의 뉴스'), h('small', {}, '불러오는 중…')), h('span', { class: 'm' }, '5분'));
  loadNews().then(doc => {
    const t = row.querySelector('.t small'), ck = row.querySelector('.ck'), m = row.querySelector('.m');
    if (!doc) { t.textContent = '아침에 준비돼요 · 지금은 예시 기사로 화면을 볼 수 있어요'; return; }
    if (doc.status !== 'ok') { t.textContent = '오늘은 준비하지 못했어요 · 눌러서 이유 보기'; return; }
    const p = prepareNews(doc);
    if (p.hold) { t.textContent = '검수에서 걸러졌어요 · 눌러서 이유 보기'; return; }
    t.innerHTML = ''; t.append(h('span', { lang: 'ja' }, plainJa(doc.title_ja || '')), ` · ${p.sents.length}문장 · 단어 ${p.words.length}`);
    if (doc.read) { row.classList.add('done'); ck.classList.add('on'); ck.textContent = '✓'; m.textContent = `${doc.read.o}/${doc.read.n}`; }
  });
  return row;
}

/* 원문 링크: 원문 · 보관본(원문이 내려가도 열려요) · 제목으로 찾기 */
function srcLinks(src) {
  if (!src) return [];
  const a = (href, t, title) => h('a', { href, target: '_blank', rel: 'noopener', title }, t);
  const q = encodeURIComponent(`"${String(src.title || '').slice(0, 60)}"`);
  return [src.link ? a(src.link, '원문 ↗', '뉴스사 페이지 (시간이 지나면 내려갈 수 있어요)') : null,
    src.archive ? a(src.archive, '보관본 ↗', '인터넷 아카이브에 저장해 둔 원문 (원문이 내려가도 열려요)') : null,
    src.title ? a('https://www.google.com/search?q=' + q, '제목으로 찾기 ↗', '원문 제목으로 검색') : null,
    src.archive ? null : h('span', { class: 'muted' }, '원문이 안 열리면 제목으로 찾아보세요')].filter(Boolean);
}
/* ---------- 뉴스 읽기 화면 ---------- */
/* 예시 기사: 실제 뉴스가 아직 없을 때 화면이 어떻게 생겼는지 보는 용도 (저장·기록 안 함) */
async function loadSampleNews() { const d = await fetch('data/news-sample.json').then(r => r.json()); d.date = App.today; d.facts = srcFacts(d.src.title + '\n' + d.srcText); delete d.srcText; return d; }
async function openNews(d = App.today, given = null, opts = {}) {
  const o = overlay(given?.sample ? '오늘의 뉴스 · 예시' : '오늘의 뉴스');
  o.body.closest('.ovin')?.classList.add('wide');
  o.body.append(h('div', { class: 'muted' }, '불러오는 중…'));
  const doc = given || await loadNews(d);
  o.body.innerHTML = '';
  if (!doc || doc.status !== 'ok') {
    o.body.append(h('div', { class: 'card nv-empty' }, h('h2', {}, doc ? '오늘 뉴스를 준비하지 못했어요' : '아직 오늘의 뉴스가 없어요'),
      h('p', { class: 'muted' }, doc?.msg ? `이유: ${doc.msg}` : '매일 아침 자동 문제를 만들 때 함께 준비돼요. Supabase의 daily 함수가 최신인지 확인해 주세요.'),
      h('p', { class: 'muted sm' }, '읽고 싶은 일본어 기사가 있으면 직접 붙여넣어 같은 방식(쉬운 일본어 + 검수)으로 만들 수 있어요.'),
      h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onclick: async () => { o.close(); openNews(App.today, await loadSampleNews()); } }, '예시 기사로 화면 보기'),
        App.sample ? h('button', { class: 'btn', onclick: () => { o.close(); newsPasteDialog(); } }, '기사 붙여넣어 만들기') : aiMissing())));
    return;
  }
  const P = prepareNews(doc);
  if (P.hold) {
    o.body.append(h('div', { class: 'card nv-empty' }, h('h2', {}, '검수에서 걸러진 기사예요'),
      h('p', { class: 'muted' }, '틀린 내용이나 읽기를 보여주지 않으려고 이 기사는 공부용으로 쓰지 않았어요.'),
      h('ul', { class: 'sm' }, [...(doc.check?.ok === false ? ['AI 검수에서 원문과 사실이 맞는지 확인하지 못했어요'] : []), ...P.dropped.map(x => `문장 ${x.i + 1}: ${x.why}`), ...(P.sents.length < 2 ? ['남은 문장이 2개보다 적어요'] : [])].map(x => h('li', {}, x))),
      doc.src?.link ? h('div', { class: 'nv-links' }, ...srcLinks(doc.src)) : null,
      App.sample ? h('button', { class: 'btn sm', onclick: () => { o.close(); newsPasteDialog(); } }, '다른 기사 붙여넣기') : null));
    return;
  }
  const pf = studyPrefs.news = studyPrefs.news || {};
  const art = h('section', { class: 'card nv-art' + (pf.hideKo ? ' hide-ko' : '') + (pf.noFuri ? ' no-furi' : '') });
  const tools = h('div', { class: 'nv-tools' },
    h('span', { class: 'nv-tag' }, doc.topic || '뉴스'), h('span', { class: 'muted sm' }, `${md(doc.date)} · N${doc.level || targetLevel()} 쉬운 일본어로 다시 씀`), h('span', { class: 'sp' }),
    h('button', { class: 'btn ghost sm', onclick: () => TTS.speak(P.sents.map(s => ({ s: 'N', t: s.ja })), 0.95) }, '🔊 전체 듣기'),
    h('button', { class: 'btn ghost sm', onclick: e => { pf.hideKo = !pf.hideKo; savePrefs(); art.classList.toggle('hide-ko', pf.hideKo); e.currentTarget.textContent = pf.hideKo ? '해석 보이기' : '해석 가리기'; } }, pf.hideKo ? '해석 보이기' : '해석 가리기'),
    h('button', { class: 'btn ghost sm', onclick: e => { pf.noFuri = !pf.noFuri; savePrefs(); art.classList.toggle('no-furi', pf.noFuri); e.currentTarget.textContent = pf.noFuri ? 'ふりがな 켜기' : 'ふりがな 끄기'; } }, pf.noFuri ? 'ふりがな 켜기' : 'ふりがな 끄기'));
  art.append(tools);
  if (doc.sample) art.append(h('div', { class: 'nv-sample' }, '예시 기사예요. 실제 뉴스가 아니라 화면과 검수 방식을 보여주려고 만든 글이에요. 문제를 풀어도 기록에 남지 않아요.'));
  if (P.title) art.append(h('h1', { class: 'nv-title', lang: 'ja', html: P.title.html }), P.title.ko ? h('div', { class: 'nv-tko' }, P.title.ko) : null);
  P.sents.forEach((s, i) => art.append(h('div', { class: 'nv-s' }, h('div', { class: 'nv-ja', lang: 'ja', html: s.html }), h('div', { class: 'nv-ko' }, s.ko),
    h('div', { class: 'nv-sb' }, h('button', { class: 'say', title: '듣기', onclick: () => TTS.speak([{ s: 'N', t: s.ja }], 0.95) }, '🔈'),
      doc.sample ? null : h('button', { class: 'nv-rep', title: '읽기·해석이 이상하면 알려 주세요', onclick: async e => { e.currentTarget.disabled = true; await mergeWrite(newsPath(doc.date), cur => cur ? { ...cur, reports: [...(cur.reports || []), { i, at: Date.now(), ja: s.ja }] } : null).catch(() => {}); toast('신고했어요. 다음 기사 검수에 참고할게요.'); } }, '이상해요')))));
  const st = P.stat, tot = st.dict + st.kanji + st.none + (st.fixed || 0);
  art.append(h('div', { class: 'nv-src' },
    h('div', {}, '원문: ', doc.src?.outlet ? `${doc.src.outlet} ` : '', h('span', { lang: 'ja' }, `「${doc.src?.title || ''}」`)),
    doc.sample ? null : h('div', { class: 'nv-links' }, ...srcLinks(doc.src)),
    h('div', { class: 'nv-chk' },
      h('span', {}, doc.check?.ok ? '✓ AI 2차 검수(원문과 사실·읽기·번역 대조)' : 'AI 2차 검수 정보 없음'),
      h('span', {}, `✓ 숫자·이름 원문 대조${P.dropped.length ? ` (맞지 않는 문장 ${P.dropped.length}개 뺐어요)` : ''}`),
      h('span', {}, `후리가나 ${tot}곳: 단어장 확인 ${st.dict} · 한자 음훈 확인 ${st.kanji}${st.fixed ? ` · 단어장 읽기로 고침 ${st.fixed}` : ''}${st.none ? ` · 확인 못 해서 표시 안 함 ${st.none} (점선)` : ''}`)),
    h('div', { class: 'muted sm' }, '기사 내용을 AI가 쉬운 일본어로 짧게 다시 썼어요. 원문 본문은 저장하지 않아요. 중요한 내용은 원문으로 확인해 주세요.')));
  const qn = P.quiz.length + Math.min(3, P.words.filter(w => w.id).length);
  art.append(h('div', { class: 'row end' }, h('button', { class: 'btn', disabled: !qn, onclick: () => newsQuiz(doc, P, o) }, `확인 문제 ${qn}개 풀기 →`)));
  // 오른쪽: 단어 · 문법
  const newW = P.words.filter(w => !w.id);
  const side = h('div', { class: 'nv-side' },
    h('section', { class: 'card' }, h('h2', {}, '이 기사의 단어', h('span', {}, `${P.words.length}개`)),
      h('div', { class: 'nv-wl' }, P.words.map(w => h('button', { class: 'nv-w', onclick: () => w.id && itemDetail(App.byId[w.id]) }, h('b', { lang: 'ja' }, w.w), h('span', {}, h('small', { lang: 'ja' }, w.r), ' · ', w.m, w.src === 'ai' ? h('em', { title: '단어장에 없는 단어라 AI가 쓴 뜻이에요' }, ' AI 뜻') : null),
        h('span', { class: 'stb ' + (w.id ? 's-' + ({ a: 'l' }[status(w.id)] || status(w.id)) : 'weak') }, w.id ? { n: '미학습', l: '학습 중', a: '학습 중', m: '익힘' }[status(w.id)] : '새 단어')))),
      newW.length ? h('button', { class: 'btn ghost sm', onclick: async e => { const done = busy(e.currentTarget, '추가 중…'); for (const w of newW) App.custom.vocab.push({ id: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), w: w.w, r: w.r, m: w.m, l: targetLevel(), src: '뉴스' }); try { await saveCustom(); for (const w of newW) { const v = allVocab().find(x => x.w === w.w && x.r === w.r); if (v) { ensureP(v.id).s = 'l'; markDirty('prog:' + chunkOf(v.id)); } } flushSaves(); toast(`새 단어 ${newW.length}개를 학습 중으로 넣었어요.`); o.close(); openNews(d); } catch (err) { toast('저장하지 못했어요.', 'err'); done(); } } }, `새 단어 ${newW.length}개 단어장에 추가`) : null),
    P.grammar.length ? h('section', { class: 'card' }, h('h2', {}, '이 기사의 문법'), h('div', { class: 'nv-gp' }, P.grammar.map(g => h('button', { onclick: () => g.id && itemDetail(App.byId[g.id]) }, h('b', { lang: 'ja' }, g.p), ' ', g.ko, g.src === 'ai' ? h('em', {}, ' AI 설명') : null)))) : null);
  // 읽기 / 필사
  const readEl = h('div', { class: 'nv-wrap' }, art, side), copyEl = h('div', { class: 'cp-wrap' });
  let copied = false;
  const modeSeg = h('div', { class: 'mm-seg' }, [['read', '읽기'], ['copy', '필사']].map(([k, t]) => h('button', { 'data-k': k, onclick: () => setMode(k) }, t)));
  o.body.append(h('div', { class: 'mm-bar nv-mode' }, modeSeg, h('span', { class: 'sp' }), h('span', { class: 'muted sm' }, '필사: 문장을 따라 쓰면 틀린 글자를 찾아 주고, 틀린 단어는 복습에 들어가요')), readEl, copyEl);
  function setMode(k) {
    $$('button', modeSeg).forEach(b => b.classList.toggle('on', b.dataset.k === k));
    readEl.hidden = k !== 'read'; copyEl.hidden = k !== 'copy';
    if (k === 'copy' && !copied && typeof copyNews === 'function') { copied = true; copyNews(copyEl, doc, P); }
  }
  setMode(opts.copy ? 'copy' : 'read');
}
function newsQuiz(doc, P, o) {
  const qs = P.quiz.map((q, k) => ({ id: `news-${doc.date}-${k}`, area: 'r', sub: '뉴스 독해', items: P.grammar.filter(g => g.id).map(g => g.id).slice(0, 2), passage: P.sents.map(s => s.ja).join(''), prompt: q.q, choices: q.choices, ans: +q.ans, expl: [q.ko, q.expl].filter(Boolean).join('\n') }));
  for (const w of P.words.filter(w => w.id).slice(0, 3)) { const q = vocabQuestion(w.id, /[一-龯]/.test(w.w) ? 'read' : 'mean'); if (q) qs.push(q.choices ? q : finishRule(q)); }
  o.body.innerHTML = '';
  runQuiz(o.body, qs, { onExit: o.close, onDone: o.close, resume: doc.sample ? false : undefined, noRecord: !!doc.sample, requeue: !doc.sample, resumeTitle: '오늘의 뉴스 확인 문제', onFinish: res => { const n = qs.length, ok = res.filter(r => r?.ok).length; if (!doc.sample) mergeWrite(newsPath(doc.date), cur => cur ? { ...cur, read: { at: Date.now(), o: ok, n } } : null).catch(() => {}); } });
}

/* ---------- 직접 붙여넣기 (자동 뉴스가 없을 때) ---------- */
function newsPasteDialog() {
  const title = h('input', { placeholder: '기사 제목 (일본어)' }), link = h('input', { placeholder: '기사 주소 (선택)' });
  const body = h('textarea', { rows: 7, placeholder: '기사 본문이나 요약을 붙여넣어 주세요 (일본어, 1~5문단)' });
  const m = modal(h('div', { class: 'nv-paste' }, h('h2', {}, '기사 붙여넣어 만들기'),
    h('p', { class: 'muted sm' }, '쉬운 일본어로 다시 쓰고, 다른 AI가 한 번 더 원문과 대조해 검수해요. 붙여넣은 본문은 저장하지 않고 제목·주소만 남겨요.'), title, link, body,
    h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: () => m.close() }, '취소'), h('button', { class: 'btn', onclick: async e => {
      const t = title.value.trim(), b = body.value.trim();
      if (!t || b.length < 20) return toast('제목과 본문(20자 이상)을 넣어 주세요.');
      const done = busy(e.currentTarget, '쉬운 일본어로 쓰고 검수하는 중… (1~2분)');
      try { const doc = await buildNewsDoc({ title: t, text: b.slice(0, 1500), link: link.value.trim(), outlet: '' }, App.today); await App.db.doc(newsPath(doc.date)).set(doc); m.close(); openNews(doc.date); }
      catch (err) { toast(aiErrorText(err), 'err'); done(); }
    } }, '만들기'))));
}
async function buildNewsDoc(src, date) {
  const level = targetLevel();
  const draft = await aiJSON(newsWriterPrompt(src, level), { modelTier: 'default' });
  let checked = null;
  try { checked = await aiJSON(newsCheckerPrompt(src, draft, level), { modelTier: 'default' }); } catch { }
  const fx = checked?.fixed && Array.isArray(checked.fixed.sents) ? checked.fixed : null;
  const use = fx || draft;
  return { date, status: 'ok', level, topic: use.topic || '', src: { title: src.title, link: src.link || '', outlet: src.outlet || '', pub: src.pub || '' }, facts: srcFacts(src.title + '\n' + src.text),
    title_ja: use.title_ja || '', title_furi: use.title_furi || '', title_ko: use.title_ko || '', sents: (use.sents || []).slice(0, 6), words: use.words || [], grammar: use.grammar || [], quiz: (use.quiz || []).slice(0, 3),
    check: { ok: !!(checked && checked.ok !== false && fx), issues: (checked?.issues || []).slice(0, 12) }, at: Date.now(), by: 'paste' };
}

/* ---------- 공부 일지: 지난 뉴스 ---------- */
function newsHistoryCard() {
  const box = h('section', { class: 'card jcard' }, h('h2', {}, '지난 뉴스', h('span', {}, '최근 14일')), h('div', { class: 'muted sm' }, '불러오는 중…'));
  loadNewsList(14).then(list => {
    box.lastChild.remove();
    if (!list.length) { box.append(h('div', { class: 'muted' }, '아직 뉴스 기록이 없어요.')); return; }
    box.append(h('div', { class: 'nv-hist' }, list.map(x => h('button', { onclick: () => openNews(x.date) }, h('span', { class: 'd' }, x.date.slice(5).replace('-', '/')),
      h('span', { class: 't', lang: 'ja' }, x.status === 'ok' ? plainJa(x.title_ja || x.src?.title || '') : '준비하지 못함'), h('span', { class: 'r' }, x.read ? `문제 ${x.read.o}/${x.read.n}` : '안 읽음')))));
  });
  return box;
}

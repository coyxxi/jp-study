/* 일본어 공부방 · views */
'use strict';
// 메뉴 5개: 홈 · 지식 지도 · 내 노트 · 학습 · 분석 (예전 탭 이름은 그대로 두고 메뉴로 묶어요)
const NAV_ICON = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.5 6.5 10 10M17.4 7.3 14 10.5M7.6 17.6 10.2 13.8M17.3 16.7 14 13.5"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/></svg>',
  learn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
};
const TABS = [['today', NAV_ICON.today, '홈'], ['map', NAV_ICON.map, '지식 지도'], ['note', NAV_ICON.note, '내 노트'], ['learn', NAV_ICON.learn, '학습'], ['stats', NAV_ICON.stats, '분석']];
const TAB_GROUP = { study: 'note', record: 'note', note: 'note', journal: 'note', write: 'note', test: 'learn', talk: 'learn', learn: 'learn' };
const NOTE_SUBS = [['journal', '공부 일지', 'journal'], ['grammar', '문법', 'study'], ['vocab', '단어', 'study'], ['kanji', '한자', 'study'], ['lesson', '수업 기록', 'record'], ['memo', '회화 모임', 'record'], ['write', '필사·일기', 'write']];
const LEARN_SUBS = [['test', '시험·문제', 'test'], ['drill', '순간 작문', 'talk'], ['role', '롤플레이', 'talk']];
const DEFAULT_BOOKS = ['우키우키 상권', '우키우키 하권', '기타'];
const books = () => (App.state.books && App.state.books.length) ? App.state.books : DEFAULT_BOOKS;
const profile = () => Object.assign({ name: '일본어 공부방', sub: 'N5 → N2 · 워홀 준비' }, App.state.profile || {});
function exams() {
  if (App.state.exams && App.state.exams.length) return App.state.exams;
  return [{ name: 'JLPT N5', date: App.state.examDate || '2026-12-06', level: App.state.target || 5 }, { name: 'JLPT N2', date: '2027-07-04', level: 2 }];
}
function nextExam() { const ex = [...exams()].sort((a, b) => a.date.localeCompare(b.date)); return ex.find(e => e.date >= App.today) || ex[ex.length - 1] || { name: '시험', date: App.today, level: 5 }; }
const examDate = () => nextExam().date;
const targetLevel = () => +nextExam().level || 5;
const unitText = () => App.state.unit || '진도 미입력';
const md = s => { if (!s) return ''; const [, m, d] = s.split('-'); return `${+m}월 ${+d}일`; };

function nav(tab, sub) {
  TTS.stop(); ensureToday();
  // 메뉴 묶음: 내 노트 = 문법·단어·한자·수업 기록, 학습 = 시험·순간 작문·롤플레이
  if (tab === 'note') { const x = NOTE_SUBS.find(n => n[0] === sub) || NOTE_SUBS[0]; tab = x[2]; sub = x[0]; }
  if (tab === 'learn') { const x = LEARN_SUBS.find(n => n[0] === sub) || LEARN_SUBS[0]; tab = x[2]; sub = x[0] === 'test' ? undefined : x[0]; }
  if (tab === 'map' && typeof renderMap !== 'function') tab = 'today';
  App.tab = tab; App.sub = sub;
  const grp = TAB_GROUP[tab] || tab;
  try { localStorage.setItem('jp.tab', grp); } catch { }
  $$('.nav [data-tab], .tabbar [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === grp));
  const v = $('#view'); v.innerHTML = ''; window.scrollTo(0, 0);
  ({ today: renderToday, map: renderMap, journal: renderJournal, study: renderStudy, record: renderRecord, test: renderTest, talk: renderTalk, stats: renderStats, settings: renderSettings, write: renderWrite })[tab](v, sub);
  if (grp === 'note' || grp === 'learn') groupStrip(v, grp, tab, sub);
  $('#unitFoot').textContent = '학원 진도 · ' + unitText();
  const pr = profile(); const lg = $('.side .logo'); if (lg) { lg.firstChild.textContent = pr.name; $('small', lg).textContent = pr.sub; }
  const rb = $('.rbrand'); if (rb) rb.dataset.tip = `${pr.name} · 학원 진도 ${unitText()}`;
  $('#setBtn')?.classList.toggle('on', tab === 'settings');
  document.title = pr.name;
}
// 내 노트 · 학습 메뉴 위의 하위 메뉴 줄 (안쪽 화면의 예전 탭 줄은 숨겨요)
function groupStrip(v, grp, tab, sub) {
  const list = grp === 'note' ? NOTE_SUBS : LEARN_SUBS;
  const cur = grp === 'note' ? (tab === 'journal' ? 'journal' : tab === 'write' ? 'write' : tab === 'study' ? (sub || 'vocab') : (sub || 'lesson')) : (tab === 'test' ? 'test' : (sub || 'drill'));
  const old = v.querySelector('.top .tabs'); if (old) old.remove();
  v.prepend(h('div', { class: 'gstrip-tabs' }, h('b', {}, grp === 'note' ? '내 노트' : '학습'),
    h('div', { class: 'tabs' }, list.map(([k, label, t]) => h('button', { class: k === cur ? 'on' : '', onclick: () => nav(t, k === 'test' || k === 'journal' || k === 'write' ? undefined : k) }, label)))));
}
function pageHead(title, subtitle, right) {
  return h('div', { class: 'top' }, h('div', {}, h('h1', {}, title), subtitle ? h('p', {}, subtitle) : null), right || null);
}
function segTabs(items, cur, onPick) {
  return h('div', { class: 'tabs' }, items.map(([k, label]) => h('button', { class: k === cur ? 'on' : '', onclick: () => onPick(k) }, label)));
}
function card(title, right, ...body) { return h('section', { class: 'card' }, title ? h('h2', {}, title, right ? h('span', {}, right) : null) : null, ...body); }
function modal(content, { wide = false } = {}) {
  const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg) close(); } });
  const m = h('div', { class: 'modal' + (wide ? ' wide' : '') }, h('button', { class: 'mclose', onclick: () => close() }, '✕'), content);
  bg.append(m); document.body.append(bg);
  function close() { TTS.stop(); bg.remove(); }
  return { close, el: m };
}
function busy(btn, text) { const o = btn.textContent; btn.disabled = true; btn.textContent = text; return () => { btn.disabled = false; btn.textContent = o; }; }
function aiMissing() { return h('div', { class: 'note warn' }, 'AI 기능이 아직 연결되지 않았어요. 설치 안내서의 "AI 연결" 단계를 확인해 주세요.'); }

/* 다크 모드 버튼: 누를 때마다 밝게 ↔ 어둡게 (이 기기에만 기억해요) */
const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
function drawThemeBtn() { const b = $('#themeBtn'); if (!b) return; const d = isDark(); b.innerHTML = d ? SUN_SVG : MOON_SVG; b.dataset.tip = d ? '밝은 모드' : '다크 모드'; b.setAttribute('aria-label', b.dataset.tip); }
function toggleTheme() { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('jp.theme', t); } catch { } drawThemeBtn(); }
document.addEventListener('DOMContentLoaded', drawThemeBtn);

/* =================== TODAY =================== */
async function getDay() {
  ensureToday();
  const path = 'day/' + App.today;
  if (App.dayDoc?.date === App.today) return App.dayDoc;
  let d = null;
  if (App.db) { const s = await App.db.doc(path).get().catch(() => null); if (s?.exists) d = JSON.parse(JSON.stringify(s.data())); }
  if (!d) { d = buildDay(); if (App.db) mergeWrite(path, cur => cur || d).then(m => { if (m && m.sec && App.dayDoc === d && !Object.values(d.sec).some(x => x.done)) App.dayDoc = m; }).catch(() => {}); }
  // 오늘 세트를 만든 뒤에 한자 묶음·문법 비교가 생겼으면 오늘 세트에 더해요
  if (d.sec && (!d.sec.kanji || !d.sec.gram || !d.sec.weak)) {
    const add = {};
    if (!d.sec.weak) add.weak = d.sec.weak = weakSection((d.sec.lesson?.refs || []).map(r => r.id));
    if (!d.sec.kanji) add.kanji = d.sec.kanji = Object.assign({ done: false }, pickDailyGroup('k') || { gid: null });
    if (!d.sec.gram) add.gram = d.sec.gram = Object.assign({ done: false }, pickDailyGroup('g') || { gid: null });
    if (App.db) mergeWrite(path, cur => { if (!cur?.sec) return null; for (const [k, v] of Object.entries(add)) if (!cur.sec[k]) cur.sec[k] = v; return cur; }).catch(() => {});
  }
  App.dayDoc = d; return d;
}
/* ---------- 오늘의 복습 단어 20개 구성 ----------
   복습할 때 된 것 8 (오래 밀린 것·많이 틀린 것 먼저) + 내가 추가한 단어 4 (먼저 배정)
   + 요즘 공부한 한자가 들어간 단어 3 + 처음 보는 단어 5개 이상 → 모자라면 외울 단어에서 골고루
   → 그래도 모자라면 출제 범위 안의 새 단어 → 그래도 모자라면 익힘 중 가장 오래된 것 (익힘 확인)
   출제 범위에서 끈 등급의 단어는 안 나와요 */
const REVIEW_MIX = { due: 8, add: 4, kanji: 3, fresh: 5, total: 20 };
function recentKanjiChars(days = 7, extraGid) {
  const from = addDays(App.today, -days), gids = new Set(extraGid ? [extraGid] : []);
  for (const [gid, e] of Object.entries(App.gs?.k || {})) if (e?.last && e.last >= from) gids.add(gid);
  const set = new Set();
  for (const gid of gids) for (const id of findGroup('k', gid)?.ids || []) { const k = App.byId[id]; if (k?.c) set.add(k.c); }
  return set;
}
function buildReview(kanjiGid) {
  const t = App.today, yest = addDays(t, -1), lv = studyLevel(), lvs = scopeLevels();
  const used = new Set(), mix = { check: [], due: [], add: [], kanji: [], fresh: [], more: [] };
  const okId = id => App.byId[id] && !App.alias[id] && !used.has(id) && inScope(id) && (key0 === 'check' || status(id) !== 'm');
  let key0 = '';
  const take = (key, ids, n) => { key0 = key; for (const id of ids) { if (mix[key].length >= n) break; if (!okId(id)) continue; used.add(id); mix[key].push(id); } };
  const rows = []; for (const chunk of Object.values(App.prog)) for (const [id, p] of Object.entries(chunk)) if (App.byId[id] && !App.alias[id]) rows.push([id, p]);
  const shownYest = p => p.qa && ymd(new Date(p.qa)) === yest;
  // ① 내가 추가한 단어 (먼저)
  take('add', rows.filter(([, p]) => p.add && p.s !== 'm').sort((a, b) => String(a[1].add).localeCompare(String(b[1].add))).map(([id]) => id), REVIEW_MIX.add);
  // ② 복습할 때 된 것: 오래 밀릴수록·많이 틀릴수록 먼저, 어제 나온 건 뒤로, 같은 점수는 섞어서
  const dueRows = rows.filter(([id, p]) => p.nx && p.nx <= t && p.s !== 'n' && p.s !== 'm' && !used.has(id));
  const score = ([, p]) => daysBetween(p.nx, t) + (p.w || 0) * 0.7 - (shownYest(p) ? 3 : 0) + Math.random() * 1.5;
  take('due', dueRows.map(r => [r[0], score(r)]).sort((a, b) => b[1] - a[1]).map(x => x[0]), REVIEW_MIX.due);
  // ③ 요즘 공부한 한자가 들어간 단어 (아직 익힘 아닌 것, 오래 안 나온 것부터)
  const chars = recentKanjiChars(7, kanjiGid);
  if (chars.size) {
    const kw = allVocab().filter(v => (v.l || 0) >= Math.min(...lvs, lv) - 1 && status(v.id) !== 'm' && [...v.w].some(ch => chars.has(ch)));
    take('kanji', kw.map(v => [v.id, (P(v.id)?.qa || 0) + Math.random() * 864e5]).sort((a, b) => a[1] - b[1]).map(x => x[0]), REVIEW_MIX.kanji);
  }
  // ④ 처음 보는 단어: 학원에서 배운 단어 중 아직 문제로 안 나온 것 → 없으면 목표 레벨 새 단어
  const others = mix.due.length + mix.add.length + mix.kanji.length;
  const freshN = Math.max(REVIEW_MIX.fresh, REVIEW_MIX.total - others);
  const never = id => !P(id)?.qa;
  take('fresh', shuffle(allVocab().filter(v => ['a', 'l'].includes(status(v.id)) && never(v.id)).map(v => v.id)), freshN);
  if (mix.fresh.length < REVIEW_MIX.fresh) take('fresh', shuffle(allVocab().filter(v => v.l === lv && status(v.id) === 'n').map(v => v.id)), REVIEW_MIX.fresh);
  // ⑤ 모자라면 외울 단어에서 골고루
  const have = () => mix.check.length + mix.due.length + mix.add.length + mix.kanji.length + mix.fresh.length + mix.more.length;
  if (have() < REVIEW_MIX.total) take('more', balancedPick(learnVocab().filter(id => !used.has(id))), REVIEW_MIX.total - have());
  // ⑥ 그래도 모자라면 출제 범위 안의 새 단어 (쉬운 등급부터)
  if (have() < REVIEW_MIX.total) for (const l of [...lvs].sort((a, b) => b - a)) take('more', shuffle(allVocab().filter(v => v.l === l && status(v.id) === 'n').map(v => v.id)), REVIEW_MIX.total - have() + mix.more.length);
  // ⑦ 낼 단어가 정말 없을 때만: 익힘 중 가장 오래된 것부터 (맞히면 넘어가고, 틀리면 학습 중으로)
  if (have() < REVIEW_MIX.total) take('check', oldestMastered(REVIEW_MIX.total - have(), it => it.t === 'v', used), REVIEW_MIX.total);
  const ids = shuffle([...mix.check, ...mix.due, ...mix.add, ...mix.kanji, ...mix.fresh, ...mix.more]);
  return { ids, chk: mix.check, mix: { check: mix.check.length, due: mix.due.length, add: mix.add.length, kanji: mix.kanji.length, fresh: mix.fresh.length, more: mix.more.length } };
}
function buildDay() {
  const due = dueCount();
  const kpick = pickDailyGroup('k');
  const rv = buildReview(kpick?.gid);
  let review = rv.ids;
  // 수업에서 배운 문법은 3일 뒤·1주 뒤에 다시 나와요
  const back = App.lessons.filter(L => L.date && [3, 7].includes(daysBetween(L.date, App.today))).flatMap(L => L.grammarIds || []).filter(id => inScope(id) && status(id) !== 'm');
  review = [...new Set(back.slice(0, 4).concat(review))];
  const last = App.lessons[0];
  const unseen = q => !q.seen;
  let lessonQ = last ? bankQuestions((q, b) => b.source === last.id && q.area !== 'l' && unseen(q), { scope: true }) : [];
  if (lessonQ.length < 6) lessonQ = lessonQ.concat(bankQuestions((q, b) => b.source !== 'focus' && q.area !== 'l' && unseen(q) && !lessonQ.find(x => x.id === q.id), { scope: true }));
  const drill = shuffle(App.drill.filter(d => !drillDone(d) && !d.del)).slice(0, 3).map(d => d.id);
  return {
    date: App.today, round: 1, due,
    sec: {
      review: { ids: review, chk: rv.chk, mix: rv.mix, done: false },
      lesson: { refs: lessonQ.slice(0, 6).map(q => ({ bank: q.bank, id: q.id })), lessonIds: last ? (last.grammarIds || []).concat(last.vocabIds || []).slice(0, 12) : [], done: false },
      kanji: Object.assign({ done: false }, kpick || { gid: null }),
      gram: Object.assign({ done: false }, pickDailyGroup('g') || { gid: null }),
      drill: { ids: drill, done: false },
      weak: weakSection(lessonQ.slice(0, 6).map(q => q.id)),
    },
  };
}
/* 오늘 세트 '약점 문법': 약점 노트 문제 5개 */
function weakSection(exclude = []) {
  if (!focusIds().length) return { refs: [], done: false, off: true };
  return { refs: focusQuestions(5, new Set(exclude)).map(q => ({ bank: q.bank, id: q.id })), done: false };
}
/* 파트 완료 표시: 시작한 날짜의 세트에, 그 파트만 '완료'로 저장 (다른 기기·새로 불러온 세트와 섞여도 안 사라지게) */
function markSectionDone(date, key, s, round = 1) {
  s.done = true;
  if (App.dayDoc?.date === date && (App.dayDoc.round || 1) === round && App.dayDoc.sec?.[key]) App.dayDoc.sec[key].done = true;
  mergeWrite('day/' + date, cur => {
    if (cur?.sec && (cur.round || 1) !== round) return null; // 그사이 새 세트를 받았으면 건드리지 않아요
    if (!cur || !cur.sec) { const d = App.dayDoc?.date === date ? clone(App.dayDoc) : null; if (!d) return null; d.sec[key].done = true; return d; }
    if (cur.sec[key]) cur.sec[key].done = true; else cur.sec[key] = Object.assign({}, s, { done: true });
    return cur;
  }).catch(() => {});
}
function saveDay() {
  if (!App.dayDoc) return;
  const local = clone(App.dayDoc);
  // 다른 기기에서 끝낸 파트는 끝난 상태로 유지
  mergeWrite('day/' + local.date, cur => { if (!cur || !cur.sec) return local; if ((cur.round || 1) !== (local.round || 1)) return null; for (const k of Object.keys(local.sec)) { if (!cur.sec[k]) cur.sec[k] = local.sec[k]; else if (local.sec[k].done) cur.sec[k].done = true; } return cur; })
    .then(m => { if (m && App.dayDoc?.date === m.date) for (const k of Object.keys(m.sec || {})) if (m.sec[k]?.done && App.dayDoc.sec[k]) App.dayDoc.sec[k].done = true; }).catch(() => {});
}

const ONIGIRI_SVG = '<svg viewBox="0 0 100 92" width="58" height="54" aria-hidden="true"><path d="M50 6c8 0 14 6 20 16l20 38c6 12-2 26-16 26H26C12 86 4 72 10 60l20-38C36 12 42 6 50 6z" fill="#fff" stroke="#5A4048" stroke-width="3"/><rect x="28" y="60" width="44" height="26" rx="4" fill="#5A4048"/><circle cx="40" cy="44" r="3.2" fill="#5A4048"/><circle cx="60" cy="44" r="3.2" fill="#5A4048"/><path d="M45 51q5 5 10 0" stroke="#5A4048" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="51" rx="5" ry="3" fill="#FFC1CF"/><ellipse cx="67" cy="51" rx="5" ry="3" fill="#FFC1CF"/></svg>';
// 홈 화면(renderToday)은 js/home.js에 있어요
function reviewDesc(r, due) {
  const m = r.mix;
  if (!m) return '외울 단어에서 골고루' + (due ? ` + 복습할 때 된 것 (${due}개 중 오래된 것부터)` : '');
  return [m.check && `익힘 확인 ${m.check}`, m.due && `복습 ${m.due}`, m.add && `내가 추가 ${m.add}`, m.kanji && `한자 연계 ${m.kanji}`, (m.fresh || 0) + (m.more || 0) && `새 단어 ${(m.fresh || 0) + (m.more || 0)}`].filter(Boolean).join(' · ');
}
/* 수업 문제가 모자랄 때: 최근 수업 4개에서 오래 안 나온 단어·문법을 돌려가며 */
function lessonFallbackIds(n = 6) {
  const ids = [...new Set(App.lessons.slice(0, 4).flatMap(L => [...(L.grammarIds || []), ...(L.vocabIds || [])]))].filter(id => App.byId[id] && status(id) !== 'm' && inScope(id));
  return ids.map(id => [id, (P(id)?.qa || 0) + Math.random() * 3600e3]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
}
/* 세트를 다 풀면 같은 날에도 새 세트를 하나 더 받아요 (정답률·진도는 푼 만큼 그대로 쌓여요) */
/* 오늘 세트에서 화면에 보이는 파트 (청해는 따로 풀기로 해서 빼요) */
const SET_ORDER = ['review', 'lesson', 'weak', 'kanji', 'gram', 'drill'];
function setKeys(sec) { return SET_ORDER.filter(k => sec[k] && !(k === 'weak' && (sec.weak.off || !sec.weak.refs?.length)) && !((k === 'kanji' && !(sec.kanji.gid && findGroup('k', sec.kanji.gid))) || (k === 'gram' && !(sec.gram.gid && findGroup('g', sec.gram.gid))))); }
async function newRound(btn) {
  btn.disabled = true;
  const cur = await getDay();
  const nd = buildDay(); nd.round = (cur.round || 1) + 1;
  const m = await mergeWrite('day/' + App.today, c => {
    if (c?.sec && (c.round || 1) >= nd.round) return null; // 다른 기기에서 이미 받았으면 그걸 써요
    // 화면에 보이는 파트만 확인해요 (예전 세트에 남아 있는 청해 파트는 빼고)
    if (c?.sec && setKeys(c.sec).some(k => !c.sec[k].done)) return null;
    return nd;
  }).catch(() => null);
  App.dayDoc = null; if (m) App.dayDoc = m;
  if (m) toast(`${nd.round}회차 세트를 만들었어요.`); else toast('새 세트를 만들지 못했어요. 다시 눌러 주세요.', 'err');
  nav('today');
}

function overlay(title) {
  const ov = h('div', { class: 'overlay' }, h('div', { class: 'ovin' }, h('div', { class: 'ovbar' }, h('button', { class: 'ovback', 'aria-label': '뒤로가기' }, '‹ 뒤로'), title ? h('div', { class: 'ovtitle' }, title) : null), h('div', { class: 'ovbody' })));
  document.body.append(ov); document.body.classList.add('noscroll');
  let shut = false;
  const close = (fromPop) => { if (shut) return; shut = true; TTS.stop(); ov.remove(); if (!document.querySelector('.overlay')) document.body.classList.remove('noscroll'); OV_STACK.splice(OV_STACK.indexOf(close), 1); if (!fromPop && history.state && history.state.ov) { OV_SKIP++; history.back(); } };
  OV_STACK.push(close); try { history.pushState({ ov: OV_STACK.length }, ''); } catch {}
  $('.ovback', ov).onclick = () => close();
  return { body: $('.ovbody', ov), close: () => close() };
}
// 폰 뒤로가기(스와이프·뒤로 버튼)로도 화면이 닫혀요
const OV_STACK = []; let OV_SKIP = 0;
window.addEventListener('popstate', () => { if (OV_SKIP) { OV_SKIP--; return; } const top = OV_STACK[OV_STACK.length - 1]; if (top) top(true); });
async function startSection(key) {
  const day = await getDay(); const s = day.sec[key];
  const finish = () => markSectionDone(day.date, key, s, day.round || 1);
  if (key === 'kanji') { if (!s.gid) return toast('오늘 할 한자 묶음이 없어요.'); studyKanjiGroup(s.gid, { rev: s.rev, onFinish: finish, onDone: () => nav('today'), onExit: () => nav('today'), doneText: '오늘 화면으로' }); return; }
  if (key === 'gram') { if (!s.gid) return toast('오늘 할 문법 비교가 없어요.'); studyGrammarGroup(s.gid, { onFinish: finish, onDone: () => nav('today'), onExit: () => nav('today'), doneText: '오늘 화면으로' }); return; }
  if (key === 'drill') { const o = overlay('순간 작문'); drillRunner(o.body, s.ids.length ? s.ids : null, () => { finish(); o.close(); nav('today'); }, () => { o.close(); nav('today'); }); return; }
  let qs = [];
  if (key === 'review') { const chk = new Set(s.chk || []); qs = mixPara(s.ids.map(id => ruleQ(id, undefined, { chk: chk.has(id) || (!s.chk && checkDue(id)) })), 3); } // 일부는 바꿔 말하기 문제로
  // 세트를 만든 뒤에 문제 은행이 채워졌으면, 지금 있는 문제로 채워요
  const topUp = (refs, want, filter) => { const have = new Set(refs.map(r => r.id)); const add = shuffle(bankQuestions(q => !q.seen && !have.has(q.id) && filter(q), { scope: true })).slice(0, Math.max(0, want - refs.length)); if (add.length) { refs.push(...add.map(q => ({ bank: q.bank, id: q.id }))); saveDay(); } };
  if (key === 'lesson') { topUp(s.refs, 6, q => q.area !== 'l' && !q.focus && !String(q.bank).startsWith('focus')); qs = s.refs.map(resolveRef).filter(Boolean); if (qs.length < 3) { const fb = lessonFallbackIds(6); const mc = fb.length < 3 ? oldestMastered(6 - fb.length, () => true, new Set(fb)) : []; qs = qs.concat(fb.map(id => ruleQ(id)), mc.map(id => ruleQ(id, undefined, { chk: true }))); } }
  if (key === 'listen') { topUp(s.refs, 2, q => q.area === 'l'); qs = s.refs.map(resolveRef).filter(Boolean); }
  if (key === 'weak') { qs = s.refs.map(resolveRef).filter(Boolean); if (qs.length < 3) qs = qs.concat(focusQuestions(5 - qs.length, new Set(qs.map(q => q.id)))); }
  qs = qs.filter(Boolean);
  if (!qs.length) {
    if (key === 'listen' || key === 'lesson') return offerGenerate(key === 'listen' ? 'l' : 'mix', () => { App.dayDoc = null; const nd = buildDay(); mergeWrite('day/' + App.today, cur => { if (cur?.sec) { nd.round = cur.round || 1; for (const k of Object.keys(nd.sec)) if (cur.sec[k]?.done) nd.sec[k] = cur.sec[k]; } return nd; }).then(() => nav('today')); });
    toast('풀 문제가 없어요.'); return;
  }
  const o = overlay({ review: '복습 단어', lesson: '수업 문항', listen: '청해', weak: '약점 문법' }[key]);
  runQuiz(o.body, qs, { onExit: o.close, onDone: () => { o.close(); nav('today'); }, onFinish: finish, doneText: '오늘 화면으로', resumeTitle: '오늘의 세트 · ' + { review: '복습 단어', lesson: '수업 문항', weak: '약점 문법' }[key], resumeSec: key });
}
/* 홈 학습 상태: 숫자를 누르면 단어·한자·문법별 개수와 목록으로 가는 버튼 */
function statusBreakdown(k, label, st) {
  const L = targetLevel(), by = st.by || {};
  const go = (key, tab) => { m.close(); studyPrefs[key] = Object.assign(studyPrefs[key] || {}, { lv: String(L), st: k, q: '', g: '', src: '' }); savePrefs(); nav('study', tab); };
  const m = modal(h('div', { class: 'sbd' }, h('h2', {}, `N${L} ${label} ${st[k]}개`), h('p', { class: 'muted sm' }, '홈의 학습 상태는 단어·한자·문법을 모두 합친 숫자예요.'),
    ...[['v', '단어', 'vocab', 'vocab'], ['k', '한자', 'kanji', 'kanji'], ['g', '문법', 'grammar', 'grammar']].map(([t, n, key, tab]) => h('button', { class: 'pickrow', onclick: () => go(key, tab) }, h('b', {}, n), h('span', { class: 'muted' }, `${(by[t] || {})[k] || 0}개 · 목록 보기 →`))),
    k === 'n' ? h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm', onclick: () => { const ids = [...allVocab(), ...App.M.kanji, ...allGrammar()].filter(i => i.l === L && status(i.id) === 'n').map(i => i.id); m.close(); const n = bulkLearn(ids); toast(`${n}개를 학습 중으로 바꿨어요.`); nav('today'); } }, `N${L} 미학습 전부 학습 중으로`)) : null));
}
/* ---------- 홈: 다른 기기(또는 아까) 풀던 문제 이어서 풀기 ---------- */
function resumeBanner() {
  const box = h('div', { class: 'resume', hidden: true });
  App.db.doc(RESUME_PATH).get().then(snap => {
    const d = snap.exists ? snap.data() : null;
    if (!d || !Array.isArray(d.qs) || !d.qs.length || Date.now() - (d.at || 0) > 3 * 864e5 || (d.done || 0) >= d.qs.length) return;
    const when = new Date(d.at); const sameDay = d.day === App.today;
    const t = `${sameDay ? '오늘' : md(d.day)} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
    box.append(h('span', { class: 'rs-ic', html: d.dev === '핸드폰' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/></svg>' }),
      h('div', { class: 'rs-t' }, h('b', {}, `${d.dev || '다른 기기'}에서 풀던 문제 · ${d.title}`), h('span', { class: 'muted sm' }, `${t} · ${d.done || 0} / ${d.qs.length}문항 · 답한 것까지 저장됨`)),
      h('div', { class: 'rs-bar' }, h('i', { style: `width:${(d.done || 0) / d.qs.length * 100}%` })),
      h('div', { class: 'rs-b' }, h('button', { class: 'btn ghost sm', onclick: () => { clearResume(d.sid); box.remove(); } }, '그만두기'), h('button', { class: 'btn', onclick: () => resumeQuiz(d) }, '이어서 풀기')));
    box.hidden = false;
  }).catch(() => {});
  return box;
}
function resumeQuiz(d) {
  const o = overlay(d.title);
  const onFinish = d.sec ? async () => { try { const day = await getDay(); const s = day.sec?.[d.sec]; if (s && day.date === d.day) markSectionDone(day.date, d.sec, s, day.round || 1); } catch { } } : undefined;
  runQuiz(o.body, d.qs, { resume: d, resumeTitle: d.title, resumeSec: d.sec, onExit: () => { o.close(); nav('today'); }, onDone: () => { o.close(); nav('today'); }, onFinish, doneText: '홈으로' });
}
function offerGenerate(kind, after) {
  const ids = pickStudyIds(studyLevel(), 14);
  const counts = kind === 'l' ? { '聴解 課題理解(l)': 2, '聴解 ポイント理解(l)': 2, '聴解 発話表現/即時応答(l)': 2 } : undefined;
  const m = modal(h('div', {}, h('h2', {}, kind === 'l' ? '청해 문제가 아직 없어요' : '문제 은행이 비어 있어요'),
    h('p', { class: 'muted' }, '배운 항목을 바탕으로 AI가 문제를 만들어 은행에 쌓아둘게요. 1~2분 걸려요.'),
    !App.sample ? aiMissing() : h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: async e => {
      const done = busy(e.currentTarget, '문제 만드는 중…');
      try { const b = await generateQuestions({ ids, level: studyLevel(), counts, source: kind === 'l' ? 'listen' : 'auto', title: kind === 'l' ? '청해 보충' : '자동 보충' }); toast(`문제 ${b.qs.length}개를 만들었어요.`); m.close(); after && after(); }
      catch (err) { toast(aiErrorText(err), 'err'); done(); }
    } }, '문제 만들기'))));
}
function pickStudyIds(level, n) {
  const lvs = scopeMap() ? scopeLevels() : [level];
  const pool = [...allGrammar(), ...allVocab()].filter(i => (lvs.includes(i.l || level) || i.l === 0) && inScope(i.id));
  const a = pool.filter(i => ['a', 'l'].includes(status(i.id)));
  const nn = pool.filter(i => status(i.id) === 'n');
  const g = a.filter(i => i.t === 'g');
  const recentG = recentGrammar(14).slice(0, Math.ceil(n * 0.25)).map(id => App.byId[id]).filter(Boolean);
  const out = [...recentG, ...pick(g, Math.ceil(n * 0.4)), ...pick(a.filter(i => i.t === 'v'), Math.ceil(n * 0.35)), ...pick(nn, Math.ceil(n * 0.25))];
  return [...new Set(out.map(i => i.id))].slice(0, n);
}

/* =================== RECORD =================== */
function renderRecord(v, sub = 'lesson') {
  v.append(pageHead(sub === 'memo' ? '회화 모임 기록' : '수업 기록하기', sub === 'memo' ? '대충 적어도 AI가 단어와 문장으로 정리해요' : '사진이나 메모를 넣으면 AI가 정리하고, 확인 후 반영돼요',
    segTabs([['lesson', '수업 노트'], ['memo', '회화 모임']], sub, k => nav('record', k))));
  if (sub === 'memo') return renderMemo(v);
  const cols = h('div', { class: 'cols3' }); v.append(cols);
  const bl = books();
  const unitNow = App.state.unit || '우키우키 하권 2과';
  const curBook = bl.find(b => unitNow.startsWith(b)) || bl.find(b => unitNow.includes(b.replace('우키우키 ', ''))) || bl[0];
  const curNo = +(unitNow.match(/(\d+)\s*과/) || [])[1] || 0;
  const bookSel = h('select', {}, bl.map(b => h('option', { value: b, selected: b === curBook }, b)), h('option', { value: '__add' }, '＋ 교재 추가…'));
  bookSel.addEventListener('change', () => { if (bookSel.value === '__add') { bookSel.value = curBook; nav('settings'); } });
  const lessonNo = h('input', { type: 'number', min: 1, max: 60, value: curNo ? curNo + 1 : 1 });
  const dateIn = h('input', { type: 'date', value: App.today });
  const files = []; const thumbs = h('div', { class: 'photos' });
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
  const fileIn = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, hidden: true, onchange: () => {
    for (const f of fileIn.files) { if (files.length >= 6) break; if (isPdf(f) && f.size > 7 * 1024 * 1024) { toast(`${f.name}은 너무 커요. PDF는 7MB까지 넣을 수 있어요.`); continue; } files.push(f); }
    fileIn.value = ''; drawThumbs(); } });
  function drawThumbs() {
    thumbs.innerHTML = '';
    files.forEach((f, i) => {
      const x = h('button', { class: 'phx', onclick: () => { files.splice(i, 1); drawThumbs(); } }, '✕');
      if (isPdf(f)) thumbs.append(h('div', { class: 'ph pdf' }, x, h('span', { class: 'pdfic' }, 'PDF'), h('b', {}, f.name.length > 16 ? f.name.slice(0, 15) + '…' : f.name)));
      else { const u = URL.createObjectURL(f); thumbs.append(h('div', { class: 'ph', style: `background-image:url(${u})` }, x, h('b', {}, `사진 ${i + 1}`))); }
    });
    if (files.length < 6) thumbs.append(h('button', { class: 'add', onclick: () => fileIn.click() }, '＋', h('br'), '사진·PDF 추가'));
  }
  drawThumbs();
  const memo = h('textarea', { rows: 4, placeholder: '예) 하권 3과, 〜たことがある 응용 3개. 선생님이 富士山 예문 중요하다고 함' });
  const statusBox = h('div');
  const runBtn = h('button', { class: 'btn full', onclick: () => extract() }, 'AI로 정리하기');
  cols.append(h('section', { class: 'card' },
    h('div', { class: 'label' }, '단원'), h('div', { class: 'row tight' }, bookSel, lessonNo, h('span', { class: 'muted' }, '과')),
    h('div', { class: 'label' }, '수업 날짜'), dateIn,
    h('div', { class: 'label' }, '사진·PDF (교재 · 프린트)'), thumbs, fileIn,
    h('div', { class: 'label' }, '메모 (선택)'), memo, h('div', { style: 'height:14px' }), App.sample ? runBtn : aiMissing(), statusBox));
  const mid = h('section', { class: 'card' }, h('h2', {}, '추출 결과 확인', h('span', {}, '체크된 항목만 반영돼요')), h('div', { class: 'empty' }, '왼쪽에 사진이나 메모를 넣고', h('br'), '"AI로 정리하기"를 눌러 주세요.'));
  const right = h('section', {}, h('div', { class: 'paper empty-paper' }, h('div', { class: 'muted' }, '정리가 끝나면 여기에 한 장 수업 노트가 만들어져요.')));
  cols.append(mid, right);
  // history
  v.append(h('h3', { class: 'sub' }, '지난 수업 노트'));
  const hist = h('div', { class: 'histgrid' }); const hpg = h('div'); v.append(hist, hpg);
  let hp = 0;
  const drawHist = () => {
    hist.innerHTML = '';
    if (!App.lessons.length) hist.append(h('div', { class: 'muted' }, '아직 기록이 없어요.'));
    for (const L of App.lessons.slice(hp * 8, hp * 8 + 8)) hist.append(h('button', { class: 'histcard', onclick: () => showLesson(L) }, h('span', { class: 'muted sm' }, L.date + ' · ' + (L.unit || '')), h('b', { lang: 'ja' }, L.note?.title || '수업'), h('span', { class: 'muted sm' }, `단어 ${(L.vocabIds || []).length} · 문법 ${(L.grammarIds || []).length}`)));
    hpg.innerHTML = ''; hpg.append(...[pager(App.lessons.length, 8, hp, p => { hp = p; drawHist(); scrollTop(hist); }, '개 수업')].filter(Boolean));
  };
  drawHist();

  let ctl = null;
  const setStatusBox = (title, text, extra) => { statusBox.innerHTML = ''; statusBox.append(h('div', { class: 'status' }, h('b', {}, title), text, extra || null)); };
  const fmtSec = ms => `${Math.round(ms / 1000)}초`;
  async function extract() {
    const unit = `${bookSel.value} ${lessonNo.value}과`;
    if (!files.length && !memo.value.trim()) { toast('사진이나 메모를 넣어 주세요.'); return; }
    const done = busy(runBtn, 'AI에게 맡기는 중…');
    ctl = new AbortController();
    const stopBtn = h('button', { class: 'btn ghost sm', onclick: () => ctl.abort() }, '그만 기다리기');
    try {
      // 사진은 먼저 저장해 둬요. 새로고침해도 반영할 때 그대로 쓸 수 있어요.
      setStatusBox('사진 올리는 중', '수업 사진을 저장하고 있어요.');
      const photos = [];
      if (App.assets && files.length) for (const f of files.filter(f => !isPdf(f))) { try { photos.push((await App.assets.upload(f)).id); } catch { } }
      const meta = { unit, date: dateIn.value || App.today, memo: memo.value.trim(), photos, at: Date.now() };
      const prompt = lessonPrompt(unit, files.length, meta.memo, files.filter(isPdf).length);
      const opts = { images: files.length ? files : undefined, modelTier: 'vision', kind: 'lesson', signal: ctl.signal };
      let out = null;
      for (let attempt = 0; attempt < 3 && !out; attempt++) {
        if (attempt) { setStatusBox('다시 맡기는 중', `AI 서버가 바빠서 ${attempt}번째 다시 시도해요.`, stopBtn); await sleep(attempt === 1 ? 4000 : 10000); }
        try {
          const jobId = await App.sample.submitJSON(prompt, opts);
          App.state.pendingLesson = { ...meta, jobId }; saveState(); flushSaves();
          setStatusBox('AI가 정리하는 중', '화면을 끄거나 다른 탭에 가도 괜찮아요. 돌아오면 결과가 이어서 나와요.', stopBtn);
          out = await App.sample.waitJSON(jobId, { signal: ctl.signal, onWait: ms => { const b = $('.status b', statusBox); if (b) b.textContent = `AI가 정리하는 중 · ${fmtSec(ms)}`; } });
        } catch (e) {
          if (e?.code === 'cancelled' || !['overloaded', 'timeout', 'network', 'upstream'].includes(e?.code) || attempt === 2) throw e;
        }
      }
      finishExtract(out, meta);
    } catch (e) {
      if (e?.code === 'cancelled') { setStatusBox('기다리기를 멈췄어요', '정리는 서버에서 계속돼요. 나중에 이 화면에 다시 오면 결과를 이어서 받아요.'); }
      else { delete App.state.pendingLesson; saveState(); statusBox.innerHTML = ''; statusBox.append(h('div', { class: 'note warn' }, aiErrorText(e))); }
    } finally { done(); }
  }
  function finishExtract(out, meta) {
    App.state.pendingLesson = { ...meta, jobId: null, out }; saveState(); flushSaves();
    if (App.tab !== 'record') toast('수업 정리가 끝났어요. 기록 탭에서 확인하고 반영해 주세요.');
    if (!statusBox.isConnected) return;
    setStatusBox('AI 정리 완료', `문법 ${(out.grammar || []).length} · 단어 ${(out.vocab || []).length} · 예문 ${(out.examples || []).length} 추출 · 오른쪽에서 확인하고 반영해 주세요`);
    showExtract(out, meta.unit, { ...meta, fresh: true });
  }
  // 새로고침·다른 기기에서 열었을 때: 맡겨 둔 정리를 이어받기
  const pend = App.state.pendingLesson;
  if (pend && App.sample) {
    const discard = h('button', { class: 'btn ghost sm', onclick: () => { delete App.state.pendingLesson; saveState(); flushSaves(); nav('record'); } }, '버리기');
    if (pend.out) {
      setStatusBox('반영하지 않은 정리 결과가 있어요', `${pend.unit} · ${md(pend.date)} · 확인하고 반영하거나 버릴 수 있어요.`, discard);
      showExtract(pend.out, pend.unit, pend);
    } else if (pend.jobId) {
      setStatusBox('맡겨 둔 정리 결과를 확인하는 중', `${pend.unit} · 잠시만 기다려 주세요.`, discard);
      App.sample.waitJSON(pend.jobId, { onWait: ms => { const b = $('.status b', statusBox); if (b) b.textContent = `맡겨 둔 정리 확인 중 · ${fmtSec(ms)}`; } })
        .then(out => finishExtract(out, pend))
        .catch(e => { delete App.state.pendingLesson; saveState(); flushSaves(); if (statusBox.isConnected) { statusBox.innerHTML = ''; statusBox.append(h('div', { class: 'note warn' }, '맡겨 둔 정리가 실패했어요. ' + aiErrorText(e) + ' 사진을 다시 넣고 정리해 주세요.')); } });
    }
  }
  function showExtract(out, unit, meta = {}) {
    const G = (out.grammar || []).slice(0, 8), V = (out.vocab || []).slice(0, 30), E = (out.examples || []).slice(0, 25);
    const gRows = G.map(g => ({ g, match: matchGrammar(g.p), on: true, apps: (g.apps || []).slice(0, 6).map(a => ({ a, match: matchGrammar(a.p), on: true })) }));
    const vRows = V.map(x => { const m = matchVocab(x.w, x.r); return { x, match: m, on: !x.unsure }; });
    const unsureN = vRows.filter(r => !r.on).length;
    mid.innerHTML = '';
    mid.append(h('h2', {}, '추출 결과 확인', h('span', {}, '체크된 항목만 반영돼요')),
      h('button', { class: 'btn ghost full', style: 'margin-bottom:10px', onclick: () => openMap() }, '마인드맵으로 보기'));
    const ck = row => { const b = h('input', { type: 'checkbox', checked: row.on, onchange: () => row.on = b.checked }); row._ck = b; return b; };
    const tag = (m, unsure) => unsure ? h('span', { class: 'chip c-red' }, '확인 필요') : m ? h('span', { class: 'chip c-blue' }, '마스터 연결') : h('span', { class: 'chip c-amber' }, '새 항목');
    mid.append(h('h3', { class: 'mini' }, '문법'));
    const gram = h('div', { class: 'gram' });
    for (const r of gRows) {
      gram.append(h('label', { class: 'gmain' }, ck(r), h('span', { class: 'jp', lang: 'ja' }, r.g.p), h('span', { class: 'm' }, r.g.m), h('span', { class: 'chip c-gray' }, r.g.level || ''), tag(r.match)));
      for (const a of r.apps) gram.append(h('label', { class: 'gsub' }, ck(a), h('span', { lang: 'ja' }, a.a.p), h('span', { class: 'm' }, a.a.m), h('span', { class: 'chip c-gray' }, '응용')));
    }
    if (!gRows.length) gram.append(h('div', { class: 'muted pad' }, '추출된 문법이 없어요.'));
    mid.append(gram);
    mid.append(h('h3', { class: 'mini' }, `단어 ${vRows.length}개`, unsureN ? h('span', { class: 'chip c-red' }, `확인 필요 ${unsureN}`) : null));
    const tb = h('table', { class: 'tbl' }, h('tr', {}, h('th'), h('th', {}, '단어'), h('th', {}, '읽기'), h('th', {}, '뜻'), h('th', {}, '레벨'), h('th', {}, '상태')));
    for (const r of vRows) {
      const wIn = h('input', { class: 'cell', value: r.x.w, lang: 'ja', onchange: () => r.x.w = wIn.value });
      const rIn = h('input', { class: 'cell', value: r.x.r, lang: 'ja', onchange: () => r.x.r = rIn.value });
      const mIn = h('input', { class: 'cell', value: r.x.m, onchange: () => r.x.m = mIn.value });
      tb.append(h('tr', { class: r.x.unsure ? 'warn' : '' }, h('td', {}, ck(r)), h('td', {}, wIn), h('td', {}, rIn), h('td', {}, mIn), h('td', {}, (r.match ? 'N' + (r.match.l || '-') : r.x.level || '')), h('td', { title: r.x.why || '' }, tag(r.match, r.x.unsure))));
    }
    mid.append(h('div', { class: 'tblwrap' }, tb));
    const exList = h('div', { class: 'exlist', hidden: true }, E.map(e => h('div', {}, jp(e.j), h('small', {}, e.k))));
    mid.append(h('button', { class: 'linkbtn', onclick: () => exList.hidden = !exList.hidden }, `예문 ${E.length}개 보기`), exList);
    const applyBtn = h('button', { class: 'btn', onclick: () => apply() }, '확인하고 반영');
    mid.append(h('div', { class: 'bottom' }, h('p', {}, '반영하면 항목들이 "학원에서 배움"으로 바뀌고, 이 범위의 문제가 자동으로 만들어져요.'), applyBtn));
    right.innerHTML = ''; right.append(noteView(out.note || {}, meta.date || App.today, unit));
    /* 정리 결과를 마인드맵으로: 칸을 누르면 넣기/빼기, 점선은 확인이 필요한 곳 (확인 전엔 빠져 있어요) */
    function mapTree() {
      const short = m => String(m || '').split(/[,;·]/)[0].trim();
      const tog = r => () => { r.on = !r.on; if (r._ck) r._ck.checked = r.on; drawMap(); };
      const off = r => r.on ? '' : ' off';
      const vNew = vRows.filter(r => !r.match && !r.x.unsure), vOld = vRows.filter(r => r.match && !r.x.unsure), vChk = vRows.filter(r => r.x.unsure);
      const vLeaf = (r, cls, sub) => ({ t: r.x.w, sub, lang: 'ja', cls: cls + off(r), title: r.on ? '누르면 빼요' : '누르면 넣어요', on: tog(r) });
      const gLeaf = (r, p, m, app) => { const st = r.match ? status(r.match.id) : 'n'; const cat = r.match && typeof GMAP !== 'undefined' && GMAP ? (GMAP.cats || []).find(c => c.ids.includes(r.match.id)) : null;
        return { t: p, sub: app ? '응용 · ' + short(m) : (cat ? cat.name + ' 묶음' : r.match ? short(m) : '새 문법 · ' + short(m)), lang: 'ja', cls: 'st-' + (st === 'a' ? 'l' : st) + off(r), on: tog(r) }; };
      const grams = gRows.flatMap(r => [gLeaf(r, r.g.p, r.g.m), ...r.apps.map(a => gLeaf(a, a.a.p, a.a.m, true))]);
      return { t: unit, sub: `문법 ${grams.length} · 단어 ${vRows.length} · 예문 ${E.length}`, kids: [
        { t: '새 단어', mt: '새 단어', msub: `${vNew.length}개 · 단어장에 추가`, open: true, kids: vNew.map(r => vLeaf(r, 'st-n', `${r.x.r || ''} · ${short(r.x.m)}`)) },
        { t: '이미 있는 단어', mt: '이미 있는 단어', msub: `${vOld.length}개`, kids: vOld.map(r => { const s = status(r.match.id); return vLeaf(r, 'st-' + (s === 'a' ? 'l' : s), STATUS[s === 'a' ? 'l' : s] || ''); }) },
        { t: '문법', mt: '문법', msub: `${grams.length}개 · 지식 지도와 연결`, open: true, kids: grams },
        { t: '예문', mt: '예문', msub: `${E.length}개 · 순간 작문에 추가`, kids: E.slice(0, 4).map(e => ({ t: e.j, lang: 'ja', cls: 'txt', title: e.k })).concat(E.length > 4 ? [{ t: `… ${E.length - 4}개 더` }] : []) },
        { t: '확인 필요', mt: '확인 필요', msub: `${vChk.length}개`, open: vChk.length > 0, kids: vChk.length ? vChk.map(r => vLeaf(r, 'chk', `${r.x.r || ''} · ${r.x.why || '읽기·표기 확인 필요'}`)) : [{ t: '없어요' }] },
      ].filter(k => k.kids.length) };
    }
    let mapO = null, mapBody = null;
    function drawMap() {
      if (!mapBody) return;
      mapBody.innerHTML = '';
      const nOn = gRows.filter(r => r.on).length + gRows.reduce((a, r) => a + r.apps.filter(x => x.on).length, 0) + vRows.filter(r => r.on).length;
      mapBody.append(mindView(mapTree()),
        h('div', { class: 'mm-note' }, '칸을 누르면 넣기·빼기가 바뀌어요(흐린 칸은 빠져요). 점선 칸은 AI가 확실하지 않은 곳이라 확인 전에는 빠져 있어요. 읽기·뜻을 고치려면 "표로 고치기"를 눌러요.'),
        h('div', { class: 'row end gap', style: 'margin-top:12px' },
          h('button', { class: 'btn ghost', onclick: () => { mapO.close(); mapO = mapBody = null; mid.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, '표로 고치기'),
          h('button', { class: 'btn', onclick: () => { mapO.close(); mapO = mapBody = null; apply(); } }, `확인하고 반영 (${nOn}개)`)));
    }
    function openMap() {
      mapO = overlay('수업 자료 정리 · 마인드맵'); mapO.body.closest('.ovin')?.classList.add('wide');
      mapBody = h('div'); mapO.body.append(mapBody); drawMap();
    }
    if (meta.fresh) openMap();
    async function apply() {
      const done = busy(applyBtn, '반영 중…');
      try {
        const gIds = [], vIds = [];
        for (const r of gRows) {
          if (r.on) gIds.push(r.match ? r.match.id : addCustomGrammar(r.g));
          for (const a of r.apps) if (a.on) gIds.push(a.match ? a.match.id : addCustomGrammar({ ...a.a, level: r.g.level }));
        }
        for (const r of vRows) if (r.on && r.x.w) { const m = matchVocab(r.x.w, r.x.r); vIds.push(m ? m.id : addCustomVocab(r.x)); }
        const uniq = [...new Set(gIds.concat(vIds))];
        uniq.forEach(id => setStatus(id, 'a'));
        if (App.custom._dirty) { delete App.custom._dirty; await saveCustom(); }
        let photos = meta.photos || [];
        if (!meta.photos && App.assets && files.length) { for (const f of files.filter(f => !isPdf(f))) { try { const a = await App.assets.upload(f); photos.push(a.id); } catch { } } }
        const id = uid('L');
        const L = { date: meta.date || dateIn.value || App.today, unit, memo: meta.memo ?? memo.value.trim(), photos, note: out.note || {}, grammarIds: [...new Set(gIds)], vocabIds: [...new Set(vIds)], exCount: E.length, examples: E.slice(0, 25) };
        await writeDoc('lessons/' + id, L);
        App.lessons.unshift({ id, ...L });
        for (const e of E.slice(0, 15)) App.drill.push({ id: uid('d'), ko: e.k, jp: e.j, from: 'lesson', at: App.today, ok: 0, ng: 0 });
        markDirty('drill');
        App.state.unit = unit; App.state.lastLesson = id; delete App.state.pendingLesson; saveState(); await flushSaves();
        App.dayDoc = null; if (App.db) App.db.doc('day/' + App.today).delete().catch(() => {});
        toast(`반영했어요. 항목 ${uniq.length}개가 "학원에서 배움"이 됐어요.`);
        mid.innerHTML = ''; mid.append(h('h2', {}, '반영 완료'), h('p', {}, `문법 ${gIds.length} · 단어 ${vIds.length} · 예문 ${E.length}`), h('div', { class: 'status' }, h('b', {}, '문제 만드는 중…'), '이 범위의 실전 문제를 은행에 쌓고 있어요. 다른 화면으로 가도 괜찮아요.'));
        generateQuestions({ ids: uniq.slice(0, 24), level: guessLevel(uniq), source: id, title: unit }).then(b => { toast(`${unit} 문제 ${b.qs.length}개를 만들었어요.`); if (App.tab === 'record') nav('record'); })
          .catch(err => toast('문제 생성 실패: ' + aiErrorText(err), 'err'));
      } catch (e) { console.error(e); toast('반영 중 오류가 났어요.', 'err'); done(); }
    }
  }
}
function lessonPrompt(unit, nPhotos, memoText, nPdf = 0) {
  return `일본어 학원 수업 자료(교재 "${unit}", 선생님 프린트)를 정리해 주세요. 학습자는 한국인이고 JLPT N5→N2를 준비 중입니다.
${nPhotos ? `첨부 자료 ${nPhotos}개(${nPdf ? `PDF ${nPdf}개, ` : ''}사진 ${nPhotos - nPdf}장)는 교재/프린트 페이지입니다. 자료에 실제로 보이는 내용만 추출하세요. 글씨가 흐리거나 잘린 곳은 짐작하지 말고 unsure로 표시하세요.` : ''}
학습자 메모: ${memoText || '(없음)'}

이 JSON 하나만 답하세요:
{"grammar":[{"p":"문형(예: 〜たことがある)","m":"한국어 뜻","f":"접속 공식","level":"N5|N4|N3|N2","apps":[{"p":"응용 문형","m":"뜻"}]}],
"vocab":[{"w":"표기(한자 포함)","r":"히라가나 읽기","m":"한국어 뜻","level":"N5|N4|N3|N2","unsure":false,"why":"unsure일 때 이유(사진 흐림, 표기 불일치 등)"}],
"examples":[{"j":"일본어 예문","k":"한국어 뜻"}],
"note":{"title":"대표 문형","sub":"접속 · 의미 한 줄","conj":"활용 예 한 줄(예: 行く → 行った → 行ったことがある)","examples":[{"j":"핵심 예문","k":"뜻"}],"apps":["응용 문형 · 설명"],"caution":"헷갈리기 쉬운 점 한두 문장"}}
규칙: 단어는 수업에서 새로 나온 것 위주로 최대 25개, 예문은 최대 20개. 읽기나 표기가 확실하지 않으면 unsure를 true로. 한국어는 자연스럽게.`;
}
function guessLevel(ids) { const ls = ids.map(id => App.byId[id]?.l).filter(l => l >= 2); if (!ls.length) return targetLevel(); const c = {}; ls.forEach(l => c[l] = (c[l] || 0) + 1); return +Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
const normP = s => String(s || '').replace(/[〜～~\s・()（）]/g, '').replace(/[ーｰ]/g, 'ー');
function matchGrammar(p) {
  const n = normP(p); if (!n) return null;
  const all = allGrammar();
  return all.find(g => normP(g.p) === n) || all.find(g => { const gp = normP(g.p); return gp.length >= 3 && n.length >= 3 && (gp.includes(n) || n.includes(gp)); }) || null;
}
function matchVocab(w, r) {
  const all = allVocab();
  return all.find(v => v.w === w) || all.find(v => v.w.split(/[;；]/).map(s => s.trim()).includes(w)) || (r ? all.find(v => v.r === r && v.w === r) : null) || null;
}
function addCustomVocab(x) {
  const id = 'CV-' + (App.custom.vocab.length + 1).toString().padStart(4, '0') + Math.random().toString(36).slice(2, 4);
  const l = +(String(x.level || '').replace(/\D/g, '')) || 0;
  const it = { id, l, w: x.w, r: x.r || '', m: x.m || '', src: '수업', t: 'v' };
  App.custom.vocab.push(it); App.byId[id] = it; App.custom._dirty = true; return id;
}
function addCustomGrammar(g) {
  const id = 'CG-' + (App.custom.grammar.length + 1).toString().padStart(3, '0') + Math.random().toString(36).slice(2, 4);
  const l = +(String(g.level || '').replace(/\D/g, '')) || 0;
  const it = { id, l, p: g.p, m: g.m || '', f: g.f || '', ej: '', ek: '', src: '수업', t: 'g' };
  App.custom.grammar.push(it); App.byId[id] = it; App.custom._dirty = true; return id;
}
function noteView(n, date, unit) {
  return h('div', { class: 'paper' },
    h('div', { class: 'hd' }, h('span', {}, '수업 노트 · ' + md(date)), h('span', {}, unit || '')),
    h('h4', { class: 'jp-serif', lang: 'ja' }, n.title || '수업 정리'),
    n.sub ? h('div', { class: 's' }, n.sub) : null,
    n.conj ? h('div', { class: 'box', lang: 'ja' }, n.conj) : null,
    (n.examples || []).length ? h('div', { class: 't' }, '핵심 예문') : null,
    ...(n.examples || []).slice(0, 4).map(e => h('div', { class: 'ex' }, jp(e.j), h('small', {}, e.k), h('button', { class: 'say', title: '듣기', onclick: () => TTS.speak([{ s: 'N', t: e.j }]) }, '🔈'))),
    (n.apps || []).length ? h('div', { class: 't' }, '응용') : null,
    ...(n.apps || []).slice(0, 6).map(a => h('div', { class: 'ex', lang: 'ja' }, a)),
    n.caution ? h('div', { class: 'warnbox' }, '헷갈리기 쉬운 점: ', h('span', { lang: 'ja' }, n.caution)) : null);
}
function lessonEditor(L, onSaved) {
  const bl = [...books()];
  let curBook = bl.find(b => (L.unit || '').startsWith(b));
  if (!curBook) { curBook = (L.unit || '').replace(/\s*\d+\s*과\s*$/, '').trim() || bl[0]; if (!bl.includes(curBook)) bl.push(curBook); }
  const curNo = +((L.unit || '').match(/(\d+)\s*과/) || [])[1] || 1;
  const bookSel = h('select', { id: 'leBook' }, bl.map(b => h('option', { value: b, selected: b === curBook }, b)));
  const noIn = h('input', { id: 'leNo', type: 'number', min: 1, max: 60, value: curNo });
  const dateIn = h('input', { id: 'leDate', type: 'date', value: L.date || App.today });
  const saveBtn = h('button', { class: 'btn sm', onclick: async () => {
    const n = Math.max(1, +noIn.value || 1);
    const unit = `${bookSel.value} ${n}과`, date = dateIn.value || L.date;
    const done = busy(saveBtn, '저장 중…');
    try {
      const wasLatest = App.lessons[0]?.id === L.id;
      L.unit = unit; L.date = date;
      const { id, ...data } = L;
      await writeDoc('lessons/' + L.id, data);
      App.lessons.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      // 이 수업으로 만든 문제 묶음의 이름도 같이 바꿈
      for (const b of App.banks) if (b.source === L.id && b.title !== unit) { b.title = unit; b._dirty = true; }
      scheduleBankSave();
      if (wasLatest || App.lessons[0]?.id === L.id) { App.state.unit = App.lessons[0].unit; saveState(); }
      await flushSaves();
      toast('수업 정보를 고쳤어요.');
      onSaved && onSaved();
    } catch { toast('저장하지 못했어요.', 'err'); done(); }
  } }, '저장');
  return h('div', { class: 'lessonedit' },
    h('div', { class: 'row tight gap' }, bookSel, noIn, h('span', { class: 'muted' }, '과'), dateIn),
    h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm', onclick: () => onSaved && onSaved(true) }, '취소'), saveBtn));
}
function showLesson(L) {
  const body = h('div', { class: 'lessonview' });
  const top = h('div', { class: 'row lv-top' }, h('button', { class: 'btn ghost sm', onclick: () => {
    top.replaceWith(lessonEditor(L, cancelled => { m.close(); if (!cancelled) nav(App.tab, App.sub); showLesson(L); }));
  } }, '✏️ 단원·날짜 수정'));
  body.append(top, noteView(L.note || {}, L.date, L.unit));
  const items = [...(L.grammarIds || []), ...(L.vocabIds || [])].map(id => App.byId[id]).filter(Boolean);
  if (items.length) body.append(h('h3', { class: 'mini' }, '이 수업의 항목'), h('div', { class: 'chips' }, items.map(it => h('span', { class: 'chip ' + STATUS_CLS[status(it.id)], lang: 'ja', title: it.m }, itemLabel(it)))));
  if ((L.photos || []).length && App.assets) {
    const ph = h('div', { class: 'photos' }); body.append(h('h3', { class: 'mini' }, '사진'), ph);
    L.photos.forEach(async p => { const u = await App.assets.url(p).catch(() => null); if (u) ph.append(h('a', { href: u, target: '_blank', rel: 'noopener', class: 'ph', style: `background-image:url("${u}")` })); });
  }
  if ((L.examples || []).length) body.append(h('h3', { class: 'mini' }, '예문'), h('div', { class: 'exlist' }, L.examples.map(e => h('div', {}, jp(e.j), h('small', {}, e.k)))));
  body.append(h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: async () => { m.close(); await loadArchive(); const qs = bankQuestions((q, b) => b.source === L.id); const o = overlay(L.unit + ' 테스트'); runQuiz(o.body, shuffle(qs).slice(0, 15).concat(pick(L.vocabIds || [], 5).map(id => ruleQ(id))), { onExit: o.close, onDone: o.close, emptyText: '이 수업의 문제가 아직 없어요.' }); } }, '이 수업 테스트')));
  const m = modal(body, { wide: true });
}

/* ---- memo ---- */
async function saveMemo(text) {
  const id = uid('M');
  const memo = { at: Date.now(), date: App.today, text, entries: [] };
  if (App.sample) {
    try {
      const out = await aiJSON(`한국인 일본어 학습자(JLPT N5~N4 수준)가 회화 모임 후 휴대폰으로 대충 적은 메모입니다. 각 내용을 학습 항목으로 정리하세요.
메모: """${text.slice(0, 2000)}"""
JSON 배열만 답하세요: [{"kind":"word|sentence","jp":"정확한 일본어(단어는 사전형, 문장은 자연스러운 회화체)","r":"히라가나 읽기(단어만)","ko":"한국어 뜻","level":"N5|N4|N3|N2","why":"한 줄 설명(뉘앙스·쓰임)","status":"들었지만 모름|말하고 싶었음"}]
메모에 철자 오류나 한국어가 섞여 있으면 의도를 추측해 바로잡으세요.`, { modelTier: 'quick' });
      memo.entries = (Array.isArray(out) ? out : []).slice(0, 15).map(e => ({ kind: e.kind === 'sentence' ? 'sentence' : 'word', jp: String(e.jp || ''), r: String(e.r || ''), ko: String(e.ko || ''), level: e.level || '', why: String(e.why || ''), st: e.status || '' }));
      for (const e of memo.entries) {
        if (e.kind === 'word' && e.jp) {
          const m = matchVocab(e.jp, e.r); const vid = m ? m.id : addCustomVocab({ w: e.jp, r: e.r, m: e.ko, level: e.level });
          const p = ensureP(vid); if (p.s === 'n' || p.s === 'a') p.s = 'l'; p.nx = App.today; markDirty('prog:' + chunkOf(vid)); e.id = vid;
        } else if (e.jp) { App.drill.push({ id: uid('d'), ko: e.ko, jp: e.jp, from: 'memo', at: App.today, ok: 0, ng: 0 }); markDirty('drill'); }
      }
      if (App.custom._dirty) { delete App.custom._dirty; saveCustom().catch(() => {}); }
    } catch (e) { toast(aiErrorText(e) + ' 메모는 원문 그대로 저장했어요.', 'err'); }
  }
  await writeDoc('memos/' + id, memo);
  App.memos.unshift({ id, ...memo });
  flushSaves();
  toast('메모를 저장했어요.');
}
/* 모임 메모 날짜 고치기: 날짜만 바꾸고 정리된 단어·문장은 그대로 */
function editMemoDate(memo) {
  const inp = h('input', { type: 'date', value: memo.date || App.today });
  const m = modal(h('div', {}, h('h2', {}, '메모 날짜 수정'), h('p', { class: 'muted' }, '이 메모가 어느 모임 날짜인지 바꿔요. 정리된 단어와 문장은 그대로예요.'), inp,
    h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: () => m.close() }, '취소'), h('button', { class: 'btn', onclick: async e => {
      const d = inp.value; if (!/^\d{4}-\d\d-\d\d$/.test(d)) { toast('날짜를 골라 주세요.'); return; }
      const done = busy(e.currentTarget, '저장 중…');
      try {
        const r = await mergeWrite('memos/' + memo.id, cur => cur ? Object.assign(cur, { date: d }) : null);
        if (!r) throw 0;
        memo.date = d; m.close(); toast('날짜를 바꿨어요.'); nav('record', 'memo');
      } catch { toast('저장하지 못했어요. 다시 시도해 주세요.', 'err'); done(); }
    } }, '저장'))));
}
function renderMemo(v) {
  const wrap = h('div', { class: 'grid2' }); v.append(wrap);
  const ta = h('textarea', { rows: 5, placeholder: '예) しゅうしょく 이란 단어 못 알아들음 / "주말에 친구를 만났어요" 말 못 함' });
  const nextIn = h('input', { type: 'date', value: App.state.nextMeet || '' , onchange: () => { App.state.nextMeet = nextIn.value; saveState(); } });
  const saveBtn = h('button', { class: 'btn', onclick: async () => { const t = ta.value.trim(); if (!t) return; const done = busy(saveBtn, 'AI가 정리하는 중…'); try { await saveMemo(t); nav('record', 'memo'); } finally { done(); } } }, '저장');
  wrap.append(card('모임 메모 쓰기', '', ta, h('div', { class: 'row' }, h('label', { class: 'muted sm' }, '다음 모임 ', nextIn), saveBtn),
    h('p', { class: 'muted sm' }, '단어는 단어 DB의 복습 대상으로, 말 못 한 문장은 순간 작문 드릴로 들어가요.')));
  // 날짜별로 묶어서, 누르면 그날 정리된 내용이 펼쳐져요
  const byDate = new Map();
  for (const m of [...App.memos].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.at || 0) - (a.at || 0))) { const k = m.date || '날짜 없음'; if (!byDate.has(k)) byDate.set(k, []); byDate.get(k).push(m); }
  const list = card('모임 메모 기록', `${byDate.size}일`);
  if (!App.memos.length) list.append(h('div', { class: 'muted' }, '아직 메모가 없어요.'));
  const entryRow = e => h('div', { class: 'mm' }, h('div', { class: 'jpl', lang: 'ja' }, e.jp + (e.r && e.r !== e.jp ? `（${e.r}）` : '')), h('p', {}, e.ko + (e.why ? ' · ' + e.why : '')),
    h('div', { class: 'r' }, h('span', { class: 'chip ' + (e.kind === 'word' ? 'c-blue' : 'c-amber') }, e.kind === 'word' ? '단어 DB에 들어감 ✓' : '순간 작문에 들어감 ✓'), e.level ? h('span', { class: 'chip c-gray' }, e.level) : null));
  for (const [date, ms] of byDate) {
    const ents = ms.flatMap(m => m.entries || []);
    const nw = ents.filter(e => e.kind === 'word').length, ns = ents.length - nw;
    const wd = /^\d{4}-\d\d-\d\d$/.test(date) ? '일월화수목금토'[new Date(date + 'T00:00:00').getDay()] : '';
    list.append(h('details', { class: 'memoday' },
      h('summary', {}, h('b', {}, date.slice(5).replace('-', '/') + (wd ? ` (${wd})` : '')), h('span', { class: 'muted sm' }, [nw ? `단어 ${nw}` : '', ns ? `문장 ${ns}` : '', ms.length > 1 ? `메모 ${ms.length}개` : ''].filter(Boolean).join(' · ') || '메모')),
      h('div', { class: 'memoday-b' }, ms.map(m => h('div', { class: 'memo' },
        h('div', { class: 'row' }, h('details', { class: 'orig' }, h('summary', { class: 'muted sm' }, '내가 적은 원문'), h('div', { class: 'sm' }, m.text || '')),
          h('button', { class: 'btn ghost sm', onclick: () => editMemoDate(m) }, '📅 날짜 수정')),
        ...(m.entries?.length ? m.entries.map(entryRow) : [h('div', {}, m.text)]))))));
  }
  wrap.append(list);
}

/* 출제 범위 요약 한 줄 (누르면 설정으로) */
function scopeStrip() {
  const on = scopeLevels(), off = SCOPE_LVS.filter(l => !on.includes(l));
  return h('button', { class: 'scopestrip', onclick: () => nav('settings') }, h('span', { class: 'muted' }, '출제 범위'), h('b', {}, on.length ? on.map(l => 'N' + l).join(' · ') : '모두 꺼짐'), off.length ? h('span', { class: 'muted' }, `(${off.map(l => 'N' + l).join('·')} 꺼짐)`) : null, h('span', { class: 'go' }, '바꾸기 ›'));
}
/* 설정: 출제 범위 카드 */
function scopeCard() {
  const box = card('출제 범위', '등급별');
  box.append(h('div', { class: 'note2' }, '끈 등급은 ', h('b', {}, '문제가 묻는 핵심'), '(정답이 되는 단어·문법)으로 더 이상 나오지 않아요. 문장 속에 그 등급 단어가 쓰이는 건 괜찮아요. 진도 기록은 지워지지 않고, 직접 고른 학습(묶음·단원 테스트·진단 모의고사)에는 영향이 없어요.'));
  const draw = () => {
    $$('.lvrow', box).forEach(x => x.remove());
    const rows = SCOPE_LVS.map(L => {
      const st = levelStats(L), m = st.m, l = st.l + st.a, n = st.n, t = Math.max(1, m + l + n), on = lvOn(L);
      const what = !on ? (st.total && m / st.total >= .5 ? `익힘 ${Math.round(m / st.total * 100)}% · 문제 안 냄` : '문제 안 냄') : (l >= n ? '오늘의 세트·복습·AI 문제에 나와요' : '학습 중인 것 위주로 나와요');
      return h('div', { class: 'lvrow' + (on ? '' : ' dis') }, h('span', { class: 'lv' }, 'N' + L),
        h('div', { class: 'st3' }, h('div', { class: 'bar' }, h('i', { style: `width:${m / t * 100}%;background:var(--b3)` }), h('i', { style: `width:${l / t * 100}%;background:var(--b1)` })),
          h('div', { class: 'leg' }, h('span', {}, '익힘 ', h('b', {}, m)), h('span', {}, '학습 중 ', h('b', {}, l)), h('span', {}, '미학습 ', h('b', {}, n)))),
        h('span', { class: 'what' }, what),
        h('button', { class: 'tg', role: 'switch', 'aria-checked': String(on), onclick: () => {
          const sc = Object.assign({}, App.state.scope || Object.fromEntries(SCOPE_LVS.map(x => [x, true])));
          sc[L] = !on;
          if (!SCOPE_LVS.some(x => sc[x] !== false)) { toast('적어도 한 등급은 켜 두어야 해요.'); return; }
          App.state.scope = sc; saveState(); App.dayDoc = null; draw();
          toast(sc[L] ? `N${L} 문제를 다시 내요. 내일 세트부터 반영돼요.` : `N${L}은 이제 핵심 문제로 안 나와요. 내일 세트부터 반영돼요.`);
        } }, on ? '출제' : '안 냄', h('span', { class: 'sw' + (on ? ' on' : '') }, h('i'))));
    });
    box.querySelector('.note2').after(...rows);
  };
  draw();
  return box;
}

/* =================== TEST =================== */
function renderTest(v, sub) {
  const wrongN = App.wrong.length;
  v.append(pageHead('시험', '실제 JLPT 문제 유형으로 출제돼요'));
  v.append(scopeStrip());
  const cols = h('div', { class: 'cols-test' }); v.append(cols);
  const modes = [['unit', '단원 테스트', '수업 기록 기반 · 응용 문법 포함', 'c-blue', App.lessons[0]?.unit || '수업'], ['mock', '진단 모의고사', 'N5~N2 중 골라서 · 실전 구성 · 35문항', 'c-red', '추천'], ['area', '영역 집중', '약한 영역만 골라 20문항', 'c-gray', '선택'], ['wrong', '오답 재시험', '틀린 문항 다시 · AI 변형 문제', 'c-amber', String(wrongN)], ['focus', '약점 집중', '문법 탭에서 ★약점 표시한 문법만', 'c-red', '약점']];
  const side = h('section', {}, modes.map(([k, t, d, c, chip]) => h('button', { class: 'mode' + (k === sub ? ' on' : ''), onclick: () => startMode(k) }, h('b', {}, t, h('span', { class: 'chip ' + c }, chip)), h('p', {}, d))));
  const main = h('section', { class: 'card qcard' }); const info = h('section', { class: 'card' });
  cols.append(side, main, info);
  // info panel
  const bankAll = bankQuestions();
  const cnt = a => bankAll.filter(q => q.area === a).length;
  info.append(h('h2', {}, '문제 은행'), ...Object.entries(AREA_UI).map(([a, n]) => h('div', { class: 'kv' }, h('span', {}, n), h('b', {}, cnt(a) + '문항'))),
    h('div', { style: 'height:12px' }), App.sample ? h('button', { class: 'btn ghost full', onclick: e => fillBank(e.currentTarget) }, 'AI로 문제 은행 보충') : aiMissing());
  main.append(h('div', { class: 'empty' }, '왼쪽에서 시험 종류를 골라 주세요.', h('br'), h('span', { class: 'muted' }, '처음이라면 진단 모의고사부터 추천해요.')));
  async function fillBank(btn) {
    const done = busy(btn, '문제 만드는 중… (1~2분)');
    try { const b = await generateQuestions({ ids: pickStudyIds(studyLevel(), 16), level: studyLevel(), source: 'auto', title: '보충' }); toast(`문제 ${b.qs.length}개를 추가했어요.`); nav('test', sub); }
    catch (e) { toast(aiErrorText(e), 'err'); done(); }
  }
  function startMode(k) {
    $$('.mode', side).forEach((b, i) => b.classList.toggle('on', modes[i][0] === k));
    main.innerHTML = '';
    if (k === 'unit') { main.append(h('div', { class: 'muted' }, '불러오는 중…')); return loadArchive().then(() => { main.innerHTML = ''; unitPicker(main); }); }
    if (k === 'mock') return mockIntro(main);
    if (k === 'area') return areaPicker(main);
    if (k === 'focus') return focusMode(main);
    if (k === 'wrong') { main.append(h('div', { class: 'muted' }, '불러오는 중…')); return loadArchive().then(() => { main.innerHTML = ''; wrongMode(main); }); }
  }
  function unitPicker(el) {
    el.append(h('h2', {}, '단원 테스트'));
    if (!App.lessons.length) { el.append(h('div', { class: 'empty' }, '수업 기록이 아직 없어요.', h('br'), h('button', { class: 'btn sm', onclick: () => nav('record') }, '수업 기록하기'))); return; }
    for (const L of App.lessons.slice(0, 20)) {
      const n = bankQuestions((q, b) => b.source === L.id).length;
      el.append(h('button', { class: 'pickrow', onclick: () => { const qs = shuffle(bankQuestions((q, b) => b.source === L.id)).slice(0, 15).concat(pick(L.vocabIds || [], 5).map(id => ruleQ(id))); runQuiz(el, qs, { onDone: () => nav('test', 'unit'), emptyText: '이 수업의 문제가 아직 없어요.' }); } },
        h('b', {}, L.unit + ' · ', h('span', { lang: 'ja' }, L.note?.title || '')), h('span', { class: 'muted' }, `${L.date} · 문제 ${n}개`)));
    }
  }
  function areaPicker(el) {
    el.append(h('h2', {}, '영역 집중'), h('p', { class: 'muted' }, '집중할 영역을 고르세요.'));
    const acc = areaAccuracy(14);
    for (const [a, n] of Object.entries(AREA_UI)) {
      const [o, t] = acc[a];
      el.append(h('button', { class: 'pickrow', onclick: () => runArea(a) }, h('b', {}, n), h('span', { class: 'muted' }, t ? `최근 정답률 ${Math.round(o / t * 100)}%` : '기록 없음')));
    }
    function runArea(a) {
      let qs;
      if (a === 'v') { const due = dueItems(40).filter(id => App.byId[id]?.t === 'v' && inScope(id)).slice(0, 4); const ids = balancedPick(learnVocab().filter(id => !due.includes(id) && inScope(id)), 14 - due.length).concat(due).concat(shuffle(App.M.kanji.filter(k => k.l === studyLevel() && status(k.id) !== 'm')).slice(0, 2).map(k => k.id)); const mc = ids.length < 16 ? oldestMastered(16 - ids.length, it => it.t === 'v', new Set(ids)) : []; qs = mixPara(ids.map(id => ruleQ(id)).concat(mc.map(id => ruleQ(id, undefined, { chk: true }))), 3).concat(shuffle(bankQuestions(q => q.area === 'v', { scope: true })).slice(0, 4)); }
      else qs = shuffle(bankQuestions(q => q.area === a, { scope: true })).sort((x, y) => (x.seen || 0) - (y.seen || 0)).slice(0, 20);
      if (!qs.length) return offerGenerate(a === 'l' ? 'l' : 'mix', () => nav('test', 'area'));
      runQuiz(el, shuffle(qs), { onDone: () => nav('test', 'area') });
    }
  }
  function wrongMode(el) {
    el.append(h('h2', {}, '오답 재시험'));
    const seen = new Set(); const qs = [];
    for (const w of [...App.wrong].reverse()) { const q = resolveRef(w.q); if (!q) continue; const key = q.id; if (seen.has(key)) continue; seen.add(key); qs.push(q); if (qs.length >= 20) break; }
    if (!qs.length) { el.append(h('div', { class: 'empty' }, '틀린 문제가 아직 없어요.')); return; }
    const ids = [...new Set(App.wrong.slice(-30).flatMap(w => w.ids || []))].slice(0, 16);
    el.append(h('p', { class: 'muted' }, `최근 틀린 문제 ${qs.length}개가 있어요.`),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => runQuiz(el, shuffle(qs), { onDone: () => nav('test', 'wrong') }) }, '같은 문제 다시 풀기'),
        App.sample ? h('button', { class: 'btn ghost', onclick: async e => { const done = busy(e.currentTarget, '변형 문제 만드는 중…'); try { const b = await generateQuestions({ ids, level: targetLevel(), source: 'wrong', title: '오답 변형', counts: { '文脈規定(v)': 3, '言い換え類義(v)': 2, '文法形式の判断(g)': 5, '文の組み立て(g)': 2, '聴解 ポイント理解(l)': 2 } }); runQuiz(el, b.qs.map(q => ({ bank: b.id, ...q })), { onDone: () => nav('test', 'wrong') }); } catch (err) { toast(aiErrorText(err), 'err'); done(); } } }, 'AI로 다른 문장 문제 만들기') : null));
  }
  function mockIntro(el) {
    const L = +App.state.mockLv || studyLevel();
    const lvOf = (q, b) => +(b.level || q.level || 0) || Math.max(0, ...(q.items || []).map(id => App.byId[canon(id)]?.l || 0)) || 0;
    const gbOf = () => bankQuestions((q, b) => (q.area === 'g' || q.area === 'r') && lvOf(q, b) === L);
    const vq = () => {
      const pool = allVocab().filter(v => v.l === L && /[一-龯]/.test(v.w));
      const notM = shuffle(pool.filter(v => status(v.id) !== 'm')), m = shuffle(pool.filter(v => status(v.id) === 'm'));
      return notM.concat(m).slice(0, 15).map((v, i) => ruleQ(v.id, ['read', 'read', 'write', 'mean', 'read'][i % 5], { chk: true }));
    };
    const gb = gbOf();
    const seg = h('div', { class: 'lvseg' }, [5, 4, 3, 2].map(l => h('button', { class: l === L ? 'on' : '', onclick: () => { App.state.mockLv = l; saveState(); el.innerHTML = ''; mockIntro(el); } }, 'N' + l)));
    const nv = allVocab().filter(v => v.l === L && /[一-龯]/.test(v.w)).length;
    const mocks = App.state.mocks || {};
    const last = mocks[L] || (L === 5 && App.state.lastMock) || null;
    el.append(h('h2', {}, '진단 모의고사'), seg,
      h('div', { class: 'kv2' }, h('b', {}, '구성'), h('span', {}, '문자·어휘 15 · 문법·독해 20 · 35분 (정답은 끝나고 한꺼번에)'),
        h('b', {}, `N${L} 문제 은행`), h('span', {}, `문법·독해 ${gb.length} / 20 · 단어 ${nv}개 중 출제`),
        h('b', {}, '지난 결과'), h('span', {}, last ? `${md(last.date)} · ` + Object.entries(last.by).map(([a, [o, n]]) => `${AREA[a]} ${o}/${n}`).join(' · ') : '아직 없어요')),
      lvOn(L) ? null : h('div', { class: 'note2' }, `N${L}은 출제 범위에서 꺼져 있지만, 진단 모의고사에서는 고를 수 있어요.`));
    const need = gb.length < 20;
    const go = () => {
      const g = shuffle(gbOf()).sort((a, b) => (a.seen || 0) - (b.seen || 0)).slice(0, 20);
      runQuiz(el, vq().concat(g), { mode: 'exam', timerMin: 35, onDone: () => nav('test', 'mock'), onFinish: (res, qs, by) => { App.state.mocks = Object.assign({}, App.state.mocks || {}, { [L]: { date: App.today, by } }); App.state.lastMock = { date: App.today, by, lv: L }; saveState(); } });
    };
    if (need && App.sample) {
      el.append(h('div', { class: 'note' }, `N${L} 모의고사용 문법·독해 문제가 부족해요. AI가 먼저 문제를 만들게요 (2~3분).`),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async e => {
          const done = busy(e.currentTarget, '모의고사 문제 만드는 중…');
          try {
            const ids = shuffle([...App.M.grammar.filter(g => g.l === L), ...allVocab().filter(v => v.l === L)]).slice(0, 18).map(i => i.id);
            await generateQuestions({ ids, level: L, source: 'mock', title: `N${L} 모의고사 문법·독해`, counts: { '文法形式の判断(g)': 9, '文の組み立て(g)': 5, '読解 短文(r)': 4, '文章の文法(g)': 2 } });
            el.innerHTML = ''; mockIntro(el);
          } catch (err) { toast(aiErrorText(err), 'err'); done(); }
        } }, '문제 만들고 시작'), h('button', { class: 'btn ghost', onclick: go }, '있는 문제로 바로 시작')));
    } else el.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: go }, `N${L} 모의고사 시작`)));
  }
  if (sub) startMode(sub);
}

/* =================== TALK =================== */
const SCENES = [
  { id: 'cafe', ic: '店', t: '카페 접객', d: '주문 받기 · 계산 · 추천', role: '카페에 온 손님. 학습자는 카페 점원', lv: 5 },
  { id: 'interview', ic: '面', t: '아르바이트 면접', d: '자기소개 · 경험 · 지원 이유', role: '카페 점장 田中. 학습자는 아르바이트 지원자', lv: 4 },
  { id: 'self', ic: '自', t: '모임 자기소개', d: '취미 · 일 · 일본에 가는 이유', role: '처음 만난 일본인 친구. 편한 정중체', lv: 5 },
  { id: 'ward', ic: '役', t: '구청 전입신고', d: '서류 · 주소 · 확인 질문', role: '구청 창구 직원. 학습자는 막 이사 온 외국인', lv: 4 },
  { id: 'bank', ic: '銀', t: '은행 계좌 개설', d: '본인 확인 · 도장 · 카드', role: '은행 창구 직원. 학습자는 계좌를 만들려는 워홀 외국인', lv: 4 },
  { id: 'house', ic: '家', t: '부동산 집 구하기', d: '예산 · 역 거리 · 조건', role: '부동산 직원. 학습자는 방을 찾는 손님', lv: 4 },
  { id: 'cowork', ic: '同', t: '동료와 잡담', d: '주말 · 음식 · 날씨', role: '같은 가게 일본인 동료. 반말과 정중체 섞기', lv: 4 },
  { id: 'phone', ic: '電', t: '사무실 전화 응대', d: '존경어 · 겸양어 필요', role: '거래처 직원이 전화함. 학습자는 회사 직원으로 받음', lv: 3 },
];
function renderTalk(v, sub = 'drill') {
  v.append(pageHead('회화', '배운 문법 범위 안에서 말하는 연습을 해요', segTabs([['drill', '순간 작문'], ['role', '장면 롤플레이']], sub, k => nav('talk', k))));
  if (sub === 'role') return renderRole(v);
  const wrap = h('div', { class: 'grid2' }); v.append(wrap);
  const box = h('section', { class: 'card' }); const right = h('div', {}); wrap.append(box, right);
  drillRunner(box, null, () => nav('talk', 'drill'), null, right);
  const listCard = card('작문 문장 목록', `${App.drill.length}개`);
  const gen = App.sample ? h('button', { class: 'btn ghost sm', onclick: async e => {
    const done = busy(e.currentTarget, '만드는 중…');
    try {
      const out = await aiJSON(`한국인 일본어 학습자의 순간 작문 연습 문장을 만드세요. 학습자가 배운 문법만 사용: ${learnedContext(targetLevel(), 40)}. 워홀·카페·일상 회화 장면으로 5문장. JSON 배열만: [{"ko":"한국어 문장","jp":"자연스러운 일본어 정답(정중체)"}]`, { modelTier: 'quick' });
      for (const x of (Array.isArray(out) ? out : []).slice(0, 8)) if (x.ko && x.jp) App.drill.push({ id: uid('d'), ko: String(x.ko), jp: String(x.jp), from: 'ai', at: App.today, ok: 0, ng: 0 });
      markDirty('drill'); await flushSaves(); nav('talk', 'drill');
    } catch (err) { toast(aiErrorText(err), 'err'); done(); }
  } }, 'AI로 5문장 추가') : null;
  listCard.querySelector('h2').append(gen || '');
  const fromLabel = { lesson: '수업', memo: '모임', ai: 'AI', role: '롤플레이', diary: '일기' };
  listCard.querySelector('h2').append(h('button', { class: 'btn ghost sm', title: '내 문장과 수업 예문의 오타를 AI로 찾아 고쳐요', onclick: () => typoCheck() }, '🔍 오타 검사'));
  listCard.append(h('p', { class: 'muted sm' }, '문장을 누르면 고치거나 지울 수 있어요.'));
  const dl = h('div'), dpg = h('div'); listCard.append(dl, dpg);
  const dAll = [...App.drill].filter(d => !d.del).reverse();
  let dp = 0;
  const drawDl = () => {
    dl.innerHTML = '';
    for (const d of dAll.slice(dp * 10, dp * 10 + 10)) dl.append(h('div', { class: 'drow click', onclick: () => editDrill(d, () => nav('talk', 'drill')) }, h('div', {}, h('div', {}, d.ko), h('small', { lang: 'ja', class: 'muted' }, d.jp)), h('div', { class: 'drside' }, drillDone(d) ? null : h('span', { class: 'chip c-gray' }, drillOk(d) ? `${drillOk(d)}/${DRILL_DONE}` + (fromLabel[d.from] ? ' · ' + fromLabel[d.from] : '') : fromLabel[d.from] || ''), drillMToggle(d, () => nav('talk', 'drill')))));
    dpg.innerHTML = ''; dpg.append(...[pager(dAll.length, 10, dp, p => { dp = p; drawDl(); scrollTop(listCard); }, '문장')].filter(Boolean));
  };
  drawDl();
  if (!App.drill.length) listCard.append(h('div', { class: 'muted' }, '수업을 기록하거나 모임 메모를 저장하면 문장이 쌓여요.'));
  right.append(listCard);
}
/* 작문 문장 고치기·지우기 (지운 문장은 목록과 연습에서 빠져요) */
function editDrill(d, after) {
  const ko = h('textarea', { rows: 2 }, d.ko || ''), jpIn = h('textarea', { rows: 2, lang: 'ja' }, d.jp || '');
  const m = modal(h('div', { class: 'editdrill' }, h('h2', {}, '작문 문장 고치기'),
    h('label', { class: 'muted sm' }, '한국어 문장'), ko, h('label', { class: 'muted sm' }, '일본어 모범 답안'), jpIn,
    h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', onclick: () => { if (!confirmBox('이 문장을 지울까요?')) return; d.del = true; markDirty('drill'); flushSaves(); m.close(); toast('지웠어요.'); after && after(); } }, '🗑 지우기'),
      h('div', { class: 'row tight gap' }, h('button', { class: 'btn ghost', onclick: () => m.close() }, '취소'), h('button', { class: 'btn', onclick: () => {
        const k = ko.value.trim(), j = jpIn.value.trim(); if (!k || !j) { toast('두 칸 모두 채워 주세요.'); return; }
        d.ko = k; d.jp = j; markDirty('drill'); flushSaves(); m.close(); toast('고쳤어요.'); after && after();
      } }, '저장')))));
}
const confirmBox = msg => { try { return window.confirm(msg); } catch { return true; } };

/* 오타 검사: 내 작문 문장·수업 예문을 AI가 훑어 오타만 골라 주면, 확인하고 반영해요 */
async function typoCheck() {
  if (!App.sample) { toast('AI 연결이 필요해요.', 'err'); return; }
  const items = [];
  for (const d of App.drill) if (!d.del) items.push({ kind: 'drill', ref: d, ko: d.ko || '', jp: d.jp || '' });
  for (const L of App.lessons) (L.examples || []).forEach((e, i) => items.push({ kind: 'lesson', ref: L, idx: i, ko: e.k || '', jp: e.j || '' }));
  if (!items.length) { toast('검사할 문장이 없어요.'); return; }
  const o = overlay('오타 검사');
  const status = h('p', { class: 'muted' }, `문장 ${items.length}개를 검사하는 중… (1~2분)`);
  o.body.append(status);
  const fixes = [];
  try {
    for (let b = 0; b < items.length; b += 40) {
      const chunk = items.slice(b, b + 40);
      const list = chunk.map((x, i) => `${i}\t${x.ko}\t${x.jp}`).join('\n');
      const out = await aiJSON(`아래는 일본어 학습용 문장 목록이에요 (번호, 한국어, 일본어). 오타·맞춤법 오류·변환 실수(예: 살이 뻡니다 → 살이 찝니다, 誤字)만 찾아 고쳐 주세요.
뜻·표현·문체는 바꾸지 말고, 확실한 오류만 고치세요. 오류가 없으면 빈 배열.
JSON 배열만: [{"i":번호,"ko":"고친 한국어(바뀐 경우만)","jp":"고친 일본어(바뀐 경우만)","why":"짧은 이유"}]
${list}`, { modelTier: 'quick' });
      for (const f of Array.isArray(out) ? out : []) {
        const x = chunk[+f.i]; if (!x) continue;
        const nko = f.ko && f.ko !== x.ko ? String(f.ko) : null, njp = f.jp && f.jp !== x.jp ? String(f.jp) : null;
        if (nko || njp) fixes.push({ x, nko, njp, why: String(f.why || '') });
      }
      status.textContent = `검사 중… ${Math.min(b + 40, items.length)} / ${items.length}`;
    }
  } catch (e) { status.textContent = aiErrorText(e); if (!fixes.length) return; }
  o.body.innerHTML = '';
  if (!fixes.length) { o.body.append(h('div', { class: 'empty' }, `문장 ${items.length}개를 검사했는데 고칠 곳이 없어요.`), h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: o.close }, '닫기'))); return; }
  const rows = fixes.map(f => { const cb = h('input', { type: 'checkbox', checked: true }); return { f, cb, el: h('label', { class: 'typo' }, cb, h('div', {},
    f.nko ? h('div', {}, h('s', { class: 'muted' }, f.x.ko), ' → ', h('b', {}, f.nko)) : h('div', { class: 'muted' }, f.x.ko),
    f.njp ? h('div', { lang: 'ja' }, h('s', { class: 'muted' }, f.x.jp), ' → ', h('b', {}, f.njp)) : null,
    h('small', { class: 'muted' }, (f.x.kind === 'lesson' ? `수업 예문 (${f.x.ref.unit || ''})` : '작문 문장') + (f.why ? ' · ' + f.why : '')))) }; });
  o.body.append(h('p', {}, `고칠 곳 ${fixes.length}개를 찾았어요. 맞는 것만 체크해 두고 반영하세요.`), ...rows.map(r => r.el),
    h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: o.close }, '닫기'), h('button', { class: 'btn', onclick: async e => {
      const done = busy(e.currentTarget, '반영 중…');
      const byLesson = {};
      for (const { f, cb } of rows) {
        if (!cb.checked) continue;
        if (f.x.kind === 'drill') { if (f.nko) f.x.ref.ko = f.nko; if (f.njp) f.x.ref.jp = f.njp; markDirty('drill'); }
        else { const L = f.x.ref, ex = L.examples[f.x.idx]; if (f.nko) ex.k = f.nko; if (f.njp) ex.j = f.njp; (byLesson[L.id] = byLesson[L.id] || []).push(f.x.idx); }
      }
      try {
        for (const [lid, idxs] of Object.entries(byLesson)) {
          const L = App.lessons.find(x => x.id === lid);
          await mergeWrite('lessons/' + lid, cur => { if (!cur?.examples) return null; for (const i of idxs) if (cur.examples[i]) cur.examples[i] = L.examples[i]; return cur; });
        }
        await flushSaves(); toast('반영했어요.'); o.close(); nav(App.tab, App.sub);
      } catch (err) { toast('저장하지 못했어요. 다시 시도해 주세요.', 'err'); done(); }
    } }, '체크한 것 반영')));
}
function drillRunner(root, ids, onDone, onExit, lkHost) {
  let list = ids ? ids.map(id => App.drill.find(d => d.id === id)).filter(d => d && !d.del) : shuffle(App.drill.filter(d => !drillDone(d) && !d.del)).slice(0, 5);
  root.innerHTML = '';
  if (!list.length) { root.append(h('div', { class: 'empty' }, '연습할 작문 문장이 없어요.', h('br'), h('span', { class: 'muted' }, '수업을 기록하거나 "AI로 5문장 추가"를 눌러 주세요.')), ...(onExit ? [h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: onDone }, '완료로 표시'))] : [])); return; }
  let i = 0;
  // 옆에 단어 찾기 (작문하다 모르는 단어를 한국어·일본어로 바로 검색)
  const lk = makeLookup();
  const outer = root; root = h('div', { class: 'drillbox' });
  if (lkHost) { lk.panel.classList.add('lk-side'); lkHost.prepend(lk.panel); outer.append(root, lk.fab); }
  else outer.append(h('div', { class: 'qlayout with-lookup' }, root, lk.panel, lk.fab));
  lk.bindSelection(root);
  const show = () => {
    const d = list[i]; root.innerHTML = '';
    if (onExit) root.append(h('div', { class: 'qhead' }, h('button', { class: 'x', onclick: onExit }, '✕'), h('div', { class: 'qbar' }, h('div', { style: `width:${i / list.length * 100}%` })), h('span', { class: 'qn' }, `${i + 1} / ${list.length}`)));
    else root.append(h('h2', {}, '순간 작문', h('span', {}, `${i + 1} / ${list.length}`)));
    const inp = h('textarea', { rows: 2, lang: 'ja', placeholder: '일본어로 써 보세요 (말로 해 본 뒤 써도 좋아요)' });
    const out = h('div');
    const chk = h('button', { class: 'btn', onclick: () => check() }, '확인');
    const koEl = h('div', { class: 'drillko' }, d.ko);
    root.append(koEl, h('div', { class: 'row tight gap' }, h('button', { class: 'linkbtn sm', onclick: () => editDrill(d, () => { koEl.textContent = d.ko; }) }, '✏️ 문장 고치기'), h('button', { class: 'linkbtn sm', title: '이미 아는 문장이면 출제에서 빼요', onclick: () => { setDrillDone(d, true); toast('익힘으로 바꿨어요. 이 문장은 이제 출제에서 빠져요.'); if (i < list.length - 1) { i++; show(); } else { flushSaves(); onDone && onDone(); } } }, '✓ 이미 알아요 (익힘)')), inp, h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: () => reveal(null) }, '모르겠어요'), chk), out);
    setTimeout(() => inp.focus(), 50);
    async function check() {
      const a = inp.value.trim(); if (!a) { reveal(null); return; }
      if (!App.sample) { reveal(null, a); return; }
      const done = busy(chk, '채점 중…');
      try {
        const r = await aiJSON(`한국인 일본어 학습자의 작문을 채점하세요.
한국어: ${d.ko}
모범 답안: ${d.jp}
학습자 답: ${a}
의미가 통하고 문법이 맞으면 ok=true (모범 답안과 달라도 자연스러우면 정답). JSON만: {"ok":true,"fixed":"학습자 답을 최소한으로 고친 문장","why":"한국어로 짧은 피드백 1~2문장"}`, { modelTier: 'quick', cache: false });
        reveal(r, a);
      } catch (e) { toast(aiErrorText(e), 'err'); reveal(null, a); } finally { done(); }
    }
    function reveal(r, a) {
      chk.disabled = true; out.innerHTML = '';
      const ok = r ? !!r.ok : null;
      out.append(h('div', { class: 'fb ' + (ok === true ? 'ok' : ok === false ? 'no' : '') },
        r ? h('b', {}, ok ? '자연스러워요!' : '이렇게 고쳐 보세요') : h('b', {}, '모범 답안'),
        r && !ok && r.fixed ? h('div', { class: 'big', lang: 'ja' }, r.fixed) : null,
        r?.why ? h('div', {}, r.why) : null,
        h('div', { class: 'model' }, '모범 답안: ', jp(d.jp), h('button', { class: 'say', onclick: () => TTS.speak([{ s: 'N', t: d.jp }]) }, '🔈'))));
      const mark = good => { const before = drillOk(d); d.okt = before + (good ? 1 : 0); d.ok = good ? (d.ok || 0) + 1 : 0; if (good && d.okt === DRILL_DONE) toast('이 문장은 3번 맞혀서 익힘이 됐어요. 이제 출제에서 빠져요.'); d.ng = good ? (d.ng || 0) : (d.ng || 0) + 1; d.last = App.today; markDirty('drill'); if (i < list.length - 1) { i++; show(); } else { flushSaves(); onDone && onDone(); } };
      out.append(h('div', { class: 'row end' }, ok === null ? h('button', { class: 'btn ghost', onclick: () => mark(false) }, '✕ 못 했어요') : null, ok === null ? h('button', { class: 'btn', onclick: () => mark(true) }, '○ 맞았어요') : h('button', { class: 'btn', onclick: () => mark(ok) }, i < list.length - 1 ? '다음 →' : '완료')));
    }
  };
  show();
}
function renderRole(v) {
  const cols = h('div', { class: 'cols-talk' }); v.append(cols);
  const chatCard = h('section', { class: 'card chat' }); const side = h('section', {});
  cols.append(chatCard, side);
  const sceneCard = card('워홀 장면', '단계별 해제'); side.append(sceneCard);
  const usedCard = card('이번 대화에서 쓴 문법'); side.append(usedCard);
  // 대화하다 모르는 단어 찾기 (상대 말을 드래그하거나 직접 검색)
  const lk = makeLookup(); lk.panel.classList.add('lk-side'); side.append(lk.panel); v.append(lk.fab); lk.bindSelection(chatCard);
  const lv = targetLevel();
  let current = null, turns = [], fixes = [], used = {};
  // 장면을 바꾸면 session이 바뀌어서, 이전 장면의 늦게 온 답이 새 장면에 섞이지 않아요
  let session = 0, waiting = false;
  SCENES.forEach(s => {
    const locked = s.lv < lv - 1;
    sceneCard.append(h('button', { class: 'sc' + (locked ? ' lock' : ''), onclick: () => !locked && open(s) }, h('div', { class: 'ic' }, s.ic), h('div', { class: 't' }, s.t, h('p', {}, s.d)), h('span', { class: 'chip c-gray' }, locked ? `N${s.lv} 이후` : `N${s.lv}`)));
  });
  sceneCard.append(h('div', { class: 'muted sm', style: 'margin-top:12px' }, '경어 단계'), h('div', { class: 'steps' }, [5, 4, 3].map(l => h('div', { class: lv <= l ? 'on' : '' }))), h('div', { class: 'stl' }, h('span', {}, '정중체'), h('span', {}, '丁寧語 확장'), h('span', {}, '尊敬語・謙譲語')));
  chatCard.append(h('div', { class: 'empty' }, '오른쪽에서 장면을 골라 주세요.'));
  if (!App.sample) chatCard.append(aiMissing());
  async function open(s) {
    const my = ++session; waiting = false;
    current = s; fixes = []; used = {}; turns = [];
    side.prepend(lk.panel); // 대화 중에는 단어 찾기를 오른쪽 맨 위로
    $$('.sc', sceneCard).forEach((b, i) => b.classList.toggle('on', SCENES[i] === s));
    let saved = null;
    if (App.db) { const snap = await App.db.doc('talk/' + s.id).get().catch(() => null); if (snap?.exists) saved = JSON.parse(JSON.stringify(snap.data())); }
    if (my !== session) return; // 불러오는 사이 다른 장면을 고름
    turns = saved?.turns || [];
    drawChat();
    if (!turns.length) send(null);
  }
  const rules = s => `당신은 일본어 회화 롤플레이 상대입니다. 역할: ${s.role}. 장면: ${s.t}.
학습자: 한국인, JLPT N${lv} 수준, 워홀 준비 중. 학습자가 배운 문법: ${learnedContext(lv, 50)}
규칙: 1) 짧고 자연스러운 일본어로 한두 문장씩 말하고, 질문으로 대화를 이어가세요. N${lv} 수준 어휘 위주. 2) 학습자의 마지막 일본어에 문법·어휘 오류가 있으면 fix에 고친 문장을 주세요(없으면 null). 3) 8턴 정도에서 장면을 자연스럽게 마무리하고 end=true.
매번 JSON만 답하세요: {"reply":"당신의 대사(일본어)","ko":"대사의 한국어 뜻","fix":{"wrong":"틀린 부분","right":"고친 문장 전체","why":"한국어 설명","ko":"고친 문장의 한국어 뜻"} 또는 null,"used":["학습자가 쓴 문형"],"end":false}`;
  function drawChat() {
    chatCard.innerHTML = '';
    const s = current;
    chatCard.append(h('div', { class: 'scene' }, h('div', { class: 'ic' }, s.ic), h('div', {}, h('b', {}, s.t), h('p', {}, s.role)), h('div', { class: 'r' }, h('span', { class: 'chip c-gray' }, `${turns.filter(t => t.role === 'user' && !t.sys).length} 턴`), h('button', { class: 'btn ghost sm', onclick: () => { session++; waiting = false; turns = []; App.db && App.db.doc('talk/' + s.id).delete().catch(() => {}); drawChat(); send(null); } }, '처음부터'))));
    const msgs = h('div', { class: 'msgs' }); chatCard.append(msgs);
    for (const t of turns) {
      if (t.sys) continue;
      if (t.role === 'assistant') msgs.append(h('div', { class: 'm ai' }, h('div', { class: 'bub', lang: 'ja' }, t.reply || t.content, h('button', { class: 'say', onclick: () => TTS.speak([{ s: 'N', t: t.reply || t.content }]) }, '🔈')), t.ko ? h('div', { class: 'ko' }, t.ko) : null));
      else msgs.append(h('div', { class: 'm me' }, h('div', { class: 'bub', lang: 'ja' }, t.content)));
      if (t.fix) msgs.append(h('div', { class: 'fix' }, h('b', {}, '이렇게 고쳐 보세요'), h('div', { class: 'ok', lang: 'ja' }, t.fix.right), h('div', {}, t.fix.why || ''), h('span', { class: 'red' }, ' 순간 작문에 추가됨')));
    }
    const inp = h('input', { lang: 'ja', placeholder: '일본어로 답해 보세요', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) go(); } });
    const go = () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; send(t); };
    const hint = h('button', { class: 'ib', onclick: async () => {
      const last = [...turns].reverse().find(t => t.role === 'assistant'); if (!last) return;
      try { const r = await aiJSON(`일본어 회화 연습 중입니다. 상대의 말: 「${last.reply || last.content}」. N${lv} 학습자가 할 수 있는 자연스러운 대답 예시 2개를 JSON 배열로: [{"jp":"","ko":""}]`, { modelTier: 'quick' }); modal(h('div', {}, h('h2', {}, '대답 힌트'), ...(r || []).map(x => h('div', { class: 'mm' }, jp(x.jp, 'jpl'), h('p', {}, x.ko))))); } catch (e) { toast(aiErrorText(e), 'err'); }
    } }, '힌트');
    const ask = h('button', { class: 'ib', onclick: () => {
      const kin = h('input', { placeholder: '예) 주말에는 보통 카페에서 일해요' });
      const go2 = h('button', { class: 'btn', onclick: async () => {
        const k = kin.value.trim(); if (!k) return; const done = busy(go2, '바꾸는 중…');
        try { const r = await aiJSON(`다음 한국어를 이 장면(${current.t})에 맞는 자연스러운 일본어(N${lv} 수준, 정중체)로 바꿔 주세요: "${k}". JSON: {"jp":"","r":"히라가나 읽기"}`, { modelTier: 'quick' }); inp.value = r.jp || ''; mm.close(); inp.focus(); } catch (e) { toast(aiErrorText(e), 'err'); done(); }
      } }, '일본어로 바꾸기');
      const mm = modal(h('div', {}, h('h2', {}, '한국어로 물어보기'), h('p', { class: 'muted' }, '하고 싶은 말을 한국어로 적으면 입력칸에 일본어로 넣어 드려요.'), kin, h('div', { class: 'row end' }, go2)));
      setTimeout(() => kin.focus(), 50);
    } }, '한국어로 물어보기');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = SR ? h('button', { class: 'mic', title: '음성 입력', onclick: () => { try { const r = new SR(); r.lang = 'ja-JP'; r.interimResults = false; mic.classList.add('rec'); r.onresult = e => { inp.value = e.results[0][0].transcript; }; r.onend = () => mic.classList.remove('rec'); r.onerror = () => { mic.classList.remove('rec'); toast('음성 입력을 쓸 수 없어요. 타이핑해 주세요.'); }; r.start(); } catch { toast('음성 입력을 쓸 수 없어요.'); } } }, '●') : null;
    chatCard.append(h('div', { class: 'input' }, inp, hint, ask, mic, h('button', { class: 'btn', onclick: go }, '보내기')));
    msgs.scrollTop = msgs.scrollHeight;
    drawUsed();
  }
  function drawUsed() {
    usedCard.innerHTML = ''; usedCard.append(h('h2', {}, '이번 대화에서 쓴 문법'));
    const all = {}; for (const t of turns) for (const u of t.used || []) all[u] = (all[u] || 0) + 1;
    const fx = turns.filter(t => t.fix);
    if (!Object.keys(all).length && !fx.length) usedCard.append(h('div', { class: 'muted sm' }, '대화를 시작하면 여기에 쌓여요.'));
    for (const [u] of Object.entries(all)) usedCard.append(h('div', { class: 'kv' }, jp(u), h('span', { class: 'chip c-green' }, '사용')));
    for (const t of fx) usedCard.append(h('div', { class: 'kv' }, jp(t.fix.right.slice(0, 18)), h('span', { class: 'chip c-red' }, '실수')));
    usedCard.append(h('p', { class: 'muted sm' }, '실수한 표현은 순간 작문 드릴로 다시 나와요'));
  }
  async function send(text) {
    if (!App.sample) return;
    if (waiting) { toast('상대가 답하는 중이에요. 답이 오면 보내 주세요.'); return; }
    const scene = current, my = session, myTurns = turns;
    if (text) myTurns.push({ role: 'user', content: text });
    drawChat();
    const msgs = $('.msgs', chatCard); const thinking = h('div', { class: 'm ai' }, h('div', { class: 'bub muted' }, '…')); msgs.append(thinking); msgs.scrollTop = msgs.scrollHeight;
    const conv = [{ role: 'user', content: rules(scene) + (myTurns.length ? '' : '\n\n장면을 시작하세요. 첫 대사를 하세요.') }];
    if (myTurns.length) conv.push({ role: 'assistant', content: '{"reply":"(시작)","ko":"","fix":null,"used":[],"end":false}' });
    for (const t of myTurns.slice(-16)) conv.push(t.role === 'assistant' ? { role: 'assistant', content: JSON.stringify({ reply: t.reply, ko: t.ko, fix: null, used: [], end: false }) } : { role: 'user', content: t.content });
    if (conv[conv.length - 1].role !== 'user') conv.push({ role: 'user', content: '(계속)' });
    waiting = true;
    try {
      // 맡겨 두기 방식: 화면이 잠깐 꺼지거나 연결이 끊겨도 서버가 답을 저장해 두고, 다시 확인해서 받아요
      const r = await aiJSON(conv, { modelTier: 'quick', cache: false, async: true, kind: 'role' });
      if (text && r.fix && r.fix.right) {
        const last = myTurns[myTurns.length - 1]; last.fix = { right: String(r.fix.right), why: String(r.fix.why || ''), wrong: String(r.fix.wrong || '') };
        App.drill.push({ id: uid('d'), ko: String(r.fix.ko || r.fix.why || ''), jp: String(r.fix.right), from: 'role', at: App.today, ok: 0, ng: 0 }); markDirty('drill');
      }
      if (text) myTurns[myTurns.length - 1].used = Array.isArray(r.used) ? r.used.slice(0, 4).map(String) : [];
      myTurns.push({ role: 'assistant', reply: String(r.reply || ''), ko: String(r.ko || ''), end: !!r.end });
      // 답은 항상 "보낸 장면"에만 저장 (그사이 다른 장면으로 바꿨어도 섞이지 않게)
      if (App.db) writeDoc('talk/' + scene.id, { turns: myTurns.slice(-40), at: App.today }).catch(() => {});
      if (my !== session) return;
      drawChat();
      if (r.end) toast('장면이 끝났어요. 수고했어요!');
    } catch (e) {
      if (my === session) {
        // 실패하면 내 말은 그대로 두고 "다시 받기" 버튼을 보여줘요 (다시 입력할 필요 없게)
        thinking.innerHTML = '';
        thinking.append(h('div', { class: 'bub retry' }, h('div', { class: 'muted sm' }, aiErrorText(e)),
          h('button', { class: 'btn sm', onclick: () => { thinking.remove(); waiting = false; send(''); } }, '↻ 다시 받기')));
        msgs.scrollTop = msgs.scrollHeight;
      }
    }
    finally { if (my === session) waiting = false; }
  }
}
/* =================== STATS =================== */
function renderStats(v) {
  v.append(pageHead('분석', '레벨별 진행도와 약점, 전체 학습 항목을 한눈에 봐요', h('button', { class: 'btn ghost', onclick: () => nav('settings') }, '설정')));
  const lv = h('div', { class: 'lvcards' }); v.append(lv);
  const plans = {}; for (const e of exams()) plans[+e.level] = md(e.date).replace(/^/, e.date.slice(0, 4) !== App.today.slice(0, 4) ? e.date.slice(0, 4) + '년 ' : ''); [5, 4, 3, 2].forEach(l => plans[l] = plans[l] || (l === targetLevel() ? '목표' : '준비 중'));
  for (const L of [5, 4, 3, 2]) {
    const s = levelStats(L); const p = s.total ? Math.round((s.a + s.l + s.m) / s.total * 100) : 0;
    lv.append(h('div', { class: 'lc' + (L === targetLevel() ? ' now' : '') + (s.total && p < 5 ? ' dim' : '') },
      h('div', { class: 'h' }, h('b', {}, 'N' + L), h('span', { class: 'chip ' + (L === targetLevel() ? 'c-red' : 'c-gray') }, plans[L])),
      h('div', { class: 'pct' }, p + '%'), h('p', {}, s.total ? `배운 항목 · ${s.total}개 중 ${s.a + s.l + s.m}개 (익힘 ${s.m})` : '데이터 준비 중 (N3·N2는 다음 단계)'),
      h('div', { class: 'tr' }, ['m', 'l', 'a'].map((k, i) => h('div', { style: `width:${s.total ? s[k] / s.total * 100 : 0}%;background:${['var(--ok)', 'var(--amber)', 'var(--blue)'][i]}` })))));
  }
  const row = h('div', { class: 'grid2 r2' }); v.append(row);
  row.append(card('주간 정답률', '최근 4주 · 영역별', weeklyChart()));
  const weak = weakItems(6);
  row.append(card('자주 틀리는 항목', '최근 2주', weak.length ? h('ul', { class: 'weak' }, weak.map(([id, n], i) => { const it = App.byId[id]; return h('li', {}, h('span', { class: 'n' }, String(i + 1)), h('div', { class: 't' }, h('span', { lang: 'ja' }, itemLabel(it)), h('p', {}, (it.r && it.t === 'v' ? it.r + ' · ' : '') + it.m)), h('span', { class: 'cnt' }, n + '회')); })) : h('div', { class: 'muted' }, '아직 틀린 기록이 없어요.')));
  // settings
}
/* 단어 속 한자: 단어 상세·검색에서 한자로 바로 넘어가기 */
const kanjiByChar = c => App.M.kanji.find(k => k.c === c);
function kanjiCard(k, onClick) {
  const st = status(k.id);
  const rd = [String(k.on || '').split('・')[0], String(k.kun || '').split('・')[0]].filter(Boolean).join(' · ');
  return h('button', { class: 'wkc st-' + st, onclick: onClick }, h('b', { class: 'jp-serif', lang: 'ja' }, k.c), h('span', { class: 'wkm' }, k.m), rd ? h('span', { class: 'wkr', lang: 'ja' }, rd) : null);
}
function wordKanjiBox(it, getModal, back) {
  const ks = [...new Set([...String(it.w || '')].filter(ch => /[一-龯々]/.test(ch)))].map(kanjiByChar).filter(Boolean);
  if (!ks.length) return null;
  return h('div', { class: 'wkbox' }, h('div', { class: 'wkt' }, '이 단어의 한자', h('span', { class: 'muted sm' }, ' · 누르면 한자 상세로')),
    h('div', { class: 'wkrow' }, ks.map(k => kanjiCard(k, () => { getModal()?.close(); kanjiDetail(k, back); }))));
}
function itemDetail(it, after) {
  const p = P(it.id) || {};
  const cur = status(it.id);
  // 익힘은 아래 버튼으로만 (상태 목록에는 미학습·학습 중 등만)
  const sel = h('select', {}, [['n', '미학습'], ['l', '학습 중']].map(([k, n]) => h('option', { value: k, selected: k === (cur === 'n' ? 'n' : 'l') }, n)));
  const ex = it.t === 'v' ? App.EX.filter(e => e.j.includes(it.w)).slice(0, 4) : [];
  const m = modal(h('div', {},
    h('h2', { class: 'jp-serif', lang: 'ja' }, itemLabel(it)), h('p', { class: 'muted' }, [it.r, it.on && '음 ' + it.on, it.kun && '훈 ' + it.kun].filter(Boolean).join(' · ')),
    h('div', { class: 'big' }, it.m), it.t === 'v' ? wordKanjiBox(it, () => m, () => itemDetail(it, after)) : null, it.t === 'v' ? relBox(it, () => m) : null, it.f ? h('div', { class: 'box' }, it.f) : null, it.ej ? h('div', { class: 'ex' }, jp(it.ej), h('small', {}, it.ek)) : null,
    it.n ? h('p', { class: 'muted' }, it.n) : null, ...ex.map(e => h('div', { class: 'ex' }, jp(e.j), h('small', {}, e.k))),
    h('div', { class: 'kv' }, h('span', {}, '정답 / 오답'), h('b', {}, `${p.r || 0} / ${p.w || 0}`)), h('div', { class: 'kv' }, h('span', {}, '연속 정답일'), h('b', {}, String(p.c || 0))),
    h('div', { class: 'stbox' }, h('div', { class: 'stlab' }, '상태 직접 바꾸기'), h('div', { class: 'strow' }, sel, h('button', { class: 'btn sm', onclick: () => { const q = ensureP(it.id); q.s = sel.value; if (sel.value === 'n') { q.cs = 0; q.ms = 0; delete q.add; } else q.add = App.today; q.nx = App.today; markDirty('prog:' + chunkOf(it.id)); flushSaves(); m.close(); after && after(); } }, '저장'),
      h('button', { class: 'btn ghost sm', onclick: () => TTS.speak([{ s: 'N', t: it.t === 'v' ? it.w : it.t === 'k' ? it.c : (it.ej || '') }]) }, '🔈 듣기')))));
}
/* ---------- 시험 → 약점 집중: 약점 노트 보기·고치기 + 약점 문제 ---------- */
function focusMode(el) {
  el.innerHTML = '';
  const f = App.focus || { items: [], groups: [], weak: [] };
  const ids = focusIds(), star = new Set(f.star || []);
  const all = bankQuestions((q, b) => q.area === 'g' && (b.source === 'focus' || q.focus || (q.items || []).some(id => ids.includes(id))));
  const unseen = all.filter(q => !q.seen).length, wrongN = all.filter(q => q.seen && (q.ok || 0) < q.seen).length;
  const start = n => { const qs = focusQuestions(n); if (!qs.length) return toast('약점 문제가 아직 없어요. 아래에서 만들어 주세요.'); runQuiz(el, qs, { onDone: () => nav('test', 'focus') }); };
  el.append(h('h2', {}, '약점 집중', h('span', {}, f.at ? `마지막 변경 ${md(f.at)}` : '')),
    h('p', { class: 'muted sm' }, '공부 → 문법에서 ☆약점을 누르면 여기와 오늘 세트 "약점 문법"에 나오고, 다음 날 아침 자동 문제에 약점 문제가 따로 만들어져요.'),
    (f.weak || []).length ? h('div', { class: 'chips', style: 'margin-bottom:10px' }, f.weak.map(w => h('span', { class: 'chip c-red' }, w))) : null,
    h('div', { class: 'fstat' }, ...[['약점 문제', all.length + '개'], ['안 푼 문제', unseen + '개'], ['틀린 적 있음', wrongN + '개']].map(([a, b]) => h('div', {}, h('small', {}, a), h('b', {}, b)))),
    h('div', { class: 'row gap' }, h('button', { class: 'btn', onclick: () => start(15) }, '약점 문제 15개 풀기'), wrongN ? h('button', { class: 'btn ghost', onclick: () => { const qs = shuffle(all.filter(q => q.seen && (q.ok || 0) < q.seen)).slice(0, 15); runQuiz(el, qs, { onDone: () => nav('test', 'focus') }); } }, '틀린 것만 다시') : null),
    h('h3', { class: 'mini' }, `약점 문법 ${ids.length}개`, h('small', { class: 'muted' }, ' · 눌러서 빼기'), h('button', { class: 'linkbtn sm', style: 'margin-left:8px', onclick: () => { studyPrefs.grammar = Object.assign({}, studyPrefs.grammar || {}, { st: 'weak', q: '' }); savePrefs(); nav('study', 'grammar'); } }, '문법 탭에서 고르기 →')),
    h('div', { class: 'fgram' }, ids.map(id => { const g = App.byId[id]; return h('button', { class: 'fg' + (star.has(id) ? ' star' : ''), title: g.m + ' (누르면 약점 목록에서 빼요)', onclick: () => { setWeak(id, false); toast(`${g.p} 약점을 해제했어요.`); focusMode(el); } }, star.has(id) ? '★ ' : '', h('span', { lang: 'ja' }, g.p), h('small', {}, g.m)); })),
    (f.groups || []).length ? h('div', { class: 'fpairs' }, h('h3', { class: 'mini' }, '헷갈리는 짝 (서로 오답 보기로 섞어 나와요)'), h('div', { class: 'chips' }, f.groups.map(g => h('span', { class: 'chip c-gray', lang: 'ja' }, g.join(' · '))))) : null,
    App.sample ? h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm', onclick: async e => { const done = busy(e.currentTarget, '약점 문제 만드는 중… (1~2분)'); try { const b = await generateQuestions({ ids: shuffle(ids).slice(0, 12), level: targetLevel(), source: 'focus', title: '약점 문제 (AI)', counts: { '文法形式の判断(g)': 8, '文の組み立て(g)': 2 } }); b.qs.forEach(q => q.focus = 1); b._dirty = true; scheduleBankSave(); toast(`약점 문제 ${b.qs.length}개를 만들었어요.`); focusMode(el); } catch (err) { toast(aiErrorText(err), 'err'); done(); } } }, 'AI로 약점 문제 10개 더 만들기')) : null);
}
function noteBox(el) {
  const ta = h('textarea', { rows: 6, placeholder: '예) ★ だけ・しか・ばかり 구별이 약함\n一週間（　）三回 → に\n駅がどこにある（　）教えてください → か …' });
  const go = mode => async e => {
    const text = ta.value.trim(); if (text.length < 10) return toast('노트 내용을 붙여 넣어 주세요.');
    if (!App.sample) return toast('AI 연결이 필요해요. 설정 → AI 연결을 확인해 주세요.', 'err');
    const done = busy(e.currentTarget, '노트 정리하는 중…');
    try { const r = await applyFocusNote(text, mode); toast(`약점 문법 ${r.n}개${r.q ? ` · 연습 문제 ${r.q}개` : ''}를 반영했어요.`); focusMode(el); }
    catch (err) { toast(aiErrorText(err), 'err'); done(); }
  };
  return h('div', { class: 'fnote' }, ta, h('div', { class: 'row end gap' },
    h('button', { class: 'btn ghost sm', onclick: go('add') }, '지금 노트에 더하기'),
    h('button', { class: 'btn sm', onclick: go('replace') }, '이 노트로 바꾸기')));
}
/* 붙여 넣은 약점 노트 → AI 정리 → 문법 찾기(없으면 내 문법으로 추가) → 약점 목록·연습 문제 반영 */
async function applyFocusNote(text, mode = 'add') {
  const r = await aiJSON(`학습자가 정리한 일본어 약점 노트입니다. 이 노트에서 다음을 뽑아 JSON으로만 답하세요.
{"title":"노트 제목(짧게)","weak":["약한 유형(한국어, 최대 6개)"],"grammar":[{"p":"문형(예: だけ, しか〜ない, 間に)","m":"한국어 뜻","level":"N5|N4|N3","star":true}],"groups":[["헷갈리는 문형1","문형2"]],"questions":[{"prompt":"빈칸은 （　）","choices":["","","",""],"ans":0,"expl":"한국어 해설","ko":"정답을 넣은 문장의 한국어 뜻"}]}
규칙: grammar는 노트에 나온 문법 전부(★ 표시가 있으면 star:true). questions는 노트에 있는 연습 문제를 그대로 옮기고 정답(ans는 0부터)을 정확히 매기세요. 노트에 문제가 없으면 빈 배열.
노트:
${text.slice(0, 12000)}`, { modelTier: 'default', async: true, kind: 'focus' });
  const norm = s => String(s || '').replace(/[〜～~（）()\s・／/]|\[.*?\]/g, '').replace(/[+＋].*$/, '');
  const gl = allGrammar();
  const found = [], stars = [];
  for (const g of Array.isArray(r?.grammar) ? r.grammar : []) {
    const key = norm(g.p); if (!key) continue;
    let hit = gl.find(x => norm(x.p) === key) || gl.find(x => norm(x.p).startsWith(key) && Math.abs(norm(x.p).length - key.length) <= 2);
    const id = hit ? hit.id : addCustomGrammar({ p: '〜' + String(g.p).replace(/^[〜～]/, ''), m: g.m, level: g.level });
    if (!found.includes(id)) found.push(id);
    if (g.star) stars.push(id);
  }
  if (App.custom._dirty) { delete App.custom._dirty; saveCustom().catch(() => {}); }
  const f = mode === 'replace' || !App.focus ? { v: 1, items: [], star: [], groups: [], weak: [] } : App.focus;
  f.title = String(r?.title || f.title || '내 약점 노트').slice(0, 40);
  f.items = [...new Set([...(mode === 'replace' ? [] : f.items || []), ...found])];
  f.star = [...new Set([...(mode === 'replace' ? [] : f.star || []), ...stars])];
  const groups = (Array.isArray(r?.groups) ? r.groups : []).filter(g => Array.isArray(g) && g.length >= 2).map(g => g.map(x => String(x).slice(0, 20)).slice(0, 5));
  f.groups = mode === 'replace' ? groups : [...(f.groups || []), ...groups].slice(-20);
  const weak = (Array.isArray(r?.weak) ? r.weak : []).map(x => String(x).slice(0, 20));
  f.weak = mode === 'replace' ? weak.slice(0, 6) : [...new Set([...(f.weak || []), ...weak])].slice(0, 8);
  App.focus = f; await saveFocus();
  // 노트 속 연습 문제 → 약점 문제 은행
  const qs = validateQs((r?.questions || []).map(q => ({ ...q, area: 'g', sub: '文法形式の判断', items: found.slice(0, 2) })), null).map(q => Object.assign(q, { focus: 1, items: found.filter(id => String(q.prompt).includes(norm(App.byId[id]?.p).slice(0, 2))).slice(0, 2) }));
  if (qs.length) {
    const bank = { id: uid('b'), created: App.today, source: 'focus', title: '약점 노트 문제 · ' + f.title, level: targetLevel(), qs };
    App.banks.push(bank); await writeDoc('qbank/' + bank.id, bank); App.base.banks[bank.id] = clone(bank);
  }
  App.dayDoc = null; // 오늘 세트의 약점 문법도 새 노트로
  return { n: found.length, q: qs.length };
}
/* 단어 상세: 비슷한 말·반대말 (누르면 그 단어로) */
function relBox(it, getModal) {
  const box = h('div', { class: 'rel' });
  const chip = x => h(x.id ? 'button' : 'span', { class: 'wchip', onclick: x.id ? () => { getModal()?.close(); itemDetail(App.byId[x.id]); } : null }, h('b', { lang: 'ja' }, x.w), x.r && x.r !== x.w ? h('small', { lang: 'ja' }, x.r) : null, h('span', {}, x.m || ''));
  const draw = (note) => {
    box.innerHTML = '';
    const r = relatedOf(it.id);
    if (r.syn.length) box.append(h('div', { class: 'rl syn' }, h('span', { class: 'rt' }, '비슷한 말'), h('div', { class: 'chips2' }, r.syn.map(chip))));
    if (r.ant.length) box.append(h('div', { class: 'rl ant' }, h('span', { class: 'rt' }, '반대말'), h('div', { class: 'chips2' }, r.ant.map(chip))));
    if (note) box.append(h('div', { class: 'note' }, note));
    box.hidden = !box.childElementCount;
  };
  draw();
  loadRelAI().then(async ai => {
    draw();
    const r = relatedOf(it.id);
    if (r.syn.length || r.ant.length || ai[canon(it.id)] || !App.sample) return;
    draw('비슷한 말·반대말을 AI가 찾는 중…');
    try { await fetchRelAI(it); const r2 = relatedOf(it.id); draw(r2.syn.length || r2.ant.length ? '' : '비슷한 말·반대말로 쓸 만한 단어가 없어요.'); }
    catch { box.hidden = true; }
  });
  return box;
}
function weeklyChart() {
  const W = weeklyAccuracy(4);
  const colors = { v: '#5B7DB8', g: '#8A93A3', r: '#A9B8D2', l: '#C2554A' };
  const any = W.some(w => Object.values(w.acc).some(a => a[1]));
  if (!any) return h('div', { class: 'empty sm' }, '문제를 풀면 주별 정답률 그래프가 그려져요.');
  const x = i => 80 + i * 180, y = p => 185 - p * 1.65;
  let svg = `<svg viewBox="0 0 720 225" width="100%" role="img" aria-label="주간 정답률"><g stroke="var(--line)">${[100, 70, 40, 10].map(p => `<line x1="40" x2="690" y1="${y(p)}" y2="${y(p)}"/>`).join('')}</g><g font-size="11" fill="var(--muted)">${[100, 70, 40, 10].map(p => `<text x="8" y="${y(p) + 4}">${p}</text>`).join('')}${W.map((w, i) => `<text x="${x(i) - 14}" y="214">${w.label}</text>`).join('')}</g>`;
  const usedY = [];
  for (const a of ['v', 'g', 'r']) {
    const pts = W.map((w, i) => w.acc[a][1] ? [x(i), y(w.acc[a][0] / w.acc[a][1] * 100)] : null).filter(Boolean);
    if (!pts.length) continue;
    svg += `<polyline fill="none" stroke="${colors[a]}" stroke-width="3" points="${pts.map(p => p.join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${colors[a]}"><title>${AREA[a]}</title></circle>`).join('');
    const l = pts[pts.length - 1]; let ly = l[1] + 4; while (usedY.some(u => Math.abs(u - ly) < 14)) ly += 14; usedY.push(ly); // 이름표가 겹치지 않게
    svg += `<text x="${l[0] + 8}" y="${ly}" font-size="12" font-weight="700" fill="${colors[a]}">${AREA[a]}</text>`;
  }
  return h('div', { html: svg + '</svg>' });
}

/* =================== SETTINGS =================== */
function renderSettings(v) {
  v.append(pageHead('설정', '공부방 이름, 교재, 시험 일정, AI 연결과 백업을 관리해요'));
  v.append(h('div', { class: 'scopewrap' }, scopeCard()));
  const wrap = h('div', { class: 'grid2 settings' }); v.append(wrap);
  const left = h('div', { class: 'stackcol' }), right = h('div', { class: 'stackcol' });
  wrap.append(left, right);
  const save = (msg = '저장했어요.') => { saveState(); flushSaves(); toast(msg); };

  // 1. 이름·부제
  const pr = profile();
  const nameIn = h('input', { id: 'setName', value: pr.name, maxlength: 30 });
  const subIn = h('input', { id: 'setSub', value: pr.sub, maxlength: 40 });
  left.append(card('공부방 이름', '', h('div', { class: 'label' }, '이름'), nameIn, h('div', { class: 'label' }, '부제'), subIn,
    h('div', { class: 'row end' }, h('button', { class: 'btn sm', onclick: () => { App.state.profile = { name: nameIn.value.trim() || '일본어 공부방', sub: subIn.value.trim() }; save(); nav('settings'); } }, '저장'))));

  // 2. 교재 목록
  const bookCard = card('교재 목록', '수업 기록에서 고르는 교재'); left.append(bookCard);
  const drawBooks = () => {
    $$('.bookrow, .bookadd', bookCard).forEach(e => e.remove());
    const bl = [...books()];
    bl.forEach((b, i) => bookCard.append(h('div', { class: 'kv bookrow' }, h('span', {}, b),
      h('div', { class: 'row tight gap' },
        i > 0 ? h('button', { class: 'ib sm', title: '위로', onclick: () => { [bl[i - 1], bl[i]] = [bl[i], bl[i - 1]]; App.state.books = bl; save('순서를 바꿨어요.'); drawBooks(); } }, '↑') : null,
        h('button', { class: 'ib sm del', title: '삭제', onclick: () => {
          if (bl.length <= 1) { toast('교재는 하나 이상 있어야 해요.'); return; }
          const mm = modal(h('div', {}, h('h2', {}, '교재 삭제'), h('p', {}, `"${b}"을(를) 목록에서 뺄까요? 이미 기록한 수업 노트는 그대로 남아요.`),
            h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: () => mm.close() }, '취소'), h('button', { class: 'btn', onclick: () => { bl.splice(i, 1); App.state.books = bl; save('삭제했어요.'); mm.close(); drawBooks(); } }, '삭제'))));
        } }, '삭제')))));
    const addIn = h('input', { placeholder: '예) 우키우키 중급, 新完全マスター N2 문법' });
    const add = () => { const t = addIn.value.trim(); if (!t) return; if (bl.includes(t)) { toast('이미 있는 교재예요.'); return; } bl.push(t); App.state.books = bl; save('교재를 추가했어요.'); drawBooks(); };
    addIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) add(); });
    bookCard.append(h('div', { class: 'row bookadd' }, addIn, h('button', { class: 'btn sm', onclick: add }, '추가')));
  };
  drawBooks();

  // 3. 시험 일정
  const examCard = card('시험 일정', '지난 시험은 자동으로 다음 시험으로 넘어가요'); right.append(examCard);
  const drawExams = () => {
    $$('.examrow, .examfoot, .examnote', examCard).forEach(e => e.remove());
    const list = exams().map(e => ({ ...e }));
    const nx = nextExam();
    list.sort((a, b) => a.date.localeCompare(b.date));
    list.forEach((e, i) => {
      const nameIn = h('input', { value: e.name, onchange: () => { e.name = nameIn.value.trim() || e.name; drawScore(); } });
      // JPT처럼 점수로 보는 시험은 목표 점수도 적어요 (공부 기준 등급은 옆 칸에서 골라요)
      const scoreIn = h('input', { class: 'escore', type: 'number', min: 10, max: 990, step: 5, placeholder: '목표 점수', value: e.score || '', onchange: () => { e.score = +scoreIn.value || undefined; } });
      const nameBox = h('div', { class: 'ename' }, nameIn);
      const drawScore = () => { if (/JPT/i.test(e.name) || e.score) { if (!scoreIn.isConnected) nameBox.append(scoreIn); } else scoreIn.remove(); };
      drawScore();
      const dateIn = h('input', { class: 'edate', type: 'date', value: e.date, onchange: () => e.date = dateIn.value || e.date });
      const lvSel = h('select', { class: 'elv', onchange: () => e.level = +lvSel.value }, [5, 4, 3, 2, 1].map(l => h('option', { value: l, selected: l === +e.level }, 'N' + l)));
      const past = e.date < App.today;
      examCard.append(h('div', { class: 'examrow' + (past ? ' past' : '') },
        h('span', { class: 'chip ' + (e.date === nx.date && e.name === nx.name ? 'c-red' : past ? 'c-gray' : 'c-blue') }, e.date === nx.date && e.name === nx.name ? '다음 시험' : past ? '지남' : '예정'),
        nameBox, dateIn, lvSel, h('button', { class: 'ib sm del', title: '삭제', onclick: () => { if (list.length <= 1) { toast('시험은 하나 이상 있어야 해요.'); return; } list.splice(i, 1); App.state.exams = list; save('삭제했어요.'); drawExams(); } }, '삭제')));
    });
    examCard.append(h('p', { class: 'muted sm examnote' }, '"다음 시험"의 레벨이 목표 레벨이 되어 오늘 세트와 시험 출제 범위가 따라가요. JPT는 레벨이 없어서 목표 점수를 적고, 공부 기준 등급(550점 목표면 대략 N3)을 골라 주세요. N2 날짜는 7월 첫째 일요일 예정일이니, 공식 발표가 나면 고쳐 주세요.'),
      h('div', { class: 'row examfoot' },
        h('button', { class: 'btn ghost sm', onclick: () => { list.push({ name: 'JPT', date: addDays(App.today, 60), level: 3, score: 550 }); App.state.exams = list; save('JPT를 추가했어요. 시험 날짜를 고쳐 주세요.'); drawExams(); } }, '＋ JPT 추가'),
        h('button', { class: 'btn ghost sm', onclick: () => { list.push({ name: 'JLPT', date: addDays(App.today, 180), level: 3 }); App.state.exams = list; save('시험을 추가했어요. 이름과 날짜를 고쳐 주세요.'); drawExams(); } }, '＋ 시험 추가'),
        h('button', { class: 'btn sm', onclick: () => { App.state.exams = list; App.dayDoc = null; save(); drawExams(); } }, '저장')));
  };
  drawExams();

  // 4. 매일 아침 자동 문제
  const ag = Object.assign({ on: true, hour: 7 }, App.state.autoGen || {});
  const onIn = h('input', { type: 'checkbox', id: 'agOn', checked: ag.on });
  const hourSel = h('select', { id: 'agHour' }, Array.from({ length: 24 }, (_, i) => h('option', { value: i, selected: i === +ag.hour }, `${i < 12 ? '오전' : '오후'} ${i % 12 || 12}시`)));
  const lr = ag.lastResult;
  const lastLine = lr ? (lr.ok ? (lr.n ? `${md(lr.date)} ${lr.at}에 문제 ${lr.n}개를 만들었어요` : `${md(lr.date)} ${lr.at} · ${lr.msg || '건너뜀'}`) : `${md(lr.date)} ${lr.at} 실패 · ${lr.msg || ''}`) : '아직 자동으로 만든 기록이 없어요. Supabase 예약 실행(Cron) 설정 후 다음 날부터 기록돼요.';
  const nowBtn = h('button', { class: 'btn ghost sm', onclick: async () => {
    const done = busy(nowBtn, '만드는 중…');
    try {
      const ids = [...new Set(dueItems(5).filter(inScope).concat((App.lessons[0] ? (App.lessons[0].grammarIds || []).concat(App.lessons[0].vocabIds || []) : []).slice(0, 8), pickStudyIds(studyLevel(), 10)))].slice(0, 18);
      const b = await generateQuestions({ ids, level: studyLevel(), source: 'daily', title: '바로 만든 문제' });
      toast(`문제 ${b.qs.length}개를 만들었어요.`);
    } catch (e) { toast(aiErrorText(e), 'err'); } finally { done(); }
  } }, '지금 한 번 만들기');
  right.append(card('매일 아침 자동 문제', '',
    h('p', { class: 'muted sm' }, '정한 시각에 최근 수업·복습·오답·약한 영역을 바탕으로 15~20문항을 미리 만들어 둬요. 안 푼 문제가 40개 넘게 쌓여 있으면 그날은 건너뛰어요. 오늘의 뉴스는 건너뛰는 날에도 이 시각에 매일 만들어요.'),
    h('div', { class: 'row wrap' }, h('label', {}, onIn, ' 자동으로 만들기'), h('label', {}, '시각 ', hourSel)),
    h('div', { class: 'kv' }, h('span', {}, '최근 실행'), h('b', { class: lr && !lr.ok ? 'red' : '' }, lastLine)),
    h('div', { class: 'row end' }, nowBtn, h('button', { class: 'btn sm', onclick: () => { App.state.autoGen = Object.assign({}, App.state.autoGen || {}, { on: onIn.checked, hour: +hourSel.value }); save(onIn.checked ? `매일 ${hourSel.selectedOptions[0].textContent}에 문제를 만들어요.` : '자동 만들기를 껐어요.'); } }, '저장'))));

  // 5. AI 연결 테스트
  const out = h('div', { class: 'aitest' });
  const tbtn = h('button', { class: 'btn sm', onclick: async () => {
    out.innerHTML = ''; const done = busy(tbtn, '확인 중…');
    const line = (ok, label, detail) => { out.append(h('div', { class: 'kv' }, h('span', {}, (ok ? '✅ ' : '❌ ') + label), h('b', { class: ok ? '' : 'red' }, detail || ''))); if (ok) fallbackNote(); };
    // 기본 모델 대신 다른 모델이 응답했으면 알려줘요 (모델 이름이 바뀌었거나 없어졌을 수 있어요)
    const fallbackNote = () => {
      const a = App.lastAI; if (!a?.primary || !a.model || a.model === a.primary) return;
      out.append(h('div', { class: 'note warn sm' }, `기본 모델 ${a.primary} 대신 ${a.model}가 응답했어요.`, a.skipped?.length ? h('div', { class: 'muted sm' }, a.skipped.join(' / ')) : null,
        h('div', { class: 'sm' }, /404|not found|model/i.test((a.skipped || []).join(' ')) ? '기본 모델이 없어진 것 같아요. Claude에게 "AI 모델 이름 바꿔줘"라고 요청하세요.' : '잠깐 붐벼서 그럴 수 있어요. 며칠 계속 이러면 모델을 바꿀 때예요.')));
    };
    try {
      if (!App.sample) { line(false, '연결 설정', 'Supabase 연결 없음'); return; }
      // 0) AI 함수 자체 확인
      const hz = await App.sample.health().catch(e => ({ ok: false, message: String(e?.message || e) }));
      if (hz.ok && hz.version) line(true, 'AI 함수', `최신 버전 (${hz.version})` + (hz.key ? '' : ' · 키 없음!'));
      else if (hz.code === 'invalid_request' || hz.status === 400 || hz.status === 405) line(false, 'AI 함수', '예전 버전이에요. 설치 안내서 4단계대로 ai 함수를 다시 배포해 주세요.');
      else if (!hz.status) line(false, 'AI 함수', '연결 자체가 안 돼요 (인터넷 또는 Supabase 일시정지 확인) · ' + (hz.message || '').slice(0, 60));
      else line(false, 'AI 함수', `HTTP ${hz.status} ${(hz.message || '').slice(0, 80)}`);
      let t0 = Date.now();
      try { const r = await App.sample.json('JSON만 답하세요: {"ok":true,"hello":"こんにちは"}', { modelTier: 'quick', cache: false }); line(!!r, '빠른 모델', [App.lastAI?.model, ((Date.now() - t0) / 1000).toFixed(1) + '초'].filter(Boolean).join(' · ')); }
      catch (e) { line(false, '빠른 모델', errDetail(e)); showRaw(e); return; }
      t0 = Date.now();
      try { const r = await App.sample.json('JSON만 답하세요: {"ok":true}', { modelTier: 'vision', cache: false }); line(!!r, '사진 읽기 모델', [App.lastAI?.model, ((Date.now() - t0) / 1000).toFixed(1) + '초'].filter(Boolean).join(' · ')); }
      catch (e) { line(false, '사진 읽기 모델', errDetail(e)); }
      t0 = Date.now();
      try {
        const arr = await App.sample.json(`JLPT N5 문법 문제 2개를 만드세요.\n${Q_SPEC}`, { modelTier: 'default', async: true, kind: 'test' });
        const qs = validateQs(arr, null);
        line(qs.length > 0, '문제 만들기 (맡겨 두기 방식)', [App.lastAI?.model, ((Date.now() - t0) / 1000).toFixed(1) + '초', `문제 ${qs.length}개 읽음`].filter(Boolean).join(' · '));
        if (!qs.length) showRaw({ text: App.lastAI?.text });
      } catch (e) { line(false, '문제 만들기 모델', errDetail(e)); showRaw(e); }
    } finally { done(); showErrLog(); }
    function errDetail(e) { return `${aiErrorText(e)} [${e?.code || '?'}${e?.status ? ' / HTTP ' + e.status : ''}]`; }
    function showErrLog() {
      const log = App.aiErrors || [];
      if (!log.length) return;
      const txt = JSON.stringify({ at: new Date().toISOString(), ua: navigator.userAgent.slice(0, 120), errors: log }, null, 1);
      out.append(h('details', { class: 'raw' }, h('summary', {}, `최근 AI 오류 ${log.length}건 (원인 찾기용)`),
        h('div', { class: 'errlog' }, log.slice().reverse().map(x => h('div', { class: 'sm' }, `${x.at} · ${x.tier || '-'} · ${x.code}${x.status ? ' / ' + x.status : ''}${x.online === false ? ' · 오프라인' : ''}${x.hidden ? ' · 화면 꺼짐' : ''} · ${x.msg}`))),
        h('button', { class: 'btn ghost sm', onclick: () => { navigator.clipboard?.writeText(txt).then(() => toast('복사했어요. Claude에게 붙여 넣어 주세요.')).catch(() => toast('복사하지 못했어요.')); } }, '📋 오류 기록 복사')));
    }
    function showRaw(e) {
      const raw = e?.text || App.lastAI?.text || e?.message || '';
      if (raw) out.append(h('details', { class: 'raw' }, h('summary', {}, 'AI 응답 원문 보기 (오류 확인용)'), h('pre', {}, String(raw).slice(0, 3000))));
    }
  } }, 'AI 연결 테스트');
  // 문제 은행 검수
  {
    const all = App.banks.flatMap(b => b.qs || []), live = all.filter(q => !q.bad), unchk = live.filter(q => !q.chk);
    const info = h('p', { class: 'muted sm' }, `문제 ${live.length}개 · 검수 안 함 ${unchk.length}개 · 뺀 문제 ${all.length - live.length}개`);
    const prog = h('div', { class: 'sm' });
    const go = h('button', { class: 'btn sm', disabled: !unchk.length, onclick: async () => {
      const done = busy(go, '검수 중…');
      try {
        const r = await checkBank({ onProgress: (d, t, f, x) => { prog.textContent = `${d} / ${t} 확인 · 고침 ${f} · 뺌 ${x}`; } });
        toast(`검수 끝: ${r.checked}개 중 ${r.fixed}개 고치고 ${r.dropped}개 뺐어요.`); nav('settings');
      } catch (e) { toast(aiErrorText(e), 'err'); done(); }
    } }, unchk.length ? `검수 안 한 문제 ${unchk.length}개 검수` : '모두 검수했어요');
    var bankBox = h('div', { class: 'subbox' }, h('h3', { class: 'mini' }, '문제 은행 검수'), h('p', { class: 'muted sm' }, 'AI가 만든 문제 중 문장이 틀어지거나 정답이 둘인 문제를 찾아 고치거나 빼요. 새로 만드는 문제는 자동으로 검수돼요.'), info, h('div', { class: 'row end' }, go), prog);
  }
  right.append(voiceCard());
  right.append(card('AI 연결', '', h('p', { class: 'muted sm' }, '문제 만들기가 안 될 때 눌러 보세요. 키·함수·모델 중 어디가 문제인지 보여줘요.'), h('div', { class: 'row end' }, tbtn), out, bankBox));

  // 6. 백업 · 로그아웃
  const impIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    const f = impIn.files[0]; impIn.value = ''; if (!f) return;
    let rows; try { const j = JSON.parse(await f.text()); rows = Array.isArray(j) ? j : j.docs; } catch { toast('백업 파일을 읽지 못했어요.', 'err'); return; }
    if (!Array.isArray(rows) || !rows.every(r => r && typeof r.path === 'string' && r.data && typeof r.data === 'object')) { toast('공부방 백업 파일이 아니에요.', 'err'); return; }
    const mm = modal(h('div', {}, h('h2', {}, '백업 불러오기'), h('p', {}, `기록 ${rows.length}개를 불러와요. 같은 항목은 백업 내용으로 덮어써요.`),
      h('div', { class: 'row end' }, h('button', { class: 'btn ghost', onclick: () => mm.close() }, '취소'), h('button', { class: 'btn', onclick: async e => { const done = busy(e.currentTarget, '불러오는 중…'); try { await App.db.importAll(rows); toast('불러왔어요. 새로고침할게요.'); setTimeout(() => location.reload(), 800); } catch { toast('불러오기에 실패했어요.', 'err'); done(); } } }, '불러오기'))));
  } });
  right.append(card('기록 백업', App.state.lastBackup ? '마지막 백업 ' + App.state.lastBackup : '',
    h('p', { class: 'muted sm' }, '모든 학습 기록을 파일 하나로 내려받거나 다시 불러와요. 한 달에 한 번 정도 받아 두세요.'),
    h('div', { class: 'row end' },
      h('button', { class: 'btn ghost sm', onclick: async e => { const done = busy(e.currentTarget, '내보내는 중…'); try { await flushSaves(); const rows = await App.db.exportAll(); const blob = new Blob([JSON.stringify({ app: 'jp-study', at: new Date().toISOString(), docs: rows })], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: `공부방-백업-${App.today}.json` }); document.body.append(a); a.click(); a.remove(); App.state.lastBackup = App.today; saveState(); } catch { toast('내보내기에 실패했어요.', 'err'); } finally { done(); } } }, '백업 내려받기'),
      h('button', { class: 'btn ghost sm', onclick: () => impIn.click() }, '백업 불러오기'), impIn,
      App.signOut ? h('button', { class: 'btn ghost sm', onclick: () => App.signOut() }, '로그아웃') : null)));
}

/* 설정 → 음성 설정: 청해 AI 음성(Gemini) / 기본 음성(이 기기) */
function voiceCard() {
  const pref = voicePrefs();
  const setPref = (k, v) => { App.state.voice = Object.assign({}, App.state.voice || {}, { [k]: v }); saveState(); flushSaves(); };
  const optBox = h('div', { class: 'vopt' });
  const drawOpt = () => {
    optBox.innerHTML = '';
    const cur = voicePrefs().mode;
    optBox.append(...[['ai', '🎧 AI 음성 (Gemini)', '실제 시험처럼 남녀가 대화해요. 한 번 만들면 저장해서 다시 써요.'], ['basic', '🔈 기본 음성', '이 기기에 들어 있는 음성. 무료, 바로 재생.']].map(([k, t, d]) =>
      h('button', { class: cur === k ? 'on' : '', onclick: () => { setPref('mode', k); drawOpt(); } }, h('b', {}, t), h('small', {}, d))));
  };
  drawOpt();
  const speed = h('select', { onchange: () => { setPref('speed', +speed.value); toast('말하기 속도를 바꿨어요. 새로 듣는 문제부터 적용돼요.'); } },
    [[5, 'N5 · 천천히 또박또박'], [4, 'N4 · 조금 천천히'], [3, 'N3 · 자연스러운 대화 속도 (기본)'], [2, 'N2 · 보통 회화 속도']].map(([k, n]) => h('option', { value: k, selected: k === pref.speed }, n)));
  const stat = h('div', { class: 'vstat' }, h('div', { class: 'muted sm' }, '사용량 불러오는 중…'));
  audioUsage().then(u => { stat.innerHTML = ''; stat.append(...[['이번 달 만든 음성', u.n + '개'], ['길이', u.sec > 0 && u.sec < 60 ? '1분 미만' : '약 ' + Math.round(u.sec / 60) + '분'], ['예상 비용', '약 $' + u.cost.toFixed(2)]].map(([a, b]) => h('div', {}, h('small', {}, a), h('b', {}, b)))); }).catch(() => { stat.innerHTML = ''; });
  const res = h('div', { class: 'muted sm' });
  const test = h('button', { class: 'btn ghost sm', onclick: async () => {
    if (!App.sample?.tts) { res.textContent = 'AI 연결이 아직 설정되지 않았어요.'; return; }
    const done = busy(test, '음성 만드는 중…');
    try {
      const r = await App.sample.tts([{ s: '女', t: 'すみません、駅までの道を教えてください。' }, { s: '男', t: 'この道をまっすぐ行って、二つ目の角を右に曲がってください。' }], { save: false, style: ttsStyle() });
      const a = new Audio('data:audio/wav;base64,' + r.audio); TTS.stop(); TTS.cur = a; a.play();
      res.textContent = `✓ 성공 · ${r.model} · 목소리 ${(r.voices || []).join(' / ')} · ${r.sec}초`;
    } catch (e) { res.textContent = (e?.code === 'billing' ? '✕ ' : '✕ ') + aiErrorText(e); }
    finally { done(); }
  } }, '▶ AI 음성 테스트');
  // 기본 음성 고르기
  const vsel = male => {
    const list = TTS.ranked(male);
    const cur = TTS.pick(male);
    const sel = h('select', { onchange: () => setPref(male ? 'm' : 'f', sel.value) }, list.length ? list.map((v, i) => h('option', { value: v.name, selected: cur && v.name === cur.name }, v.name + (i === 0 && TTS.score(v) >= 4 ? ' ★추천' : ''))) : [h('option', { value: '' }, '이 기기에 일본어 음성이 없어요')]);
    const pv = h('button', { class: 'btn ghost sm', onclick: () => TTS.speak([{ s: male ? '男' : '女', t: male ? 'この道をまっすぐ行ってください。' : 'すみません、駅はどこですか。' }]) }, '▶ 미리 듣기');
    return h('div', { class: 'vrow' }, h('span', {}, male ? '남자' : '여자'), sel, pv);
  };
  const natural = TTS.voices.some(v => TTS.score(v) >= 4);
  return card('음성 설정', '청해 · 단어 듣기', h('div', { class: 'vset' },
    h('div', { class: 'vlab' }, '① 청해 문제 음성'), optBox,
    h('div', { class: 'vlab' }, '말하기 속도 (AI 음성)'), speed,
    stat, h('div', { class: 'row end' }, test), res,
    h('div', { class: 'vlab' }, '② 기본 음성 (단어 🔈 듣기 · AI 음성이 안 될 때)'), vsel(false), vsel(true),
    h('p', { class: 'muted sm' }, natural ? '★ 자연스러운 음성을 자동으로 먼저 골라요.' : '이 브라우저에는 자연스러운 일본어 음성이 적어요. 엣지(Edge) 브라우저에서 열면 Nanami·Keita 같은 자연스러운 음성을 무료로 쓸 수 있어요.')));
}

/* 작문 문장 익힘 표시: 켜면 출제에서 빠지고, 끄면 다시 나와요 */
function setDrillDone(d, on) {
  if (on) { d.okt = Math.max(drillOk(d), DRILL_DONE); d.mk = 1; }
  else { d.okt = 0; d.ok = 0; delete d.mk; }
  d.last = App.today; markDirty('drill'); flushSaves();
}
function drillMToggle(d, after) {
  const on = drillDone(d);
  return h('span', { class: 'mtoggle' + (on ? ' on' : ''), role: 'button', title: on ? '익힘 해제 (다시 출제)' : '아는 문장 → 익힘으로 (출제에서 빼기)', onclick: e => { e.stopPropagation(); setDrillDone(d, !on); toast(on ? '익힘을 해제했어요. 다시 출제돼요.' : '익힘으로 바꿨어요. 출제에서 빠져요.'); after && after(); } }, on ? '✓ 익힘' : '익힘으로');
}

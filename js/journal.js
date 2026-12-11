/* 일본어 공부방 · 내 노트 → 공부 일지 (푼 문제 기록을 날짜·묶음·단원별로 모으고, 매주 월요일 AI 메모) */
'use strict';
// 저장: journal/<그 주 월요일> = { ws, at, auto, n, hold, summary: [...], improve: [{ tag, text, ids }] }
const JWD = '일월화수목금토';
const weekStart = (day = App.today) => { const d = new Date(day + 'T00:00:00'); const k = (d.getDay() + 6) % 7; return addDays(day, -k); };
const daysFrom = (start, n) => Array.from({ length: n }, (_, i) => addDays(start, i));
const jLabel = id => { const it = App.byId[id]; return it ? itemLabel(it) : ''; };
const dayTitle = d => { const x = new Date(d + 'T00:00:00'); return `${x.getMonth() + 1}월 ${x.getDate()}일 (${JWD[x.getDay()]})`; };

/* 기간 기록 모으기: 푼 문항·정답·항목별 맞힘/틀림·새로 익힘·그날 수업 */
function rangeStats(days) {
  const set = new Set(days), per = {}, byDay = {};
  let n = 0, o = 0; const area = {};
  for (const d of days) {
    const rows = (App.logs[d.slice(0, 7)] || {})[d] || [];
    const ds = byDay[d] = { n: 0, o: 0, ids: {}, wrong: [], gram: [], mast: [], lessons: [] };
    for (const r of rows) {
      const [a, ok, idsStr, sub] = r; if (a === 'l') continue;
      n++; ds.n++; if (ok) { o++; ds.o++; }
      const ar = area[a] = area[a] || [0, 0]; ar[1]++; if (ok) ar[0]++;
      for (const raw of String(idsStr || '').split(',').filter(Boolean)) {
        const id = App.alias?.[raw] || raw; if (!App.byId[id]) continue;
        const p = per[id] = per[id] || { o: 0, x: 0, subs: {} }; if (ok) p.o++; else { p.x++; if (sub) p.subs[sub] = (p.subs[sub] || 0) + 1; }
        const dp = ds.ids[id] = ds.ids[id] || { o: 0, x: 0 }; if (ok) dp.o++; else dp.x++;
      }
    }
    for (const [id, v] of Object.entries(ds.ids)) { if (v.x) ds.wrong.push(id); if (App.byId[id]?.t === 'g') ds.gram.push(id); }
  }
  for (const chunk of Object.values(App.prog)) for (const [id, p] of Object.entries(chunk)) if (p.s === 'm' && set.has(p.md) && App.byId[id] && !App.alias?.[id]) byDay[p.md]?.mast.push(id);
  for (const L of App.lessons || []) if (set.has(L.date)) byDay[L.date]?.lessons.push({ kind: '수업', t: [L.unit, L.note?.title].filter(Boolean).join(' · '), L });
  for (const M of App.memos || []) if (set.has(M.date)) byDay[M.date]?.lessons.push({ kind: '회화 모임', t: M.title || M.place || '메모' });
  return { days, n, o, area, per, byDay };
}
/* 묶음(단위) 정하기: 문법은 문법 지도 묶음, 단어는 학원 단원 → 레벨, 한자는 한자 */
function unitOf(id) {
  const it = App.byId[id]; if (!it) return null;
  if (it.t === 'g') { const c = (typeof GMAP !== 'undefined' && GMAP?.cats || []).find(c => c.ids.includes(id)); return c ? '문법 · ' + c.name : `문법 · N${it.l || '?'} 기타`; }
  if (it.t === 'k') return '한자';
  const L = (App.lessons || []).find(L => (L.vocabIds || []).includes(id));
  return L ? `단어 · ${L.unit || '수업'}` : `단어 · N${it.l || '기타'}`;
}
function unitRows(st) {
  const u = {};
  for (const [id, p] of Object.entries(st.per)) { const k = unitOf(id); if (!k) continue; const x = u[k] = u[k] || { name: k, o: 0, x: 0, ids: [] }; x.o += p.o; x.x += p.x; x.ids.push(id); }
  return Object.values(u).sort((a, b) => (b.o + b.x) - (a.o + a.x)).slice(0, 10);
}
/* 이 항목들로 바로 문제 풀기 */
function quizForIds(ids, title) {
  ids = [...new Set(ids)].filter(id => App.byId[id]);
  const set = new Set(ids);
  const g = shuffle(bankQuestions(q => q.area === 'g' && (q.items || []).some(id => set.has(id)))).slice(0, 8);
  const v = shuffle(ids.filter(id => App.byId[id].t !== 'g')).slice(0, 12).map(id => ruleQ(id)).filter(Boolean);
  const qs = shuffle(g.concat(v)).slice(0, 15);
  if (!qs.length) return toast('이 묶음으로 낼 문제가 아직 없어요.');
  const o = overlay(title || '복습 문제');
  runQuiz(o.body, qs, { onExit: o.close, onDone: o.close, resumeTitle: '공부 일지 · ' + (title || '복습') });
}

/* ---------- AI 주간 메모 ---------- */
async function loadWeekMemo(ws) { try { const s = await App.db.doc('journal/' + ws).get(); return s.exists ? s.data() : null; } catch { return null; } }
async function makeWeekMemo(ws, { auto = false } = {}) {
  const days = daysFrom(ws, 7).filter(d => d <= App.today);
  const st = rangeStats(days), prev = rangeStats(daysFrom(addDays(ws, -7), 7));
  const base = { ws, at: Date.now(), auto, n: st.n, until: days[days.length - 1] };
  if (st.n < 15) { const d = { ...base, hold: true }; await App.db.doc('journal/' + ws).set(d); return d; }
  if (!App.sample) throw { code: 'not_granted' };
  const pct = (o, n) => n ? Math.round(o / n * 100) : null;
  const items = Object.entries(st.per).map(([id, p]) => ({ id, label: jLabel(id), m: App.byId[id].m, t: App.byId[id].t, o: p.o, x: p.x, subs: Object.keys(p.subs).slice(0, 3) }));
  const wrong = items.filter(x => x.x).sort((a, b) => b.x - a.x).slice(0, 25);
  const units = unitRows(st).map(u => `${u.name}: 맞힘 ${u.o} / 틀림 ${u.x}`);
  const lessons = Object.values(st.byDay).flatMap(d => d.lessons.map(l => `${l.kind} ${l.t}`));
  const mastN = Object.values(st.byDay).reduce((a, d) => a + d.mast.length, 0);
  const prompt = `한국인 일본어 학습자의 한 주 학습 기록입니다. 기록에 있는 사실만 근거로 짧은 학습 메모를 한국어로 쓰세요. 추측하거나 기록에 없는 숫자를 만들지 마세요.
기간: ${days[0]} ~ ${days[days.length - 1]}
푼 문항 ${st.n}개, 정답률 ${pct(st.o, st.n)}% (지난주 ${prev.n ? pct(prev.o, prev.n) + '%, ' + prev.n + '문항' : '기록 없음'})
영역별: ${Object.entries(st.area).map(([a, [o, n]]) => `${AREA[a] || a} ${pct(o, n)}% (${n}문항)`).join(', ')}
새로 익힘: ${mastN}개
학원·회화 모임: ${lessons.join(' / ') || '없음'}
묶음별: ${units.join(' / ')}
틀린 항목(id|표기|뜻|맞힘|틀림|틀린 문제 유형): ${wrong.map(x => `${x.id}|${x.label}|${x.m}|${x.o}|${x.x}|${x.subs.join(',')}`).join(' ; ')}
JSON만 출력: {"summary":["이번 주에 무엇을 집중했는지와 정답률 변화 1문장","잘 된 점 또는 반복된 실수 1문장","가장 신경 쓸 점 1문장"],"improve":[{"tag":"접속|구별|의미|단어|한자|읽기 중 하나","text":"무엇이 부족한지 구체적으로 한 줄 (예: な형용사·명사 뒤 なので 접속)","ids":["위 목록의 id만"]}]}
improve는 틀린 기록이 있는 것만 최대 3개. ids는 반드시 위 틀린 항목 목록에 있는 id만 쓰세요.`;
  const out = await aiJSON(prompt, { modelTier: 'default' });
  const valid = new Set(items.map(x => x.id));
  const d = { ...base, summary: (out?.summary || []).filter(x => typeof x === 'string').slice(0, 3), improve: (out?.improve || []).map(x => ({ tag: String(x.tag || '').slice(0, 6), text: String(x.text || ''), ids: (x.ids || []).filter(id => valid.has(id)) })).filter(x => x.text).slice(0, 3) };
  await App.db.doc('journal/' + ws).set(d);
  return d;
}
/* 매주 월요일(또는 그 주 처음 열 때) 지난주 메모를 한 번 만들어요 */
async function autoWeekMemo() {
  if (!App.db || !App.sample) return;
  const lastWs = addDays(weekStart(), -7);
  if (App.state.jmemo === lastWs) return;
  const cur = await loadWeekMemo(lastWs);
  if (cur && cur.until >= addDays(lastWs, 6)) { App.state.jmemo = lastWs; saveState(); return; }
  try { await makeWeekMemo(lastWs, { auto: true }); App.state.jmemo = lastWs; saveState(); } catch { }
}

/* ---------- 화면 ---------- */
/* 주간 메모 → 마인드맵: 숫자·항목은 기록에서, 문장은 AI 메모에서 */
function memoTree(d) {
  const days = daysFrom(d.ws, 7).filter(x => x <= (d.until || App.today));
  const st = rangeStats(days), prev = rangeStats(daysFrom(addDays(d.ws, -7), 7));
  const pct = (o, n) => n ? Math.round(o / n * 100) : 0;
  const itemLeaf = (id, cls) => { const it = App.byId[id]; if (!it) return null; return { t: itemLabel(it), sub: it.t === 'v' ? it.r : String(it.m || '').split(/[,·(;]/)[0].trim(), lang: 'ja', cls, title: it.m, on: () => it.t === 'k' ? kanjiDetail(it) : itemDetail(it) }; };
  const area = Object.entries(AREA_UI).filter(([a]) => st.area[a]?.[1]).map(([a, name]) => { const [o, n] = st.area[a], p = pct(o, n); return { html: `${mmEsc(name)} ${mmBar(o, 0, n - o)} <small>${p}% · ${n}문항</small>`, cls: n >= 5 && p < 60 ? 'weak' : '' }; });
  const mast = [...new Set(Object.values(st.byDay).flatMap(x => x.mast))];
  const lessons = Object.values(st.byDay).flatMap(x => x.lessons);
  const imp = (d.improve || []).map(x => ({ cls: 'txt', html: `<b>${mmEsc(x.tag)}</b>&nbsp;${mmEsc(x.text)}` + (x.ids.length ? ' <span class="mm-go" data-act="quiz">문제 풀기</span>' : ''), act: () => quizForIds(x.ids, x.text),
    kids: x.ids.slice(0, 5).map(id => itemLeaf(id, status(id) === 'm' ? 'st-m' : 'weak')).filter(Boolean) }));
  const wk = area.find(a => a.cls === 'weak');
  return { t: `${md(d.ws)} ~ ${md(d.until || addDays(d.ws, 6))} 학습 메모`, sub: `${st.n}문항 · 정답률 ${pct(st.o, st.n)}%` + (prev.n ? ` (지난주 ${pct(prev.o, prev.n)}%)` : ''), kids: [
    { t: '이번 주', mt: '이번 주 요약', msub: `${d.summary.length}줄`, open: true, kids: d.summary.map(s => ({ t: s, cls: 'txt' })) },
    { t: '영역별', mt: '영역별 정답률', msub: wk ? '약한 영역 있음' : `${area.length}개 영역`, kids: area },
    { t: '새로 익힘', mt: '새로 익힘', msub: `${mast.length}개`, kids: mast.length ? mast.slice(0, 6).map(id => itemLeaf(id, 'st-m')).filter(Boolean).concat(mast.length > 6 ? [{ t: `… ${mast.length - 6}개 더` }] : []) : [{ t: '이 주에는 없어요' }] },
    { t: '개선할 점', mt: '개선할 점', msub: `${imp.length}개`, open: true, kids: imp.length ? imp : [{ t: '틀린 기록이 적어서 없어요' }] },
    { t: '학원·모임', mt: '학원·회화 모임', msub: `${lessons.length}번`, kids: lessons.length ? lessons.slice(0, 4).map(l => ({ t: `${l.kind} · ${l.t}`, cls: 'txt', on: l.L && typeof showLesson === 'function' ? () => showLesson(l.L) : null })) : [{ t: '기록 없음' }] },
  ] };
}
function memoCard(ws, label, allowMake) {
  const box = h('section', { class: 'card jcard jai' }, h('div', { class: 'muted sm' }, '메모 불러오는 중…'));
  const draw = d => {
    box.innerHTML = '';
    const head = h('h2', {}, `${label} 학습 메모 `, h('span', { class: 'aitag' }, 'AI 정리'), h('span', {}, d ? (d.hold ? `기록 ${d.n}문항` : `${md(d.ws)}~${md(d.until)} 기록 ${d.n}문항 기준 · ${md(ymd(new Date(d.at)))} 작성`) : ''));
    box.append(head);
    if (!d) box.append(h('p', { class: 'muted' }, allowMake ? '이번 주 메모는 다음 주 월요일에 자동으로 만들어져요. 지금까지 기록으로 미리 볼 수도 있어요.' : '이 주의 메모가 아직 없어요.'));
    else if (d.hold) box.append(h('p', { class: 'muted' }, `이 기간에 푼 문제가 ${d.n}개뿐이라 메모를 쓰지 않았어요 (평가 보류). 15문항 이상 쌓이면 정리할 수 있어요.`));
    else {
      const view = studyPrefs.memoView || 'mm';
      box.append(mmViewBar(view, [['mm', '마인드맵'], ['text', '글로 보기']], k => { studyPrefs.memoView = k; savePrefs(); draw(d); }, view === 'mm' ? 'weak' : false));
      if (view === 'mm') box.append(mindView(memoTree(d)), h('div', { class: 'mm-note' }, '숫자·항목은 이 사이트 풀이 기록에서 바로 가져오고, AI는 요약 문장과 개선할 점만 써요. 빨간 칸을 누르면 설명을, "문제 풀기"를 누르면 그 항목만 다시 풀어요.'));
      else {
        box.append(h('ul', { class: 'jsum' }, d.summary.map(s => h('li', {}, s))));
        if (d.improve?.length) box.append(h('div', { class: 'jlab' }, '개선할 점'), h('div', { class: 'jimp' }, d.improve.map(x => h('div', {}, h('b', {}, x.tag), h('span', {}, x.text),
          x.ids.length ? h('button', { class: 'btn sm', onclick: () => quizForIds(x.ids, x.text) }, `문제 풀기`) : null))));
      }
    }
    box.append(h('div', { class: 'jnote' }, h('span', {}, 'AI가 이 사이트의 풀이 기록(푼 문제·틀린 문제·익힘 변화·수업 기록)만 보고 쓴 메모예요.'),
      App.sample ? h('button', { class: 'btn ghost sm', onclick: async e => { const done = busy(e.currentTarget, '정리하는 중…'); try { draw(await makeWeekMemo(ws)); } catch (err) { toast(aiErrorText(err), 'err'); done(); } } }, d ? '다시 만들기' : '지금 만들기') : null));
  };
  loadWeekMemo(ws).then(draw);
  return box;
}
function daysCard(days) {
  const st = rangeStats(days);
  const chips = (ids, cls, max = 4) => { ids = [...new Set(ids)]; return h('div', { class: 'jchips' }, ids.slice(0, max).map(id => h('button', { class: 'jc ' + cls, lang: 'ja', title: App.byId[id]?.m || '', onclick: () => { const it = App.byId[id]; it.t === 'k' ? kanjiDetail(it) : itemDetail(it); } }, jLabel(id))), ids.length > max ? h('span', { class: 'jc more' }, `+${ids.length - max}`) : null); };
  return h('section', { class: 'card jcard' }, h('h2', {}, '최근 3일', h('span', {}, '날마다 공부한 것')),
    h('div', { class: 'jdays' }, [...days].reverse().map(d => { const x = st.byDay[d];
      return h('div', { class: 'jday' }, h('div', { class: 'jd' }, h('b', {}, dayTitle(d)), h('span', {}, d === App.today ? '오늘' : '')),
        x.lessons.length ? h('div', { class: 'jles' }, x.lessons.map(l => h('button', { onclick: () => l.L && showLesson(l.L) }, h('b', {}, l.kind), ' ', l.t))) : null,
        x.n ? h('div', { class: 'jkpi' }, h('span', {}, h('b', {}, x.n), '문항'), h('span', {}, h('b', {}, Math.round(x.o / x.n * 100) + '%'), '정답'), h('span', {}, h('b', {}, '+' + x.mast.length), '익힘'))
          : h('div', { class: 'muted sm' }, x.lessons.length ? '푼 문제는 없어요.' : '공부 기록이 없어요.'),
        x.gram.length ? [h('div', { class: 'jlab' }, '문제로 푼 문법'), chips(x.gram, '')] : null,
        x.wrong.length ? [h('div', { class: 'jlab' }, '틀린 것'), chips(x.wrong, 'w')] : null,
        x.mast.length ? [h('div', { class: 'jlab' }, '새로 익힘'), chips(x.mast, 'm')] : null,
        x.wrong.length ? h('button', { class: 'btn ghost sm jre', onclick: () => quizForIds(x.wrong, dayTitle(d) + ' 틀린 것') }, '틀린 것 다시 풀기') : null);
    })));
}
function unitsCard(weeks) {
  // weeks: [[label, days], ...] → 카드 안에서 이번 주 / 지난 주 바꿔 보기
  let wi = 0, open = false;
  const LIM = 6, grid = h('div', { class: 'jtiles' }), seg = h('div', { class: 'jmini' });
  const draw = () => {
    seg.innerHTML = ''; seg.append(...weeks.map(([l], k) => h('button', { class: k === wi ? 'on' : '', onclick: () => { wi = k; open = false; draw(); } }, l)));
    const rows = unitRows(rangeStats(weeks[wi][1])).map(u => ({ ...u, t: u.o + u.x, p: u.o / Math.max(1, u.o + u.x) })).sort((a, b) => a.p - b.p || b.t - a.t);
    grid.innerHTML = '';
    if (!rows.length) { grid.append(h('div', { class: 'muted' }, '이 기간에 푼 문제가 없어요.')); return; }
    (open ? rows : rows.slice(0, LIM)).forEach(u => { const pc = Math.round(u.p * 100), low = u.p < 0.7;
      grid.append(h('button', { class: 'jtile' + (low ? ' low' : ''), title: `맞힘 ${u.o} · 틀림 ${u.x} · 눌러서 다시 풀기`, onclick: () => quizForIds(u.ids, u.name) },
        h('div', { class: 'jt1' }, h('span', { class: 'n' }, u.name), h('b', {}, pc + '%')),
        h('div', { class: 'jmb' }, h('i', { style: `width:${pc}%` })),
        h('div', { class: 'jt2' }, h('span', {}, `${u.o}/${u.t} 맞힘`), u.x ? h('span', { class: 'x' }, `틀림 ${u.x}`) : h('span', {}, '다 맞힘'), h('span', { class: 'go' }, '다시 풀기 ›')))); });
    if (rows.length > LIM) grid.append(h('button', { class: 'jmore', onclick: () => { open = !open; draw(); } }, open ? '접기' : `나머지 ${rows.length - LIM}개 더 보기`));
  };
  draw();
  return h('section', { class: 'card jcard' }, h('h2', {}, '묶음별 정리', h('span', {}, '정답률 낮은 묶음부터 · 누르면 다시 풀기')), seg, grid);
}
function lessonsCard() {
  const Ls = [...(App.lessons || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 30);
  const acc = {}; for (const m of Object.values(App.logs)) for (const rows of Object.values(m)) for (const r of rows) for (const raw of String(r[2] || '').split(',')) { const id = App.alias?.[raw] || raw; const a = acc[id] = acc[id] || [0, 0]; a[1]++; if (r[1]) a[0]++; }
  const LIM = 6; let open = false;
  const grid = h('div', { class: 'jtiles three' });
  const draw = () => { grid.innerHTML = '';
    (open ? Ls : Ls.slice(0, LIM)).forEach(L => { const ids = [...(L.grammarIds || []), ...(L.vocabIds || [])].filter(id => App.byId[id]);
      const c = { m: 0, l: 0, n: 0 }; let o = 0, t = 0; for (const id of ids) { const st = status(id); c[st === 'a' ? 'l' : st]++; const a = acc[id]; if (a) { o += a[0]; t += a[1]; } }
      const pm = ids.length ? Math.round(c.m / ids.length * 100) : 0;
      grid.append(h('div', { class: 'jtile les' },
        h('div', { class: 'jt1' }, h('span', { class: 'n' }, L.unit || '수업'), h('b', { title: '이 단원 단어·문법 중 익힘 비율' }, pm + '%')),
        h('div', { class: 'jsub', lang: 'ja', title: L.note?.title || '' }, `${md(L.date)} · ${L.note?.title || ''}`),
        h('div', { class: 'jmb two' }, h('i', { class: 'm', style: `width:${pm}%` }), h('i', { class: 'l', style: `width:${ids.length ? c.l / ids.length * 100 : 0}%` })),
        h('div', { class: 'jt2' }, h('span', {}, `익힘 ${c.m}/${ids.length}`), t ? h('span', {}, `정답 ${Math.round(o / t * 100)}%`) : h('span', {}, '아직 안 품'),
          h('button', { class: 'lnk', onclick: () => showLesson(L) }, '노트'), h('button', { class: 'lnk', onclick: () => quizForIds(ids, L.unit || '수업') }, '문제 ›')))); });
    if (Ls.length > LIM) grid.append(h('button', { class: 'jmore', onclick: () => { open = !open; draw(); } }, open ? '접기' : `나머지 ${Ls.length - LIM}개 단원 더 보기`)); };
  draw();
  return h('section', { class: 'card jcard' }, h('h2', {}, '학원 단원별', h('span', {}, '최근 수업부터 · 막대: 익힘 / 학습 중')), Ls.length ? grid : h('div', { class: 'muted' }, '수업 기록이 아직 없어요.'));
}
async function renderJournal(v) {
  v.append(pageHead('공부 일지', '무엇을 공부하고 무엇을 틀렸는지 자동으로 모아요. 매주 월요일에 지난주 메모가 만들어져요.'));
  try { await loadGmap(); } catch { }
  const phone = window.matchMedia('(max-width:900px)').matches;
  const ws = weekStart(), lastWs = addDays(ws, -7);
  const weeks = [[`이번 주 (${md(ws)}~)`, daysFrom(ws, 7).filter(d => d <= App.today)], [`지난 주 (${md(lastWs)}~${md(addDays(lastWs, 6))})`, daysFrom(lastWs, 7)]];
  const recent = daysFrom(addDays(App.today, -2), 3);
  const news = () => typeof newsHistoryCard === 'function' ? newsHistoryCard() : null;
  if (!phone) { // PC: 탭 없이 한 화면 (메모 → 최근 3일 → 묶음·뉴스 → 학원 단원)
    v.append(h('div', { class: 'jbody' }, memoCard(lastWs, '지난주', false), daysCard(recent), h('div', { class: 'jsplit' }, unitsCard(weeks), news()), lessonsCard()));
    return;
  }
  const tabs = [['memo', '지난주 메모'], ['days', '최근 3일'], ['unit', '묶음별'], ['les', '학원 단원'], ['news', '뉴스']];
  const pf = studyPrefs.journal = studyPrefs.journal || {};
  let cur = tabs.some(t => t[0] === pf.tab) ? pf.tab : 'memo';
  const seg = h('div', { class: 'jseg' }), body = h('div', { class: 'jbody' });
  v.append(seg, body);
  const draw = () => {
    seg.innerHTML = ''; seg.append(...tabs.map(([k, n]) => h('button', { class: k === cur ? 'on' : '', onclick: () => { cur = k; pf.tab = k; savePrefs(); draw(); } }, n)));
    body.innerHTML = '';
    body.append(({ memo: () => memoCard(lastWs, '지난주', false), days: () => daysCard(recent), unit: () => unitsCard(weeks), les: () => lessonsCard(), news })[cur]());
  };
  draw();
}

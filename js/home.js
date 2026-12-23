/* 일본어 공부방 · 홈: ① 지금 부족한 것 ② 지금 할 것 ③ 이어서 넓히기 ④ 진행 현황 (통계는 분석 메뉴로) */
'use strict';
const WEAK_DAYS = 21;      // 이 기간의 풀이 기록만 봐요
const WEAK_RECENT = 6;     // 항목·유형마다 최근 6번까지만 (다시 맞히면 약점이 풀리게)
const WEAK_MIN = 4;        // 같은 유형을 4번 이상 풀었을 때만 판단
const WEAK_ACC = 0.6;      // 정답률 60% 미만이면 약점

/* 풀이 기록 → 항목·유형별 최근 결과 */
function skillHistory(days = WEAK_DAYS) {
  const from = addDays(App.today, -days + 1), hist = {}; let total = 0;
  const months = Object.keys(App.logs).sort();
  for (const m of months) for (const d of Object.keys(App.logs[m]).sort()) {
    if (d < from) continue;
    for (const r of App.logs[m][d]) {
      const [area, ok, idsStr, sub, sk] = r; if (area === 'l') continue;
      total++;
      const skill = sk || skillFromSub(sub, area);
      for (const raw of String(idsStr || '').split(',').filter(Boolean)) {
        const id = App.alias?.[raw] || raw; if (!App.byId[id]) continue;
        const e = hist[id] = hist[id] || {}; (e[skill] = e[skill] || []).push({ ok: !!ok, d });
      }
    }
  }
  return { hist, total };
}
const recentOf = arr => arr.slice(-WEAK_RECENT);
const accOf = arr => { const a = recentOf(arr); return { o: a.filter(x => x.ok).length, n: a.length }; };
const gmapCatOf = id => (typeof GMAP !== 'undefined' && GMAP?.cats || []).find(c => c.ids.includes(id)) || null;
const confusablesOf = id => [...new Set((App.G?.grammar || []).filter(g => g.ids.includes(id)).flatMap(g => g.ids).concat((App.focus?.groups || []).filter(g => g.includes(id)).flat()))].filter(x => x !== id && App.byId[x]);

/* 약점 찾기: 실제 풀이 기록에서 '어떤 유형'이 약한지까지 (근거가 부족하면 카드를 만들지 않아요) */
function findWeaknesses(max = 3) {
  const { hist, total } = skillHistory();
  const cards = [];
  // ① 문법: 항목마다 유형별로
  for (const [id, sk] of Object.entries(hist)) {
    const it = App.byId[id]; if (!it || it.t !== 'g' || !inScope(id)) continue;
    const accs = Object.fromEntries(Object.entries(sk).map(([k, v]) => [k, accOf(v)]));
    const weak = Object.entries(accs).filter(([, a]) => a.n >= WEAK_MIN && a.o / a.n < WEAK_ACC).sort((x, y) => x[1].o / x[1].n - y[1].o / y[1].n);
    if (!weak.length) continue;
    const [skill, a] = weak[0], mean = accs.mean;
    const conf = confusablesOf(id).slice(0, 3);
    let why;
    if (skill === 'form') why = mean && mean.n >= 2 && mean.o / mean.n >= 0.8 ? `뜻은 이해했어요(의미 ${mean.o}/${mean.n}). 문장 빈칸에 알맞은 형태를 고르는 문제에서 자주 틀려요.` : `문장 빈칸에 알맞은 형태를 고르는 문제에서 자주 틀려요. 앞에 오는 말과 붙는 방법을 다시 확인해 보세요.`;
    else if (skill === 'order') why = `문장 순서를 맞추는 문제에서 자주 틀려요. 이 문형 앞뒤에 어떤 말이 오는지 확인해 보세요.`;
    else if (skill === 'cmp') why = conf.length ? `비슷한 표현(${conf.map(x => itemLabel(App.byId[x])).join(' · ')})과 함께 나온 문제에서 바꿔 골라요.` : `비슷한 표현과 함께 나온 문제에서 바꿔 골라요.`;
    else if (skill === 'mean') why = `뜻을 고르는 문제에서 자주 틀려요.`;
    else why = `문맥 속에서 쓰임을 고르는 문제에서 자주 틀려요.`;
    const tip = (gmapCatOf(id)?.cmp || []).find(r => r.p.includes(String(it.p).replace(/[〜～\s]|\(.*?\)/g, '').slice(0, 3)))?.feel;
    cards.push({ kind: 'g', id, ids: [id], title: it.p, skill, why, tip, ev: Object.entries(accs).filter(([, x]) => x.n), score: (1 - a.o / a.n) * Math.min(a.n, 6), conf });
  }
  // ② 단어·한자: 유형별로 모아서 (읽기·표기·의미)
  for (const [skill, label] of [['read', '단어 읽기'], ['write', '한자 표기'], ['mean', '단어 뜻']]) {
    const rows = []; let o = 0, n = 0;
    for (const [id, sk] of Object.entries(hist)) { const it = App.byId[id]; if (!it || it.t === 'g' || !sk[skill] || !inScope(id)) continue; const a = accOf(sk[skill]); o += a.o; n += a.n; const last = sk[skill][sk[skill].length - 1]; if (last && !last.ok) rows.push([id, a]); } // 마지막에 맞힌 단어는 이미 고친 거라 빼요
    if (n < 8 || o / n >= 0.7 || !rows.length) continue;
    const wrong = rows.sort((x, y) => (y[1].n - y[1].o) - (x[1].n - x[1].o)).map(r => r[0]);
    const other = skill === 'read' ? 'mean' : 'read';
    let oo = 0, on = 0; for (const sk of Object.values(hist)) if (sk[other]) { const a = accOf(sk[other]); oo += a.o; on += a.n; }
    const ex = wrong.slice(0, 4).map(id => itemLabel(App.byId[id])).join(', ');
    const why = skill === 'read' ? `${on >= 5 && oo / on >= 0.8 ? `뜻은 대부분 맞히지만(${oo}/${on}) ` : ''}읽는 법을 자주 틀려요. 예: ${ex}`
      : skill === 'write' ? `히라가나를 보고 한자를 고르는 문제에서 자주 틀려요. 예: ${ex}` : `뜻을 헷갈리는 단어가 많아요. 예: ${ex}`;
    cards.push({ kind: 'v', id: null, ids: wrong.slice(0, 12), title: label, skill, why, ev: [[skill, { o, n }]].concat(on ? [[other, { o: oo, n: on }]] : []), score: (1 - o / n) * 6 });
  }
  cards.sort((a, b) => b.score - a.score);
  return { cards: cards.slice(0, max), total };
}
/* 약점 카드 → 그 유형으로, 다른 문장으로 다시 확인 */
function weakQuiz(c) {
  let qs = [];
  if (c.kind === 'g') {
    const set = new Set(c.ids.concat(c.skill === 'cmp' ? c.conf : []));
    const pool = bankQuestions(q => q.area === 'g' && (q.items || []).some(id => set.has(id)), { scope: true });
    const same = pool.filter(q => skillOf(q) === c.skill), rest = pool.filter(q => skillOf(q) !== c.skill);
    const sc = q => (q.seen ? 0 : 50) + Math.random() * 10; // 안 본 문장 먼저 (같은 문제 외우기 방지)
    qs = same.sort((a, b) => sc(b) - sc(a)).slice(0, 5).concat(rest.sort((a, b) => sc(b) - sc(a)).slice(0, Math.max(0, 5 - same.length)));
    for (const id of c.ids) { const g = App.byId[id]; const oq = g && typeof orderQuestion === 'function' ? orderQuestion('weak', g) : null; if (oq && qs.length < 6) { delete oq.gg; qs.push(oq); } }
  } else {
    const mode = { read: 'read', write: 'write', mean: 'mean' }[c.skill];
    qs = c.ids.map(id => (typeof vocabQuestion === 'function' ? vocabQuestion(id, mode) : null)).filter(Boolean).map(q => q.choices ? q : finishRule(q)).filter(Boolean).slice(0, 10);
  }
  if (c.kind === 'g' && qs.length < 4) { // 문제 은행이 모자라면: 비교 묶음 문제 → 뜻 문제
    for (const gg of (App.G?.grammar || []).filter(g => g.ids.some(id => c.ids.includes(id)))) { try { qs.push(...grammarGroupQuestions(gg)); } catch { } if (qs.length >= 6) break; }
    for (const id of c.ids) { const q = vocabQuestion(id); if (q) qs.push(q.choices ? q : finishRule(q)); }
  }
  qs = qs.filter(Boolean).slice(0, 8);
  if (!qs.length) return toast('이 약점으로 낼 문제가 아직 없어요. 내일 아침 새 문제에 반영돼요.');
  const o = overlay('약점 보강 · ' + c.title);
  runQuiz(o.body, shuffle(qs), { onExit: () => { o.close(); nav('today'); }, onDone: () => { o.close(); nav('today'); }, doneText: '홈으로', resumeTitle: '약점 보강 · ' + c.title });
}

/* ---------- 홈 화면 ---------- */
async function renderToday(v) {
  const dd = daysBetween(App.today, examDate());
  const d = new Date(), wd = '일월화수목금토'[d.getDay()];
  const greet = h('span', {}, '오늘의 공부');
  v.append(h('div', { class: 'thead' },
    h('div', { class: 'hhead' }, h('h1', {}, `${d.getMonth() + 1}월 ${d.getDate()}일 ${wd}요일`), greet),
    h('div', { class: 'tdday' }, h('b', {}, dd > 0 ? `D-${dd}` : dd === 0 ? 'D-DAY' : '완료'), h('span', {}, nextExam().name + (nextExam().score ? ` ${nextExam().score}점` : '')))));
  const lr = App.state.autoGen?.lastResult;
  if (lr && lr.date === App.today && !lr.ok) v.append(h('div', { class: 'note warn' }, `오늘 아침 자동 문제 만들기에 실패했어요 (${lr.msg || ''}). 설정에서 "지금 한 번 만들기"를 눌러 보세요.`));
  v.append(resumeBanner());
  try { await loadGmap(); } catch { }
  const W = findWeaknesses(3);
  const secHead = (no, title, right) => h('div', { class: 'hsh' }, h('span', { class: 'hno' }, String(no)), h('h2', {}, title), right ? h('span', { class: 'r' }, right) : null);
  // ① 지금 부족한 것
  const weakSec = h('section', { class: 'hsec' });
  if (W.cards.length) {
    weakSec.append(secHead(1, '지금 가장 부족한 것', `최근 ${WEAK_DAYS}일 풀이 기록 · 유형별 최근 ${WEAK_RECENT}번 기준`),
      h('div', { class: 'hweak' }, W.cards.map(c => h('div', { class: 'hwc' },
        h('div', { class: 'hwt' }, h('b', { lang: 'ja' }, c.title), h('span', { class: 'hty' }, SKILL[c.skill] || c.skill)),
        h('div', { class: 'hwhy' }, c.why), c.tip ? h('div', { class: 'hwtip' }, '포인트: ', c.tip) : null,
        h('div', { class: 'hev' }, c.ev.slice(0, 3).map(([k, a]) => h('div', {}, h('span', { class: 'k' }, SKILL[k] || k), h('div', { class: 'bar' }, h('i', { style: `width:${a.o / a.n * 100}%;background:${a.o / a.n < WEAK_ACC ? 'var(--red)' : 'var(--nv)'}` })), h('span', {}, `${a.o}/${a.n}`)))),
        h('div', { class: 'hacts' }, h('button', { class: 'btn sm', onclick: () => weakQuiz(c) }, '다른 문장으로 다시 풀기'),
          c.kind === 'g' ? h('button', { class: 'btn ghost sm', onclick: () => itemDetail(App.byId[c.id]) }, '설명 보기') : h('button', { class: 'btn ghost sm', onclick: () => { const o = overlay(c.title + ' · 틀린 단어'); flashcards(o.body, c.ids, { onExit: o.close, onDone: o.close }); } }, '틀린 단어 카드'),
          c.kind === 'g' && gmapCatOf(c.id) ? h('button', { class: 'btn ghost sm', onclick: () => openGmap(gmapCatOf(c.id).id) }, '비교표') : null)))));
  } else {
    weakSec.append(secHead(1, '지금 가장 부족한 것', ''), h('div', { class: 'hhold' }, h('b', {}, '약점 분석 · 평가 보류'), h('span', {}, `최근 ${WEAK_DAYS}일 ${W.total}문항 기록으로는 아직 약점을 판단하지 않았어요. 같은 유형 문제를 ${WEAK_MIN}번 이상 풀면 여기에 '무엇이 부족한지'가 나와요.`)));
  }
  // ② 지금 할 것
  const nowSec = h('section', { class: 'hsec' }, secHead(2, '지금 할 것', ''), h('div', { class: 'muted' }, '불러오는 중…'));
  const extSec = h('section', { class: 'hsec' });
  const progSec = h('section', { class: 'hprog' });
  if (W.cards.length) v.append(weakSec, nowSec); else v.append(nowSec, weakSec);
  v.append(extSec, progSec);

  const day = await getDay();
  const sec = day.sec;
  const kgG = sec.kanji?.gid && findGroup('k', sec.kanji.gid), ggG = sec.gram?.gid && findGroup('g', sec.gram.gid);
  const rows = [
    ['review', `복습 단어 ${sec.review.ids.length}개`, reviewDesc(sec.review, day.due), Math.max(4, sec.review.ids.length * 0.6 | 0)],
    ['lesson', (sec.lesson.refs.length || sec.lesson.lessonIds.length) ? `학원 문항 ${sec.lesson.refs.length || Math.min(6, sec.lesson.lessonIds.length)}개` : '학원 문항', App.lessons[0] ? (App.lessons[0].unit || '') + ' · ' + (App.lessons[0].note?.title || '') : '수업 기록 후 생겨요', 7],
    sec.weak && !sec.weak.off && sec.weak.refs?.length ? ['weak', `★약점 문법 ${sec.weak.refs.length}문항`, `직접 ★표시한 문법 ${focusIds().length}개에서`, 5] : null,
    sec.kanji && kgG ? ['kanji', `한자 묶음 · ${kgG.title}`, (sec.kanji.fresh ? '새 묶음' : '복습 묶음') + ` ${kgG.ids.map(id => App.byId[id]?.c).join('')}`, 8] : null,
    sec.gram && ggG ? ['gram', `문법 비교 · ${ggG.title}`, '비슷한 문법을 나란히 보고 골라 보기', 6] : null,
    ['drill', `순간 작문 ${sec.drill.ids.length || 3}문장`, '한국어 → 일본어로 바로 말하기', 6],
  ].filter(Boolean);
  const doneN = rows.filter(r => sec[r[0]]?.done).length, left = rows.filter(r => !sec[r[0]]?.done);
  const leftMin = left.reduce((a, r) => a + r[3], 0);
  greet.textContent = left.length ? `오늘의 세트 ${doneN}/${rows.length} · 약 ${leftMin}분 남았어요` : '오늘 세트 끝! 수고했어요';
  // 다음 할 일: 약점이 있으면 약점 보강 → 아니면 세트의 다음 칸
  const top = W.cards[0], nextRow = left[0];
  const main = top ? h('div', { class: 'hnext' }, h('span', { class: 'k' }, '다음 할 일 · 약 5분'), h('b', { lang: 'ja' }, `약점 보강 · ${top.title}`), h('p', {}, `위 1번 약점(${SKILL[top.skill]})을 다른 문장으로 다시 확인해요. 최근 ${WEAK_RECENT}번 중 많이 맞히면 약점에서 빠져요.`), h('div', {}, h('button', { class: 'btn', onclick: () => weakQuiz(top) }, '바로 시작 →')))
    : nextRow ? h('div', { class: 'hnext' }, h('span', { class: 'k' }, `다음 할 일 · 약 ${nextRow[3]}분`), h('b', {}, nextRow[1]), h('p', {}, nextRow[2]), h('div', {}, h('button', { class: 'btn', onclick: () => startSection(nextRow[0]) }, doneN ? '이어서 하기 →' : '세트 시작 →')))
    : h('div', { class: 'hnext' }, h('span', { class: 'k' }, '오늘 세트 완료'), h('b', {}, '더 하고 싶다면'), h('p', {}, '새 세트를 받거나, 아래 ③에서 이어서 넓혀 보세요.'), h('div', {}, h('button', { class: 'btn', onclick: e => newRound(e.currentTarget) }, '새 세트 받기 →')));
  const list = h('div', { class: 'hlist' }, rows.map(([key, title, desc, min]) => { const done = !!sec[key]?.done;
    return h('button', { class: 'hli' + (done ? ' done' : ''), onclick: () => startSection(key) }, h('span', { class: 'ck' + (done ? ' on' : '') }, done ? '✓' : ''), h('span', { class: 't' }, h('b', {}, title), h('small', {}, desc)), h('span', { class: 'm' }, done ? '완료' : min + '분')); }));
  if (typeof newsTodayRow === 'function') list.append(newsTodayRow());
  nowSec.innerHTML = '';
  nowSec.append(secHead(2, '지금 할 것', `오늘의 세트 ${doneN}/${rows.length}${left.length ? ` · 약 ${leftMin}분` : ''}`), h('div', { class: 'hnow' }, main, list));
  // ③ 이어서 넓히기: 약점과 연결된 것 → 없으면 오늘의 문법 묶음
  const ext = [];
  for (const c of W.cards) {
    if (c.kind === 'g') {
      const cat = gmapCatOf(c.id);
      if (c.conf.length) ext.push({ k: '같이 헷갈리는 표현', t: [c.title, ...c.conf.map(x => itemLabel(App.byId[x]))].join(' · '), s: cat ? `${cat.name} 비교표에서 차이 보기` : '비교해서 보기', go: () => cat ? openGmap(cat.id) : itemDetail(App.byId[c.id]) });
      else if (cat) { const nx = cat.ids.filter(x => x !== c.id && status(x) !== 'm').slice(0, 3); ext.push({ k: `${cat.name} · 다음으로`, t: [c.title, ...nx.map(x => itemLabel(App.byId[x]))].join(' → '), s: '같은 쓰임 묶음에서 넓히기', go: () => openGmap(cat.id) }); }
    } else if (c.skill === 'read' || c.skill === 'write') {
      const k = [...new Set(c.ids.flatMap(id => [...String(App.byId[id]?.w || '')].filter(ch => /[一-龯]/.test(ch))))].map(ch => kanjiByChar(ch)).filter(Boolean)[0];
      if (k) ext.push({ k: '틀린 단어 속 한자', t: k.c + ' · ' + k.m, s: '한자 구성과 같은 부품 한자 보기', go: () => kanjiDetail(k) });
    }
    if (ext.length >= 3) break;
  }
  const tc = typeof todayCat === 'function' ? todayCat() : null;
  if (ext.length < 3 && tc) ext.push({ k: '오늘의 문법 묶음', t: tc.name, s: [...new Set(tc.cmp.map(r => r.p.split(/ ↔ | \(/)[0]))].slice(0, 3).join(' · '), go: () => openGmap(tc.id) });
  if (ext.length) extSec.append(secHead(3, '이어서 넓히기', W.cards.length ? '약점과 연결된 것' : ''), h('div', { class: 'hext' }, ext.slice(0, 3).map(x => h('button', { class: 'hexc', onclick: x.go }, h('span', { class: 'k' }, x.k), h('b', { lang: 'ja' }, x.t), h('span', { class: 's' }, x.s)))));
  // ④ 진행 현황 (한 줄)
  const st = levelStats(targetLevel());
  const wkM = (() => { const from = weekStart(); let n = 0; for (const c of Object.values(App.prog)) for (const p of Object.values(c)) if (p.s === 'm' && p.md >= from) n++; return n; })();
  progSec.append(h('span', { class: 'k' }, '진행 현황'),
    h('button', { class: 'tlegb', onclick: () => statusBreakdown('m', '익힘', st) }, `N${targetLevel()} 익힘 `, h('b', {}, `${st.total ? Math.round(st.m / st.total * 100) : 0}%`), ` (${st.m}/${st.total})`),
    h('button', { class: 'tlegb', onclick: () => statusBreakdown('l', '학습 중', st) }, '학습 중 ', h('b', {}, st.l + st.a)),
    h('button', { class: 'tlegb', onclick: () => statusBreakdown('n', '미학습', st) }, '미학습 ', h('b', {}, st.n)),
    h('span', {}, '이번 주 새로 익힘 ', h('b', {}, '+' + wkM)),
    h('button', { class: 'hmore', onclick: () => nav('stats') }, '분석 전체 보기 →'));
}

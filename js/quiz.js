/* 일본어 공부방 · quiz runner */
'use strict';
function fmtPrompt(s) {
  return esc(cleanFuri(s)).replace(/\{([^{}|]+)\|([^{}|]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>').replace(/\[u\]([\s\S]*?)\[\/u\]/g, '<u class="tgt">$1</u>').replace(/★/g, '<span class="star">★</span>').replace(/\n/g, '<br>');
}
function qRef(q) { return q.bank ? { bank: q.bank, id: q.id } : { ...q }; }
function resolveRef(r) {
  if (!r) return null;
  if (r.bank) { const b = App.banks.find(x => x.id === r.bank); const q = b?.qs.find(x => x.id === r.id); return q ? { bank: b.id, ...q } : null; }
  if (r.rule && r.items?.[0]) return ruleQ(r.items[0]) || r;
  return r.choices ? r : null;
}

function player(q, { exam = false } = {}) {
  const wrap = h('div', { class: 'player' });
  const outer = h('div', { class: 'pwrap' }, wrap);
  let played = 0, rate = 1, playing = false;
  const btn = h('button', { class: 'play', 'aria-label': '재생' }, '▶');
  const wave = h('div', { class: 'wave' }, Array.from({ length: 34 }, () => h('i', { style: `height:${8 + Math.random() * 22 | 0}px` })));
  const info = h('span', { class: 'pinfo' }, exam ? '한 번만 재생' : '');
  const sp = h('div', { class: 'speed' });
  // AI 음성(Gemini) → 안 되면 기기 음성으로
  const useAI = voicePrefs().mode === 'ai' && !!App.sample?.tts;
  let aiFailed = !useAI, aiP = null, audio = null;
  const badge = h('span', { class: 'vbadge' }, useAI ? '🎧 AI 음성' : '🔈 기본 음성');
  const note = h('div', { class: 'pnote' });
  const getAI = () => (aiP = aiP || aiAudioFor(q.script));
  if (useAI) getAI().catch(() => {}); // 문제를 보는 동안 미리 준비
  const mk = r => h('button', { class: r === rate ? 'on' : '', onclick: e => { rate = r; if (audio) audio.playbackRate = r; $$('button', sp).forEach(b => b.classList.toggle('on', b === e.currentTarget)); } }, r + '×');
  if (!exam) sp.append(mk(0.8), mk(1));
  const done = () => { playing = false; btn.textContent = '▶'; wrap.classList.remove('on'); if (exam) { btn.disabled = true; info.textContent = '재생 완료'; } };
  const basic = () => {
    if (!TTS.available() || !TTS.voices.length) { playing = false; btn.textContent = '▶'; wrap.classList.remove('on'); info.textContent = '이 기기에서는 일본어 음성을 낼 수 없어요. 스크립트를 보고 풀어 주세요.'; outer.after(scriptBox(q)); return; }
    TTS.speak(q.script, rate, done);
  };
  btn.onclick = async () => {
    if (playing) { TTS.stop(); if (audio) audio.pause(); playing = false; btn.textContent = '▶'; wrap.classList.remove('on'); return; }
    if (exam && played) return;
    played++; playing = true; btn.textContent = '❚❚'; wrap.classList.add('on');
    if (!aiFailed) {
      try {
        if (!audio) {
          info.textContent = '음성 준비 중…';
          const r = await getAI();
          audio = new Audio(r.url); audio.onended = done; audio.onerror = () => { aiFailed = true; badge.textContent = '🔈 기본 음성'; basic(); };
          if (r.fresh) note.textContent = '처음 듣는 문제라 음성을 새로 만들었어요. 저장해 두어서 다음부터는 바로 재생돼요.';
        }
        if (!playing) return; // 준비 중에 멈춤을 누름
        info.textContent = exam ? '한 번만 재생' : '';
        TTS.stop(); TTS.cur = audio; audio.currentTime = 0; audio.playbackRate = rate;
        await audio.play();
        return;
      } catch (e) {
        aiFailed = true; badge.textContent = '🔈 기본 음성'; info.textContent = exam ? '한 번만 재생' : '';
        note.textContent = e?.code === 'billing' ? 'AI 음성은 Gemini 결제(선불 충전)가 필요해요. 지금은 이 기기의 음성으로 들려줘요.' : 'AI 음성을 만들지 못해서 이 기기의 음성으로 대신 들려줘요. 문제는 그대로 풀 수 있어요.';
        if (!playing) return;
      }
    }
    basic();
  };
  wrap.append(btn, wave, h('div', { class: 'pside' }, badge, info, sp));
  outer.append(note);
  return outer;
}
function scriptBox(q) {
  return h('div', { class: 'script' }, h('b', {}, '스크립트'), ...(q.script || []).map(l => h('div', { lang: 'ja', html: esc(l.s && l.s !== 'N' ? l.s + '：' : '') + fmtPrompt(q.rule ? l.t : autoFuri(l.t)) })));
}

/* 뜻 풀이: 문장 뜻 · 보기 뜻 · 관련 단어/문법 뜻 */
function itemMeanRow(id) {
  const it = App.byId[id]; if (!it) return null;
  if (it.t === 'g') return h('div', {}, h('b', { lang: 'ja' }, it.p), ' ', it.m, it.f ? h('div', { class: 'muted sm' }, it.f) : null);
  if (it.t === 'k') return h('div', {}, h('b', { lang: 'ja' }, it.c), ' ', it.m);
  return h('div', {}, h('b', { lang: 'ja' }, it.w), it.r && it.r !== it.w ? h('span', { lang: 'ja' }, '（' + it.r + '）') : null, ' ', it.m);
}
function meaningBox(q, open) {
  const box = h('details', { class: 'mean', open: open || null });
  const body = h('div', { class: 'mean-b' });
  box.append(h('summary', {}, '뜻 보기'), body);
  const fill = () => {
    body.innerHTML = '';
    if (q.ko) body.append(h('div', { class: 'mean-s' }, h('span', { class: 'tag' }, '문장'), ' ', q.ko));
    if (q.cko) body.append(h('ol', { class: 'mean-c' }, q.choices.map((c, j) => h('li', { class: j === q.ans ? 'ok' : '' }, h('span', { lang: 'ja' }, plainJa(c)), ' — ', q.cko[j] || ''))));
    const items = q.rule ? [] : (q.items || []).map(itemMeanRow).filter(Boolean);
    if (items.length) body.append(h('div', { class: 'mean-i' }, items));
    const canAI = q.bank && !q.cko && App.sample && q.area !== 'l';
    if (canAI) {
      const b = h('button', { class: 'btn ghost sm', onclick: async () => {
        b.disabled = true; b.textContent = '뜻 찾는 중…';
        try {
          const r = await App.sample.json(`다음 일본어 시험 문제의 한국어 뜻을 JSON으로만 답하세요.\n형식: {"ko":"정답을 넣은 문제 문장의 자연스러운 한국어 뜻","cko":["보기1의 한국어 뜻","보기2","보기3","보기4"]}\n문제: ${plainJa(q.prompt)}\n보기: ${q.choices.map((c, j) => (j + 1) + ') ' + plainJa(c)).join(' / ')}\n정답: ${q.ans + 1}번`, { modelTier: 'quick' });
          if (r && Array.isArray(r.cko) && r.cko.length === 4) {
            q.ko = String(r.ko || '').slice(0, 300); q.cko = r.cko.map(x => String(x || '').slice(0, 80));
            const bk = App.banks.find(x => x.id === q.bank), bq = bk?.qs.find(x => x.id === q.id);
            if (bq) { bq.ko = q.ko; bq.cko = q.cko; bk._dirty = true; scheduleBankSave(); } // 다음부터는 바로 보여요
            fill();
          } else throw 0;
        } catch { b.disabled = false; b.textContent = '다시 시도'; }
      } }, q.ko ? '보기 뜻도 보기 (AI)' : '문장·보기 뜻 보기 (AI)');
      body.append(b);
    }
    if (!body.childNodes.length) box.hidden = true;
  };
  fill();
  return box;
}
/* 문제에 나온 한자 (한자 항목이면 그 한자, 단어면 단어 속 한자) — 답한 뒤 획순 버튼용 */
function kanjiOfQuestion(q) {
  const byC = kanjiOfQuestion.map || (kanjiOfQuestion.map = Object.fromEntries(App.M.kanji.map(k => [k.c, k])));
  const out = [];
  for (const id of q.items || []) {
    const it = App.byId[id]; if (!it) continue;
    if (it.t === 'k') out.push(it);
    else if (it.t === 'v') for (const ch of it.w) if (byC[ch]) out.push(byC[ch]);
  }
  return [...new Set(out)].slice(0, 3);
}
/* 틀린 문제의 다시 풀기: 단어·한자·문법 항목이면 다른 유형으로, 아니면 보기 순서를 바꿔서 */
function retryOf(q) {
  if (q.area === 'l') return null; // 청해는 다시 듣기로 충분해요
  let r = null;
  if (q.rule && q.items?.[0] && App.byId[q.items[0]]) {
    const it = App.byId[q.items[0]];
    const last = String(q.id).slice(-1);
    const modes = it.t === 'v' ? (/[一-龯]/.test(it.w) ? ['read', 'mean', 'write', 'ko'] : ['mean', 'ko']).filter(m => m[0].toUpperCase() !== last) : [null];
    r = ruleQ(it.id, modes[Math.random() * modes.length | 0]);
  }
  if (!r) {
    const order = shuffle([0, 1, 2, 3]);
    r = Object.assign({}, q, { choices: order.map(j => q.choices[j]), ans: order.indexOf(q.ans) });
  }
  return Object.assign(r, { id: q.id + '~r', retry: true, retryOf: q.id, bank: undefined });
}
/* ---------- 기기 간 이어 풀기: 답할 때마다 계정(state/resume)에 저장 ---------- */
const RESUME_PATH = 'state/resume';
const devName = () => window.matchMedia('(max-width:900px)').matches ? '핸드폰' : '노트북';
function saveResume(d) { clearTimeout(saveResume.t); saveResume.t = setTimeout(() => App.db?.doc(RESUME_PATH).set(d).catch(() => {}), 300); }
async function clearResume(sid) {
  clearTimeout(saveResume.t);
  try { const s = await App.db.doc(RESUME_PATH).get(); if (s.exists && (!sid || s.data()?.sid === sid)) await App.db.doc(RESUME_PATH).delete(); } catch { }
}
function runQuiz(root, qs, opts = {}) {
  const mode = opts.mode || 'practice';
  qs = qs.filter(Boolean); qs.forEach(q => { if (q.bank && ruleFixQ(q)) { const b = App.banks.find(x => x.id === q.bank); const o = b?.qs?.find(x => x.id === q.id); if (o && o !== q) ruleFixQ(o); if (b) { b._dirty = true; scheduleBankSave(); } } else ruleFixQ(q); });
  const res = []; let i = 0, startAt = Date.now(), timerId = null;
  // 이어 풀기: 시험 모드(제한 시간)는 빼고 모든 연습 문제에 적용
  const canResume = mode !== 'exam' && opts.resume !== false && !!App.db;
  const sid = opts.resume?.sid || Math.random().toString(36).slice(2, 10);
  const rTitle = opts.resumeTitle || root.closest?.('.overlay')?.querySelector('.ovtitle')?.textContent || '문제 풀기';
  if (opts.resume?.res) { opts.resume.res.forEach((r, k) => { if (r) res[k] = r; }); i = Math.min(qs.length - 1, Math.max(0, qs.findIndex((q, k) => !res[k]))); if (qs.every((q, k) => res[k])) i = qs.length - 1; }
  const persist = () => { if (!canResume) return; try { saveResume({ sid, title: rTitle, sec: opts.resumeSec || null, day: App.today, at: Date.now(), dev: devName(), i, n: qs.length, done: res.filter(Boolean).length, res: res.map(r => r || null), qs: JSON.parse(JSON.stringify(qs)) }); } catch { } };
  root.innerHTML = '';
  const box = h('div', { class: 'quiz' });
  const useLookup = mode !== 'exam' && opts.lookup !== false;
  const furiOn = () => mode !== 'exam' && App.state.furigana !== false;
  const lk = useLookup ? makeLookup() : null;
  const layout = h('div', { class: 'qlayout' + (lk ? ' with-lookup' : '') + (furiOn() ? '' : ' no-furi') }, box, lk ? lk.panel : null, lk ? lk.fab : null);
  root.append(layout);
  if (lk) { lk.bindSelection(box); root.closest('.ovin')?.classList.add('wide'); root.closest('.cols-test')?.classList.add('running'); }
  if (!qs.length) { box.append(h('div', { class: 'empty' }, opts.emptyText || '풀 문제가 없어요.')); return; }
  if (opts.timerMin) {
    const end = startAt + opts.timerMin * 60000;
    timerId = setInterval(() => {
      const left = Math.max(0, end - Date.now());
      const t = $('.qtimer', root); if (t) t.textContent = `${pad(left / 60000 | 0)}:${pad((left / 1000 | 0) % 60)}`;
      if (!left) { clearInterval(timerId); finish(); }
    }, 1000);
  }
  function show() {
    TTS.stop();
    const q = qs[i];
    box.innerHTML = '';
    const head = h('div', { class: 'qhead' },
      opts.onExit ? h('button', { class: 'x', onclick: () => { TTS.stop(); clearInterval(timerId); opts.onExit(); }, title: '나가기' }, '✕') : null,
      h('div', { class: 'qbar' }, h('div', { style: `width:${i / qs.length * 100}%` })),
      h('span', { class: 'qn' }, `${i + 1} / ${qs.length}`),
      opts.timerMin ? h('span', { class: 'qtimer' }, '') : null);
    if (mode !== 'exam') {
      const fg = h('button', { class: 'fg' + (furiOn() ? ' on' : ''), title: '한자 위 히라가나 켜기/끄기', onclick: () => { App.state.furigana = !furiOn(); saveState(); layout.classList.toggle('no-furi', !furiOn()); fg.classList.toggle('on', furiOn()); fg.textContent = furiOn() ? 'ふりがな 켜짐' : 'ふりがな 꺼짐'; } }, furiOn() ? 'ふりがな 켜짐' : 'ふりがな 꺼짐');
      head.append(fg);
    }
    const chips = h('div', { class: 'qchips' }, h('span', { class: 'chip ' + (q.area === 'l' ? 'c-red' : q.area === 'g' ? 'c-blue' : q.area === 'r' ? 'c-amber' : 'c-green') }, AREA[q.area] || ''), q.sub ? h('span', { class: 'chip c-gray', lang: 'ja' }, q.sub) : null, q.retry ? h('span', { class: 'chip c-amber' }, '↻ 다시') : null, q.mchk && !q.retry ? h('span', { class: 'chip c-blue' }, '익힘 확인 · ' + mchkLabel(q.mchk)) : null);
    box.append(head, chips);
    const auto = !q.rule; // 단어 퀴즈(읽기·표기)는 후리가나가 정답을 알려 주므로 제외
    const autoChoices = auto && !/漢字読み|表記|読み方|漢字/.test(q.sub || '');
    const af = (t, ok = auto) => ok ? autoFuri(t) : t;
    if (q.passage) box.append(h('div', { class: 'passage', lang: 'ja', html: fmtPrompt(af(q.passage)) }));
    box.append(h('div', { class: 'qprompt', lang: 'ja', html: fmtPrompt(af(q.prompt, auto && !/漢字読み/.test(q.sub || ''))) }));
    if (q.area === 'l' && q.script) box.append(player(q, { exam: mode === 'exam' }));
    const list = h('div', { class: 'opts' });
    q.choices.forEach((c, k) => {
      let pressT = null, longPressed = false;
      const b = h('button', { class: 'opt', lang: 'ja', onclick: e => { if (longPressed) { longPressed = false; e.preventDefault(); return; } choose(k); } }, h('span', { class: 'k' }, String(k + 1)), h('span', { class: 'ot', html: fmtPrompt(af(c, autoChoices)) }));
      if (lk) {
        b.addEventListener('contextmenu', e => { e.preventDefault(); lk.search(c); });
        b.addEventListener('touchstart', () => { longPressed = false; pressT = setTimeout(() => { longPressed = true; lk.search(c); }, 550); }, { passive: true });
        ['touchend', 'touchmove', 'touchcancel'].forEach(ev => b.addEventListener(ev, () => clearTimeout(pressT), { passive: true }));
      }
      list.append(b);
    });
    box.append(list);
    const foot = h('div', { class: 'qfoot' });
    box.append(foot);
    if (mode === 'exam') {
      const prev = res[i];
      if (prev) $$('.opt', list)[prev.pick]?.classList.add('sel');
      foot.append(h('span', { class: 'muted' }, q.area === 'l' ? '실전 모드: 음성은 한 번만 들을 수 있어요' : ''),
        h('div', { class: 'row' }, i > 0 ? h('button', { class: 'btn ghost', onclick: () => { i--; show(); } }, '이전') : null,
          h('button', { class: 'btn', onclick: () => { if (res[i] == null) { toast('답을 골라 주세요.'); return; } next(); } }, i === qs.length - 1 ? '제출하고 채점' : '다음 →')));
    }
    function choose(k) {
      if (mode === 'exam') { res[i] = { pick: k }; $$('.opt', list).forEach((b, j) => b.classList.toggle('sel', j === k)); return; }
      if (res[i]) return;
      const ok = k === q.ans; res[i] = { pick: k, ok };
      const resumed = opts.resume && opts.resume.res?.[i];
      if (!q.retry && !opts.noRecord) {
        const nm0 = (App.newlyMastered || []).length, dm0 = (App.droppedMastered || []).length;
        recordAnswer(q.items, ok, q.area, ok ? null : qRef(q), q.sub, skillOf(q));
        q._nm = (App.newlyMastered || []).slice(nm0); q._dm = (App.droppedMastered || []).slice(dm0); markSeen(q, ok); noteMode(q);
        // 틀린 문제는 이 시험 끝에 다른 형태로 한 번 더 (정답률에는 처음 답만 들어가요)
        if (!ok && opts.requeue !== false && !qs.some(x => x.retryOf === q.id)) { const rq = retryOf(q); if (rq) qs.push(rq); }
      }
      if (!resumed) persist();
      $$('.opt', list).forEach((b, j) => { b.disabled = true; if (j === q.ans) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
      foot.innerHTML = '';
      const fb = h('div', { class: 'fb ' + (ok ? 'ok' : 'no') }, h('b', {}, ok ? '정답이에요.' : '아쉬워요. 정답은 ' + (q.ans + 1) + '번.'), q.retry ? h('div', { class: 'muted sm' }, '다시 풀기예요. 정답률·진도에는 처음 답만 들어가요.') : null, !q.retry && !ok && opts.requeue !== false ? h('div', { class: 'muted sm' }, '이 문제는 시험 끝에 한 번 더 나와요.') : null, h('div', { lang: 'ja' }, q.expl || ''), meaningBox(q, !ok));
      foot.append(fb);
      if (q._nm?.length) fb.append(h('div', { class: 'mst up' }, `익힘으로 올랐어요 · ${q._nm.map(id => itemLabel(App.byId[id])).join(', ')} · 평소엔 안 나와요`));
      if (ok && q.mchk && !q.retry && !q._dm?.length) fb.append(h('div', { class: 'mst up' }, '익힘 그대로예요. 한동안 다시 안 나와요.'));
      if (q._dm?.length) fb.append(h('div', { class: 'mst down' }, `학습 중으로 돌아갔어요 · 내일 복습에 나와요 · ${q._dm.map(id => itemLabel(App.byId[id])).join(', ')}`));
      const sk = typeof strokeBox === 'function' ? kanjiOfQuestion(q) : [];
      if (sk.length) fb.append(h('div', { class: 'stk-qbtns' }, sk.map(k => h('button', { class: 'btn ghost sm', onclick: () => showStrokes(k) }, `✍️ ${k.c} 획순`))));
      if (q.area === 'l' && q.script) foot.append(scriptBox(q));
      foot.append(h('div', { class: 'row' },
        q.bank ? h('div', { class: 'row tight gap' },
          h('button', { class: 'btn ghost sm', title: 'AI가 이 문제를 다시 확인하고, 틀렸으면 고쳐서 문제 은행에 저장해요', onclick: async e => {
            const btn = e.currentTarget; const done = busy(btn, '검토 중…');
            try {
              const [r] = await verifyQs([clone(q)], targetLevel());
              const b = App.banks.find(x => x.id === q.bank), bq = b?.qs.find(x => x.id === q.id);
              if (!r) { reportBad(q); btn.textContent = '문제를 은행에서 뺐어요'; return; }
              if (bq) { Object.assign(bq, { prompt: r.prompt, choices: r.choices, ans: r.ans, expl: r.expl, chk: 1 }); if (r.fixed) { bq.fixed = r.fixed; delete bq.ko; delete bq.cko; } b._dirty = true; scheduleBankSave(); }
              if (r.fixed) { foot.append(h('div', { class: 'fb' }, h('b', {}, '이렇게 고쳤어요: ' + r.fixed), h('div', { class: 'qprompt sm', lang: 'ja', html: fmtPrompt(r.prompt) }), h('ol', { class: 'mean-c' }, r.choices.map((c, j) => h('li', { class: j === r.ans ? 'ok' : '' }, plainJa(c)))), h('div', { class: 'sm' }, r.expl))); btn.textContent = '고쳐서 저장했어요'; }
              else btn.textContent = '문제 없어요';
              btn.disabled = true;
            } catch (err) { toast(aiErrorText(err), 'err'); done(); }
          } }, '🔍 AI로 문제 검토'),
          h('button', { class: 'btn ghost sm', onclick: e => { reportBad(q); e.currentTarget.disabled = true; } }, '이상한 문제 신고')) : h('span'),
        h('button', { class: 'btn', onclick: next }, i === qs.length - 1 ? '결과 보기' : '다음 →')));
      fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function next() { if (i < qs.length - 1) { i++; show(); } else finish(); }
  function finish() {
    TTS.stop(); clearInterval(timerId);
    if (canResume) clearResume(sid);
    if (mode === 'exam') qs.forEach((q, k) => { const r = res[k] || { pick: -1 }; r.ok = r.pick === q.ans; res[k] = r; recordAnswer(q.items, r.ok, q.area, r.ok ? null : qRef(q), q.sub, skillOf(q)); markSeen(q, r.ok); noteMode(q); });
    const by = {};
    const main = qs.map((q, k) => k).filter(k => !qs[k].retry); // 점수는 처음 푼 답만
    main.forEach(k => { const q = qs[k]; const a = by[q.area] = by[q.area] || [0, 0]; a[1]++; if (res[k]?.ok) a[0]++; });
    const right = main.filter(k => res[k]?.ok).length, totalN = main.length || 1;
    const fixedN = qs.filter((q, k) => q.retry && res[k]?.ok).length;
    box.innerHTML = '';
    box.append(h('div', { class: 'result' },
      h('div', { class: 'score' }, h('b', {}, `${right} / ${main.length}`), h('span', {}, `${Math.round(right / totalN * 100)}%`)),
      fixedN ? h('p', { class: 'muted sm' }, `틀린 문제 중 ${fixedN}개는 다시 풀기에서 맞혔어요.`) : null,
      h('div', { class: 'areas' }, Object.entries(by).map(([a, [o, n]]) => h('div', {}, h('span', {}, AREA[a]), h('div', { class: 'tr' }, h('div', { style: `width:${o / n * 100}%` })), h('b', {}, `${o}/${n}`))))));
    const wrongs = qs.map((q, k) => [q, res[k]]).filter(([q, r]) => !q.retry && !r?.ok);
    if (wrongs.length) {
      box.append(h('h3', { class: 'sub' }, '틀린 문제 다시 보기'));
      for (const [q, r] of wrongs) box.append(h('div', { class: 'wrongcard' },
        q.passage ? h('div', { class: 'passage sm', lang: 'ja', html: fmtPrompt(q.passage) }) : null,
        h('div', { class: 'qprompt sm', lang: 'ja', html: fmtPrompt(q.prompt) }),
        h('div', { class: 'wa', lang: 'ja' }, h('span', { class: 'no' }, '내 답: ' + (r && r.pick >= 0 ? plainJa(q.choices[r.pick]) : '무응답')), h('span', { class: 'ok' }, '정답: ' + plainJa(q.choices[q.ans]))),
        q.expl ? h('div', { class: 'muted', lang: 'ja' }, q.expl) : null,
        meaningBox(q, true),
        q.script ? scriptBox(q) : null));
    }
    if (lk && lk.looked.length) {
      const ids = lk.looked.filter(x => x.id && !x.added).map(x => x.id);
      box.append(h('div', { class: 'lk-sum' }, h('b', {}, `이번 시험에서 단어 ${lk.looked.length}개를 찾아봤어요`),
        h('div', { class: 'chips' }, lk.looked.map(x => h('span', { class: 'chip ' + (x.added ? 'c-green' : 'c-gray'), lang: 'ja', title: x.m }, x.w))),
        ids.length ? h('button', { class: 'btn ghost sm', onclick: e => { ids.forEach(id => lk.addToReview(id)); flushSaves(); e.currentTarget.disabled = true; e.currentTarget.textContent = '복습 목록에 넣었어요'; } }, `${ids.length}개 모두 내일 복습에 넣기`) : null));
    }
    box.append(h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => opts.onDone ? opts.onDone(res, qs) : null }, opts.doneText || '완료')));
    flushSaves();
    opts.onFinish && opts.onFinish(res, qs, by);
  }
  show();
}

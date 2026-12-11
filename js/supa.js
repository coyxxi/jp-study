/* 일본어 공부방 · Supabase 연결 (DB · 사진 · AI) */
'use strict';

/* 문서 저장소: docs 테이블 한 개에 path(예: prog/W5) 단위로 JSON을 저장 */
function makeDb(sb, uid) {
  const fail = error => { const m = error?.message || ''; throw { code: /fetch|network/i.test(m) ? 'unavailable' : 'invalid_argument', message: m }; };
  const snapOf = (path, row) => ({ id: path.split('/').pop(), exists: !!row, data: () => row ? row.data : undefined, metadata: { fromCache: false } });
  const doc = path => ({
    id: path.split('/').pop(), path,
    async get() { const { data, error } = await sb.from('docs').select('data').eq('path', path).maybeSingle(); if (error) fail(error); return snapOf(path, data); },
    async set(d) { const { error } = await sb.from('docs').upsert({ user_id: uid, path, data: d, updated_at: new Date().toISOString() }, { onConflict: 'user_id,path' }); if (error) fail(error); },
    async update(d) { const s = await this.get(); if (!s.exists) throw { code: 'invalid_argument', message: 'missing' }; await this.set(Object.assign({}, s.data(), d)); },
    async delete() { const { error } = await sb.from('docs').delete().eq('path', path); if (error) fail(error); },
    collection: p => coll(path + '/' + p),
  });
  const coll = (path, ord, lim) => ({
    path,
    doc: id => doc(path + '/' + (id || Math.random().toString(36).slice(2, 12))),
    orderBy: (f, dir = 'asc') => coll(path, [f, dir], lim),
    limit: n => coll(path, ord, n),
    where: () => coll(path, ord, lim),
    async get() {
      const depth = path.split('/').length + 1, out = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('docs').select('path,data').like('path', path + '/%').range(from, from + 999);
        if (error) fail(error);
        out.push(...data);
        if (data.length < 1000) break;
      }
      let rows = out.filter(r => r.path.split('/').length === depth);
      if (ord) { const [f, dir] = ord; rows.sort((a, b) => { const x = a.data?.[f], y = b.data?.[f]; return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'desc' ? -1 : 1); }); }
      if (lim) rows = rows.slice(0, lim);
      const docs = rows.map(r => snapOf(r.path, r));
      return { docs, size: docs.length, empty: !docs.length };
    },
  });
  return {
    doc, collection: p => coll(p),
    async exportAll() { const out = []; for (let from = 0; ; from += 1000) { const { data, error } = await sb.from('docs').select('path,data,updated_at').range(from, from + 999); if (error) fail(error); out.push(...data); if (data.length < 1000) break; } return out; },
    async importAll(rows) { for (let i = 0; i < rows.length; i += 200) { const chunk = rows.slice(i, i + 200).map(r => ({ user_id: uid, path: r.path, data: r.data, updated_at: new Date().toISOString() })); const { error } = await sb.from('docs').upsert(chunk, { onConflict: 'user_id,path' }); if (error) fail(error); } },
  };
}

/* 사진 저장: Storage의 photos 버킷, 내 폴더(uid/)에만 */
function makeAssets(sb, uid) {
  return {
    async upload(file) {
      const blob = await shrinkImage(file, 2000, 0.85);
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw { code: 'upload_failed', message: error.message };
      return { id: path };
    },
    async url(path) { const { data, error } = await sb.storage.from('photos').createSignedUrl(path, 3600); if (error) throw error; return data.signedUrl; },
  };
}

/* 사진 크기 줄이기 (AI 전송·저장용) */
function shrinkImage(file, max = 1600, q = 0.85) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? resolve(b) : reject(new Error('image')), 'image/jpeg', q);
    };
    img.onerror = () => { URL.revokeObjectURL(u); reject({ code: 'image_rejected' }); };
    img.src = u;
  });
}
const blobToB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(b); });

/* AI: Supabase Edge Function "ai"가 Gemini를 대신 호출 (API 키는 서버에만 보관) */
function makeSample(sb) {
  const errOf = async (error, tier) => {
    let body = null; try { body = await error.context?.json(); } catch { }
    const st = error.context?.status;
    const e = { code: body?.code || (!st ? 'network' : st === 401 ? 'not_granted' : st === 429 ? 'rate_limited' : st === 503 ? 'overloaded' : st === 504 || st === 546 ? 'timeout' : 'upstream'), message: body?.error || error.message, status: st || 0, kind: error.name || '' };
    logAIError(e, tier);
    return e;
  };
  // 최근 AI 오류 기록 (설정 → AI 연결에서 보여요. 원인 찾기용)
  function logAIError(e, tier, extra) {
    try {
      App.aiErrors = (App.aiErrors || []).concat([{ at: new Date().toLocaleTimeString('ko-KR'), tier: tier || '', code: e?.code || '', status: e?.status || 0, kind: e?.kind || '', msg: String(e?.message || '').slice(0, 160), online: navigator.onLine, hidden: document.visibilityState === 'hidden', ...(extra || {}) }]).slice(-12);
    } catch { }
  }
  const RETRYABLE = new Set(['overloaded', 'timeout', 'network', 'upstream']);
  async function prepImages(opts) {
    if (!opts.images) return undefined;
    const list = Array.from(opts.images.length != null ? opts.images : [opts.images]).slice(0, 6);
    const out = [];
    for (const f of list) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')) { out.push({ mime: 'application/pdf', data: await blobToB64(f) }); continue; } // PDF는 그대로 보내요 (AI가 쪽마다 읽어요)
      const b = await shrinkImage(f, 1400, 0.8); out.push({ mime: 'image/jpeg', data: await blobToB64(b) });
    }
    return out;
  }
  const abortP = signal => new Promise((_, rej) => signal?.addEventListener('abort', () => rej({ code: 'cancelled' })));
  const wait = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej({ code: 'cancelled' }); }); });

  // 1) 바로 받기 (짧은 작업)
  async function callNow(input, opts = {}, json = false) {
    if (opts.signal?.aborted) throw { code: 'cancelled' };
    const images = await prepImages(opts);
    let data, error;
    // 잠깐 끊기거나(네트워크) 서버가 붐비면(502·503·504·546) 조금 쉬었다가 두 번 더 시도해요
    for (let attempt = 0; attempt < 3; attempt++) {
      ({ data, error } = await Promise.race([sb.functions.invoke('ai', { body: { input, json, tier: opts.modelTier || 'default', images } }), abortP(opts.signal)]));
      const st = error?.context?.status;
      const netFail = error && !st;
      const retry = [502, 503, 504, 546].includes(st) || (netFail && (!images || attempt === 0));
      if (!retry || attempt === 2) break;
      logAIError({ code: netFail ? 'network' : 'http', status: st || 0, message: '자동 재시도 ' + (attempt + 1) }, opts.modelTier);
      if (!navigator.onLine) await new Promise(r => { const on = () => { removeEventListener('online', on); r(); }; addEventListener('online', on); setTimeout(on, 8000); });
      await wait(attempt === 0 ? 1500 : 4000, opts.signal);
    }
    if (error) throw await errOf(error, opts.modelTier);
    if (data?.error) throw { code: data.code || 'upstream', message: data.error, text: data.text };
    return { text: data?.text || '', model: data?.model, primary: data?.primary, skipped: data?.skipped };
  }

  // 2) 맡겨 두기 (긴 작업): 작업 번호를 받고, 결과가 저장될 때까지 몇 초마다 확인
  async function submit(input, opts = {}, json = false) {
    const images = opts._images || await prepImages(opts);
    const { data, error } = await Promise.race([sb.functions.invoke('ai', { body: { input, json, tier: opts.modelTier || 'default', images, async: true, kind: opts.kind || '' } }), abortP(opts.signal)]);
    if (error) throw await errOf(error, opts.modelTier);
    if (data?.error) throw { code: data.code || 'upstream', message: data.error };
    if (!data?.jobId) throw { code: 'upstream', message: '작업 번호를 받지 못했어요' };
    return data.jobId;
  }
  async function waitJob(jobId, opts = {}) {
    const startedAt = Date.now();
    for (;;) {
      await wait(Date.now() - startedAt < 20000 ? 2000 : 3500, opts.signal);
      let snap;
      try { snap = await App.db.doc('jobs/' + jobId).get(); } catch { continue; } // 잠깐 끊겨도 계속 확인
      const d = snap.exists ? snap.data() : null;
      opts.onWait && opts.onWait(Date.now() - startedAt, d);
      if (d && d.status === 'done') { App.db.doc('jobs/' + jobId).delete().catch(() => {}); return { text: d.text || '', model: d.model, primary: d.primary, skipped: d.skipped }; }
      if (d && d.status === 'error') { App.db.doc('jobs/' + jobId).delete().catch(() => {}); const e = { code: d.code || 'upstream', message: d.error || '', text: d.text }; logAIError(e, opts.modelTier || d.tier, { job: 1 }); throw e; }
      // 서버가 강제로 끝나 결과를 못 남긴 경우 (약 3분)
      const age = Date.now() - (d?.at || startedAt);
      if (age > 190000) { App.db.doc('jobs/' + jobId).delete().catch(() => {}); throw { code: 'timeout', message: '작업이 끝나지 않았어요' }; }
    }
  }
  async function callAsync(input, opts = {}, json = false) {
    const images = await prepImages(opts);
    let last;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const id = await submit(input, { ...opts, _images: images }, json);
        opts.onJob && opts.onJob(id);
        return await waitJob(id, opts);
      } catch (e) {
        last = e;
        if (e?.code === 'cancelled' || !RETRYABLE.has(e?.code) || attempt === 2) throw e;
        opts.onRetry && opts.onRetry(attempt + 1, e);
        await wait(attempt === 0 ? 4000 : 10000, opts.signal); // 붐비면 조금 쉬었다가 다시 맡기기
      }
    }
    throw last;
  }

  async function call(input, opts = {}, json = false) {
    const r = await (opts.async && App.db ? callAsync(input, opts, json) : callNow(input, opts, json));
    App.lastAI = { at: Date.now(), model: r.model, primary: r.primary, skipped: r.skipped, text: r.text.slice(0, 4000) };
    opts.onText && opts.onText({ text: r.text, delta: r.text });
    return { text: r.text, truncated: false };
  }
  const toJSON = text => { const v = parseLooseJSON(text); if (v === undefined) throw { code: 'invalid_json', text, message: text ? '' : '빈 응답' }; return v; };
  const sample = (input, opts) => call(input, opts, false);
  sample.json = async (input, opts) => toJSON((await call(input, opts, true)).text);
  // 수업 정리처럼 새로고침 뒤에도 이어받아야 하는 작업용
  sample.submitJSON = (input, opts = {}) => submit(input, opts, true);
  sample.waitJSON = async (jobId, opts = {}) => { const r = await waitJob(jobId, opts); App.lastAI = { at: Date.now(), model: r.model, primary: r.primary, skipped: r.skipped, text: r.text.slice(0, 4000) }; return toJSON(r.text); };
  sample.limits = async () => ({ images: { maxCount: 6 } });
  // AI 함수가 살아 있는지, 최신 버전인지 확인 (설정 → AI 연결 테스트)
  sample.health = async () => {
    const { data, error } = await sb.functions.invoke('ai', { method: 'GET' });
    if (error) { let body = null; try { body = await error.context?.json(); } catch { } return { ok: false, status: error.context?.status || 0, code: body?.code || '', message: body?.error || error.message }; }
    return Object.assign({ ok: true }, data);
  };
  // 청해 음성 만들기 (Gemini TTS) → 저장된 파일 경로를 돌려줘요. save:false면 저장 없이 바로 소리(base64)
  sample.tts = async (lines, opts = {}) => {
    let data, error;
    for (let attempt = 0; attempt < 2; attempt++) {
      ({ data, error } = await sb.functions.invoke('ai', { body: { kind: 'tts', lines, key: opts.key, style: opts.style, save: opts.save !== false } }));
      const st = error?.context?.status;
      if (!error || !([502, 503, 504, 546].includes(st) || !st) || attempt === 1) break;
      await wait(1500);
    }
    if (error) { const e = await errOf(error, 'tts'); throw e; }
    if (data?.error) throw { code: data.code || 'upstream', message: data.error };
    return data;
  };
  sample.audioUrl = async path => { const { data, error } = await sb.storage.from('photos').createSignedUrl(path, 3600); if (error) throw { code: 'upstream', message: error.message }; return data.signedUrl; };
  return sample;
}
function parseLooseJSON(t) {
  t = String(t || '').trim();
  try { return JSON.parse(t); } catch { }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) { try { return JSON.parse(fence[1]); } catch { } }
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { } }
  return undefined;
}

/* 처음 로그인했을 때: 기존 시트에서 배운 항목을 "학원에서 배움"으로 반영 */
async function firstRunSeed() {
  const st = await App.db.doc('state/main').get();
  if (st.exists) return;
  const learned = await fetch('data/seed-learned.json').then(r => r.json()).catch(() => []);
  const chunks = {};
  for (const id of learned) (chunks[id.split('-')[0]] = chunks[id.split('-')[0]] || {})[id] = { s: 'a', c: 0, r: 0, w: 0 };
  for (const [k, items] of Object.entries(chunks)) await App.db.doc('prog/' + k).set({ items });
  await App.db.doc('state/main').set({ unit: '하권 2과', examDate: '2026-12-06', target: 5 });
}

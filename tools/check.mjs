// 일본어 공부방 · 자동 검사 (GitHub에 올릴 때마다 실행돼요)
// 1) js 파일 문법  2) data의 JSON 형식  3) index.html이 부르는 파일이 실제로 있는지  4) 루트에 남은 옛 파일
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const errs = [], warns = [];
for (const f of readdirSync('js').filter(f => f.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--check', 'js/' + f], { stdio: 'pipe' }); }
  catch (e) { errs.push(`js/${f}: 문법 오류\n${String(e.stderr || e.message).split('\n').slice(0, 6).join('\n')}`); }
}
for (const f of readdirSync('data').filter(f => f.endsWith('.json'))) {
  try { JSON.parse(readFileSync('data/' + f, 'utf8')); } catch (e) { errs.push(`data/${f}: JSON 형식 오류 · ${e.message}`); }
}
if (existsSync('manifest.webmanifest')) { try { JSON.parse(readFileSync('manifest.webmanifest', 'utf8')); } catch (e) { errs.push(`manifest.webmanifest: JSON 형식 오류 · ${e.message}`); } }
const html = readFileSync('index.html', 'utf8');
for (const m of html.matchAll(/<script src="([^"]+)"/g)) {
  const src = m[1]; if (/^https?:/.test(src) || src === 'config.js') continue;
  if (!existsSync(src)) errs.push(`index.html이 부르는 ${src} 파일이 없어요`);
}
// 화면은 js/ 와 data/ 안의 파일만 써요. 루트에 같은 이름이 있으면 헷갈리기 쉬워요
for (const f of readdirSync('.')) {
  if (statSync(f).isDirectory()) continue;
  if ((f.endsWith('.js') && f !== 'config.js' && f !== 'sw.js' && existsSync('js/' + f)) || (f.endsWith('.json') && existsSync('data/' + f))) warns.push(`루트의 ${f}는 쓰지 않는 옛 파일이에요 (실제로는 ${f.endsWith('.js') ? 'js/' : 'data/'}${f}를 써요). 지워 주세요.`);
}
for (const w of warns) console.log('⚠️  ' + w);
if (errs.length) { for (const e of errs) console.log('❌ ' + e); process.exit(1); }
console.log(`✅ 검사 통과 · js ${readdirSync('js').filter(f => f.endsWith('.js')).length}개, JSON ${readdirSync('data').filter(f => f.endsWith('.json')).length}개`);

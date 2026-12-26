// 수집 끝에 도는 자료 점검과 다시 받기(12/26). 규칙은 check-core.js. .github/workflows/collect.yml이 두 번 부른다.
//   node scanner/check_data.mjs first   자료마다 마지막 날짜를 보고 data/check.json에 쓴다. 다시 받을 것이 있으면 GITHUB_OUTPUT에 need=1
//   node scanner/check_data.mjs retry   멈춘 것만 1분, 2분, 3분 뒤 다시 받는다(모두 10분 안). 끝나면 data/check.json과 data/collect.json을 고친다
// STEPS: 단계 결과 JSON(yml이 준다). 실행 기록과 data/는 공개라 키를 쓰지 않고, 파일에는 정해 둔 까닭 말만 남긴다.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Core from '../check-core.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = f => path.join(ROOT, 'data', f + '.json');
const read = f => { try { return JSON.parse(readFileSync(D(f), 'utf8')); } catch { return null; } };
const kst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
const files = () => Object.fromEntries(Core.FILES.map(f => [f, read(f)]));
const WAIT = (process.env.CHECK_WAITS || '60,120,180').split(',').map(Number), LIMIT = 10 * 60e3;
const mode = process.argv[2], prev = read('check'), collect = read('collect') || {};
const steps = { ...(mode === 'retry' ? collect.steps : JSON.parse(process.env.STEPS || 'null') || collect.steps) };
const whys = {}, tries = {};
const judge = p => Core.judge(files(), { today: kst().slice(0, 10), steps, whys, tries, prev: p });
const save = (items, phase) => writeFileSync(D('check'), JSON.stringify({ at: kst(), phase, items: items.map(({ again, ...i }) => i) }));
const show = items => items.filter(i => i.st !== 'ok').forEach(i => console.log(`  ${i.st === 'part' ? '일부' : '멈춤'} ${i.name}: 가진 것 ${i.have}, 있어야 할 것 ${i.want} (${i.why})`));

if (mode === 'first') {
  const items = judge(prev), L = Core.retryList(items);
  save(items, L.length ? 'retry' : 'done');
  console.log(`자료 ${items.length}개 확인. 다시 받을 것: ${L.map(x => x.re).join(', ') || '없음'}`); show(items);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `need=${L.length ? 1 : 0}\n`);
} else if (mode === 'retry') {
  const t0 = Date.now(), left = () => LIMIT - (Date.now() - t0);
  let items = judge(prev);
  for (const w of WAIT) {
    const L = Core.retryList(items);
    if (!L.length || left() < w * 1e3 + 30e3) break;
    console.log(`${w}초 뒤 다시 받기: ${L.map(x => x.re).join(', ')}`);
    await new Promise(r => setTimeout(r, w * 1e3));
    for (const { re, step } of L) {
      if (left() < 30e3) break;
      const [f, ...a] = re.split(' '), r = spawnSync('python3', [path.join('scanner', f), ...a], { cwd: ROOT, encoding: 'utf8', timeout: Math.min(420e3, left()) });
      const ok = r.status === 0, log = r.error?.code === 'ETIMEDOUT' ? 'timed out' : `${r.stdout || ''}\n${r.stderr || ''}`;
      tries[step] = (tries[step] || 0) + 1;
      if (ok) { delete whys[step]; steps[step] = 'success'; } else { whys[step] = Core.whyOf(log); if (!a.length) steps[step] = 'failure'; }
      console.log(`  ${re}: ${ok ? '받음' : '못 받음, ' + whys[step]}`);
    }
    items = judge(prev);
  }
  save(items, 'done');
  if (existsSync(D('collect'))) writeFileSync(D('collect'), JSON.stringify({ ...collect, steps }) + '\n');
  console.log('다시 받기 끝'); show(items);
} else { console.error('first 또는 retry'); process.exit(2); }

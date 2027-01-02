// 크롬을 화면 없이 띄워 부리는 손. 설치하는 것 없이 node의 WebSocket으로 크롬에 말한다. 프로필은 임시 폴더라 쓰던 크롬의 로그인과 기록에 닿지 않는다
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

export const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// 저장소를 그대로 내주는 서버. 깃허브 페이지처럼 줄여서 보낸다
export async function serve(root) {
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' }, zip = new Map();
  const s = http.createServer((q, r) => {
    const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    if (!zip.has(f)) zip.set(f, zlib.gzipSync(fs.readFileSync(f)));
    r.writeHead(200, { 'content-type': (TYPE[path.extname(f)] || 'application/octet-stream') + ';charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'no-store' }); r.end(zip.get(f));
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } };
}

export async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-'));
  const p = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const quit = async () => { const gone = new Promise(r => p.once('exit', r)); p.kill(); await Promise.race([gone, sleep(3000)]); p.stderr.destroy(); p.unref(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); };
  try {
    const url = await new Promise((ok, no) => { let b = ''; const t = setTimeout(() => no(new Error('크롬이 15초 안에 열리지 않음')), 15e3); p.once('error', no); p.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) { clearTimeout(t); ok(m[0]); } }); });
    const W = new WebSocket(url); await new Promise((ok, no) => { W.onopen = ok; W.onerror = no; });
    let n = 0; const wait = new Map(), on = new Map();
    W.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w?.no(new Error(`${w.method}: ${m.error.message}`)); else w?.ok(m.result); } else on.get(m.sessionId)?.(m.method, m.params); };
    // 답이 오지 않으면 끝없이 기다리지 않는다(화면이 새로 열리는 사이에 물은 것은 답이 안 올 수 있다)
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++n, t = setTimeout(() => { if (wait.delete(id)) no(new Error(`${method}: 10초 동안 답이 없음`)); }, 10e3); wait.set(id, { ok: x => { clearTimeout(t); ok(x); }, no: e => { clearTimeout(t); no(e); }, method }); W.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
    await send('Browser.setDownloadBehavior', { behavior: 'deny' });
    return { send, on, quit: async () => { W.close(); await quit(); } };
  } catch (e) { await quit(); throw e; }
}

// 창 하나. first: 문서보다 먼저 도는 글, fake: supabase-js 자리에 끼우는 글. 그 밖의 바깥 주소는 막고 적어 둔다
export async function open(B, { url, width, height, first, fake: fakeNow }) {
  let fake = fakeNow;
  const { browserContextId } = await B.send('Target.createBrowserContext'), { targetId } = await B.send('Target.createTarget', { url: 'about:blank', browserContextId }), { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, a) => B.send(m, a, sessionId), log = { errors: [], leaks: [] }, home = new URL(url).origin;
  B.on.set(sessionId, (m, p) => {
    if (m === 'Runtime.exceptionThrown') log.errors.push((p.exceptionDetails.exception?.description || p.exceptionDetails.text).split('\n').slice(0, 2).join(' '));
    if (m === 'Runtime.consoleAPICalled' && p.type === 'error') log.errors.push('console.error: ' + p.args.map(a => a.value ?? a.description).join(' ').slice(0, 200));
    if (m === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    if (m === 'Fetch.requestPaused') {
      const u = p.request.url, done = x => x.catch(() => {});
      if (u.startsWith(home) || /^(data|blob|about):/.test(u)) done(S('Fetch.continueRequest', { requestId: p.requestId }));
      else if (/supabase-js/.test(u)) done(S('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/javascript;charset=utf-8' }], body: Buffer.from(fake).toString('base64') }));
      else { log.leaks.push(u.slice(0, 120)); done(S('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' })); }
    }
  });
  await Promise.all([S('Page.enable'), S('Runtime.enable'), S('Network.enable'), S('Fetch.enable', { patterns: [{ urlPattern: '*' }] })]);
  await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); if (width < 600) await S('Emulation.setTouchEmulationEnabled', { enabled: true }); await S('Emulation.setFocusEmulationEnabled', { enabled: true });
  await S('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1.5e6, uploadThroughput: 1e6 });   // 보통 집 와이파이보다 느린 12Mbps쯤
  await S('Page.addScriptToEvaluateOnNewDocument', { source: first });
  const ev = async x => { const r = await S('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (x, ms, what = x) => { const t = Date.now(); for (;;) { if (await ev(x).catch(() => false)) return Date.now() - t; if (Date.now() - t > ms) throw new Error(`${ms / 1000}초를 기다려도 안 됨: ${what}`); await sleep(25); } };
  const click = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }); };
  return { swap: x => { fake = x; }, S, ev, until, click, log, go: u => S('Page.navigate', { url: u }), shot: async f => fs.writeFileSync(f, Buffer.from((await S('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).data, 'base64')), close: () => B.send('Target.disposeBrowserContext', { browserContextId }) };
}

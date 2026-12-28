#!/usr/bin/env node
/**
 * E1-03 真实 Chromium CDP 大厅 H1 六语渲染验收门禁（零第三方依赖，Node >=22 内置 WebSocket）。
 *
 * 用法：
 *   node scripts/check-arena-lobby-h1.mjs                                  # 本地静态预览 dist 跑全量
 *   node scripts/check-arena-lobby-h1.mjs --base-url=https://boardduel.com # 线上生产裸 URL 跑全量
 *
 * 每个 locale 用独立无痕 BrowserContext 冷访问不带 ?lang= 的 8 个大厅：
 *  - zh-CN：8 个 h1.textContent 全部等于 zh.json 对应词条（双节点为 a + ' ' + b）且不含英文单词。
 *  - ja/es/fr/de：4 个修复大厅（另含 go 双节点改造）H1 非空、无 undefined、无英文原句回退、<em> 子标签存在。
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expectedH1TextFromDict } from './check-i18n-completeness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? true : m[2]] : null;
}).filter(Boolean));
const SLEEP = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json',
};

async function startStaticServer(distDir) {
  const server = http.createServer((req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const tryPaths = !rel ? ['index.html'] : [rel, rel.endsWith('/') ? rel + 'index.html' : rel + '.html', rel + '/index.html'];
      for (const p of tryPaths) {
        const abs = path.resolve(distDir, p);
        if (!abs.startsWith(distDir)) continue;
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
          res.writeHead(200, { 'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
          fs.createReadStream(abs).pipe(res);
          return;
        }
      }
      res.writeHead(404); res.end('not found');
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

function findChrome() {
  const cands = [
    args.chrome,
    process.env.CHROME_BIN,
    process.env.CHROMIUM_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(String(c))) return String(c);
  return 'chromium';
}

async function launchChrome() {
  const bin = findChrome();
  const proc = spawn(bin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--user-data-dir=/tmp/bd-h1-chrome-' + process.pid, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('chromium DevTools ws timeout')), 15000);
    proc.stderr.on('data', (d) => {
      buf += String(d);
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error('chromium exited early ' + c)); });
  });
  return { wsUrl, close: async () => { try { proc.kill('SIGKILL'); } catch {} } };
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.sessions = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result || {});
      }
    });
  }
  async send(method, params = {}, sessionId) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }
}

async function evalJs(cdp, sessionId, expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 200));
  return r.result ? r.result.value : undefined;
}

async function waitFor(cdp, sessionId, expr, timeoutMs, label) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { if (await evalJs(cdp, sessionId, expr)) return; } catch {}
    await SLEEP(100);
  }
  throw new Error('timeout waiting: ' + label);
}

const RESULTS = [];
function report(name, ok, detail) {
  RESULTS.push({ name, ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)));
}

function getByPath(obj, dotted) {
  let cur = obj;
  for (const k of String(dotted).split('.')) {
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

const LOBBIES = ['checkers', 'connect4', 'reversi', 'xiangqi', 'chess', 'go', 'gomoku', 'tictactoe'];
const CHECK_LANGS = ['zh', 'ja', 'es', 'fr', 'de'];

async function main() {
  const distDir = path.join(ROOT, 'dist');
  let origin = args['base-url'] ? String(args['base-url']).replace(/\/$/, '') : '';
  let srv = null;
  if (!origin) {
    srv = await startStaticServer(distDir);
    origin = srv.origin;
    console.log('[h1-e2e] static origin =', origin);
  }
  const dicts = {};
  for (const l of ['en', ...CHECK_LANGS]) {
    dicts[l] = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'i18n', `${l}.json`), 'utf8'));
  }
  const chrome = await launchChrome();
  const cdp = new Cdp(chrome.wsUrl);
  try {
    for (const locale of CHECK_LANGS.map((l) => (l === 'zh' ? 'zh-CN' : l))) {
      const lang = locale.slice(0, 2);
      const ctx = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId: ctx.browserContextId });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      await cdp.send('Page.enable', {}, sessionId);
      await cdp.send('Runtime.enable', {}, sessionId);
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
      try { await cdp.send('Emulation.setLocaleOverride', { locale }, sessionId); } catch {}
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { Object.defineProperty(navigator, 'language', { get: () => ${JSON.stringify(locale)}, configurable: true }); Object.defineProperty(navigator, 'languages', { get: () => [${JSON.stringify(locale)}], configurable: true }); } catch(e) {}`,
      }, sessionId);
      try {
        const zhSnaps = [];
        for (const g of LOBBIES) {
          await cdp.send('Page.navigate', { url: `${origin}/games/${g}/lobby/` }, sessionId);
          await waitFor(cdp, sessionId, `document.documentElement.getAttribute('data-i18n-ready') === 'true'`, 10000, `${g} i18n ready`);
          const snap = await evalJs(cdp, sessionId, `(() => {
            const h = document.querySelector('h1');
            const t = h ? h.textContent : '';
            return { text: t, norm: t.replace(/\\s+/g, ' ').trim(), hasEm: !!(h && h.querySelector('em')), uiLang: (window.i18n && window.i18n.getLang) ? window.i18n.getLang() : '', htmlLang: document.documentElement.lang };
          })()`);
          const h1Html = fs.readFileSync(path.join(ROOT, 'games', g, 'lobby', 'index.html'), 'utf8').match(/<h1\b[^>]*>[\s\S]*?<\/h1>/)[0];
          if (lang === 'zh') {
            const expected = expectedH1TextFromDict(h1Html, dicts.zh).rendered;
            const errs = [];
            if (snap.norm !== expected) errs.push(`textContent=${JSON.stringify(snap.norm)} !== zh.json=${JSON.stringify(expected)}`);
            if (/[A-Za-z]{2,}/.test(snap.norm)) errs.push('含英文单词: ' + snap.norm);
            report(`h1-zh-CN:${g}`, errs.length === 0, errs.length ? errs.join(' | ') : { text: snap.norm, uiLang: snap.uiLang, htmlLang: snap.htmlLang });
          } else if (g !== 'chess') {
            const exp = expectedH1TextFromDict(h1Html, dicts[lang]).rendered;
            const expEn = expectedH1TextFromDict(h1Html, dicts.en).rendered;
            const errs = [];
            if (!snap.norm || snap.norm.includes('undefined')) errs.push('空或含 undefined: ' + snap.norm);
            if (snap.norm !== exp) errs.push(`textContent=${JSON.stringify(snap.norm)} !== ${lang}.json=${JSON.stringify(exp)}`);
            if (snap.norm === expEn) errs.push('回退英文原句: ' + snap.norm);
            if (!snap.hasEm) errs.push('缺少 <em> 子元素');
            report(`h1-${lang}:${g}`, errs.length === 0, errs.length ? errs.join(' | ') : { text: snap.norm });
          }
        }
      } catch (e) {
        report(`h1-${locale}:exception`, false, e.message);
      } finally {
        try { await cdp.send('Target.disposeBrowserContext', { browserContextId: ctx.browserContextId }); } catch {}
      }
    }
  } finally {
    await chrome.close();
    if (srv) srv.server.close();
  }
  const failed = RESULTS.filter((r) => !r.ok);
  console.log(`\n[h1-e2e] ${RESULTS.length - failed.length}/${RESULTS.length} passed`);
  if (failed.length) { console.log('FAILED_H1_CASES ' + failed.map((f) => f.name).join(', ')); process.exit(1); }
  console.log('ALL_LOBBY_H1_GREEN');
  process.exit(0);
}

main().catch((e) => { console.error('[h1-e2e] fatal:', e); process.exit(1); });

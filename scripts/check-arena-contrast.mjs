#!/usr/bin/env node
/**
 * check-arena-contrast.mjs — Board 真实可见 DOM 对比度与 Cookie 胶囊几何门禁（E0-02）
 *
 * 不再挂载合成 .arena-* 假探针，而是直接扫描真实页面渲染后的可见文本元素：
 *  - 沿祖先链做 alpha 合成得到有效背景色，按 WCAG 相对亮度判定
 *    （普通文本 ≥4.5:1；≥24px 或 ≥18.66px 粗体大字 ≥3:1；Cookie 按钮边框 ≥3:1）
 *  - 背景图 / 渐变复杂底上的文字记入 warnings（附实测 ratio），纯白/实色底严格卡线
 *  - Cookie 胶囊额外断言：文字/按钮对比度 ≥4.5、按钮热区 ≥44×44、与 HUD/Dock/#bd-board 零重叠、
 *    点击「接受」后写入 localStorage 且刷新不再弹出
 *
 * 用法：
 *   pnpm build && node scripts/check-arena-contrast.mjs            # 自动启动并回收 vite preview
 *   node scripts/check-arena-contrast.mjs --base-url=http://...    # 指定已运行的服务（或 Pages 预览域）
 * 环境变量：CHROME_BIN 指定浏览器路径；CONTRAST_REPORT 指定 JSON 报告输出路径。
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : null; }).filter(Boolean));
const REPORT_PATH = process.env.CONTRAST_REPORT || path.join(ROOT, '.arena-contrast-report.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 显式误报白名单（默认空；新增必须写明理由与对应 issue/任务卡）
const WHITELIST = [];

function findChrome(explicit) {
  const cands = [
    explicit, process.env.CHROME_BIN,
    process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : null,
    process.platform === 'win32' ? 'C:/Program Files/Microsoft/Edge/Application/msedge.exe' : null,
    process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : null,
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    const r = spawnSync('which', [cmd], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0];
  }
  throw new Error('找不到 Chrome/Edge/chromium，请传 --chrome=<path> 或 CHROME_BIN');
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

async function launchBrowser(chromePath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-contrast-'));
  const proc = spawn(chromePath, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
    `--user-data-dir=${dir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('浏览器启动超时: ' + stderr.slice(-400))), 25000);
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error('浏览器提前退出 code=' + code)); });
  });
  const port = Number(new URL(wsUrl).port);
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!target) await sleep(200);
  }
  if (!target) throw new Error('未找到 page target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pend.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  return { proc, dir, send, close: async () => { try { ws.close(); } catch {} try { proc.kill('SIGKILL'); } catch {} await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
}

/** 更干净的文本扫描 + Cookie 胶囊专项（纯函数注入页面执行） */
function scanAll() {
  function parseColor(str) {
    if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const m = str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[, /]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function composite(fg, bg) {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
    const f = (fc, bc) => (fc * fg.a + bc * bg.a * (1 - fg.a)) / a;
    return { r: f(fg.r, bg.r), g: f(fg.g, bg.g), b: f(fg.b, bg.b), a };
  }
  function lum(c) { const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
  function ratio(fg, bg) { const l1 = lum(fg), l2 = lum(bg); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function bgOf(el) {
    const layers = []; let complex = false; let node = el;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      const bg = parseColor(cs.backgroundColor);
      if (bg && bg.a > 0) layers.push(bg);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') complex = true;
      node = node.parentElement;
    }
    layers.push({ r: 11, g: 13, b: 26, a: 1 }); layers.reverse();
    let start = 0; for (let i = layers.length - 1; i >= 0; i--) if (layers[i].a >= 0.999) { start = i; break; }
    let acc = layers[start]; for (let i = start + 1; i < layers.length; i++) acc = composite(layers[i], acc);
    return { bg: acc, complex };
  }
  function selOf(el) {
    if (el.id) return '#' + el.id;
    const parts = []; let n = el;
    while (n && n.nodeType === 1 && n !== document.body && parts.length < 3) {
      let p = n.tagName.toLowerCase();
      const cls = [...n.classList].filter((c) => !/^(is-|has-)/.test(c)).slice(0, 2);
      if (cls.length) p += '.' + cls.join('.');
      parts.unshift(p); n = n.parentElement;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (r.right <= 1 || r.left >= window.innerWidth - 1) return false;
    if (r.bottom <= 0 || r.top >= window.innerHeight + 6000) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    return true;
  }
  function overlapArea(a, b) {
    if (!a || !b) return 0;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? Math.round(w * h) : 0;
  }
  const items = []; const warnings = [];
  let checked = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    if (el.closest('#duel-consent')) continue;
    const hasDirectText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length >= 2);
    if (!hasDirectText) continue;
    const cs = getComputedStyle(el);
    const fgRaw = parseColor(cs.color);
    if (!fgRaw) { warnings.push({ selector: selOf(el), kind: 'unparsed-color', color: cs.color }); continue; }
    const { bg, complex } = bgOf(el);
    const fg = fgRaw.a < 1 ? composite(fgRaw, bg) : fgRaw;
    const r = Number(ratio(fg, bg).toFixed(2));
    const fs = parseFloat(cs.fontSize) || 12; const fw = parseInt(cs.fontWeight, 10) || 400;
    const minRatio = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3 : 4.5;
    checked++;
    const row = { selector: selOf(el), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 36), ratio: r, minRatio, complexBg: complex, pass: r >= minRatio };
    if (!row.pass && complex) warnings.push({ ...row, kind: 'complex-bg-review' });
    else items.push(row);
  }
  items.sort((a, b) => a.ratio - b.ratio);

  let consent = null;
  const c = document.getElementById('duel-consent');
  if (c && visible(c)) {
    const cBg = bgOf(c);
    const textEl = c.querySelector('.dc-text');
    const textColorRaw = textEl ? parseColor(getComputedStyle(textEl).color) : null;
    const textRatio = textColorRaw ? Number(ratio(textColorRaw.a < 1 ? composite(textColorRaw, cBg.bg) : textColorRaw, cBg.bg).toFixed(2)) : 0;
    const cr = c.getBoundingClientRect();
    const rectObj = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: Math.round(r.width), h: Math.round(r.height) }; };
    const crObj = { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom };
    const targets = { hud: rectObj('header.arena-hud'), dock: rectObj('nav.arena-dock, .arena-dock'), board: rectObj('#bd-board, .bd-board') };
    const overlaps = {};
    for (const [k, t] of Object.entries(targets)) overlaps[k] = overlapArea(crObj, t);
    consent = {
      selector: '#duel-consent .dc-text',
      textColor: textEl ? getComputedStyle(textEl).color : null,
      pillBg: getComputedStyle(c).backgroundColor,
      contrastRatio: textRatio,
      rect: { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height) },
      overlaps,
      buttons: [...c.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
        const bgB = bgOf(b).bg; const fgB = parseColor(cs.color); const bd = parseColor(cs.borderTopColor);
        const btnRatio = fgB ? Number(ratio(fgB, bgB).toFixed(2)) : 0;
        const borderRatio = bd ? Number(ratio(bd, cBg.bg).toFixed(2)) : 0;
        return { cls: b.className, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, contrastRatio: btnRatio, borderContrastRatio: borderRatio, pass: r.width >= 44 && r.height >= 44 && btnRatio >= 4.5 && borderRatio >= 3 };
      }),
    };
  }
  return { dataArena: document.documentElement.getAttribute('data-arena'), checked, items: items.slice(0, 80), failing: items.filter((i) => !i.pass), warningsCount: warnings.length, sampleWarnings: warnings.slice(0, 5), consent };
}

const PAGES = [
  { name: 'match-chess', path: '/games/chess/?mode=ai', consent: true, geometry: true },
  { name: 'match-ttt', path: '/games/tictactoe/?mode=ai', consent: true, geometry: true },
  { name: 'match-reversi', path: '/games/reversi/?mode=ai', consent: true, geometry: true },
  { name: 'lobby-chess', path: '/games/chess/', consent: false, geometry: false },
  { name: 'home', path: '/', consent: false, geometry: false },
];
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 1440, height: 900 },
];

let previewProc = null;
let baseUrl = args['base-url'] || process.env.ARENA_BASE_URL || '';
const failures = [];
const report = { ok: false, baseUrl: '', pages: [], failures: [], warnings: [], persistence: null, startedAt: new Date().toISOString() };

try {
  const chromePath = findChrome(args.chrome);
  if (!baseUrl) {
    if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) throw new Error('dist/index.html 不存在，请先执行 pnpm build（或用 --base-url 指定预览地址）');
    const port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;
    previewProc = spawn(path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite'), ['preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let up = false;
    for (let i = 0; i < 50; i++) {
      try { const r = await fetch(`${baseUrl}/`); if (r.ok) { up = true; break; } } catch {}
      await sleep(200);
    }
    if (!up) throw new Error('vite preview 启动失败');
  }
  baseUrl = baseUrl.replace(/\/$/, '');
  report.baseUrl = baseUrl;

  const br = await launchBrowser(chromePath);
  try {
    await br.send('Page.enable'); await br.send('Runtime.enable');
    await br.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const pg of PAGES) {
      await br.send('Page.navigate', { url: 'about:blank' });
      await sleep(100);
      // 清 localStorage 让 Cookie 胶囊处于未决策态
      await br.send('Page.navigate', { url: baseUrl + pg.path });
      for (let i = 0; i < 50; i++) { await sleep(150); try { const r = await br.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; } catch {} }
      await br.send('Runtime.evaluate', { expression: 'try{localStorage.removeItem("duel_consent");}catch(e){} if(window.__duelAnalytics&&window.__duelAnalytics.showBanner)window.__duelAnalytics.showBanner();', returnByValue: true });
      await sleep(900);
      // 若页面还在 lobby 而加载了对局资源，确认非 match 页无误挂胶囊
      for (const vp of VIEWPORTS) {
        await br.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.width < 600 });
        await sleep(350);
        const r = await br.send('Runtime.evaluate', { expression: `(${scanAll.toString()})()`, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error('页面扫描异常: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
        const data = r.result.value;
        const tag = `${pg.name}@${vp.width}x${vp.height}`;
        report.pages.push({ page: pg.name, viewport: vp, dataArena: data.dataArena, checked: data.checked, minRatios: data.items.slice(0, 3), consent: data.consent, warningsCount: data.warningsCount, sampleWarnings: data.sampleWarnings });
        report.warnings.push(...data.sampleWarnings.map((w) => ({ ...w, at: tag })));
        for (const f of data.failing) {
          failures.push(`${tag} 文本对比度 ${f.ratio} < ${f.minRatio} 选择器=${f.selector} 文案="${f.text}"`);
        }
        if (data.consent) {
          const c = data.consent;
          if (c.contrastRatio < 4.5) failures.push(`${tag} Cookie .dc-text 对比度 ${c.contrastRatio} < 4.5（bg=${c.pillBg}, color=${c.textColor}）`);
          for (const b of c.buttons) if (!b.pass) failures.push(`${tag} Cookie 按钮 ${b.cls} 不合规: ${b.w}x${b.h} 字对比度=${b.contrastRatio} 边框对比度=${b.borderContrastRatio}`);
          if (pg.geometry) {
            for (const [k, area] of Object.entries(c.overlaps)) if (area > 0) failures.push(`${tag} Cookie 胶囊与 ${k} 重叠面积=${area}px²`);
          }
        }
      }
      if (pg.name === 'match-chess') {
        // Cookie 接受持久化复测（在 390x844 视口点击）
        await br.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await br.send('Runtime.evaluate', { expression: 'try{localStorage.removeItem("duel_consent");}catch(e){} if(window.__duelAnalytics)window.__duelAnalytics.showBanner();' });
        await sleep(200);
        await br.send('Runtime.evaluate', { expression: 'document.querySelector("#duel-consent .dc-accept")?.click()' });
        await sleep(300);
        const afterClick = (await br.send('Runtime.evaluate', { expression: 'JSON.stringify({ls:localStorage.getItem("duel_consent"),inDom:!!document.getElementById("duel-consent")})', returnByValue: true })).result.value;
        await br.send('Page.reload');
        for (let i = 0; i < 50; i++) { await sleep(150); try { const r = await br.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; } catch {} }
        await sleep(2000);
        const afterReload = (await br.send('Runtime.evaluate', { expression: 'JSON.stringify({ls:localStorage.getItem("duel_consent"),inDom:!!document.getElementById("duel-consent")})', returnByValue: true })).result.value;
        report.persistence = { afterClick: JSON.parse(afterClick || '{}'), afterReload: JSON.parse(afterReload || '{}') };
        if (report.persistence.afterClick.ls !== 'granted' || report.persistence.afterClick.inDom !== false) failures.push('点击接受后未写入 duel_consent=granted 或未移除胶囊');
        if (report.persistence.afterReload.inDom !== false) failures.push('刷新后 Cookie 胶囊再次弹出（持久化失败）');
      }
    }
  } finally {
    await br.close();
  }

  // 白名单过滤（显式登记才允许）
  const finalFailures = failures.filter((f) => !WHITELIST.some((w) => f.includes(w.match)));
  report.failures = finalFailures;
  report.ok = finalFailures.length === 0;
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ ok: report.ok, baseUrl: report.baseUrl, checkedPages: report.pages.length, failures: report.failures, warningsCount: report.warnings.length, persistence: report.persistence, sampleMinRatios: report.pages.map((p) => ({ page: p.page, vp: p.viewport.width, min: p.minRatios?.[0]?.ratio, consent: p.consent?.contrastRatio })) }, null, 2));
  console.log(`[contrast-gate] 完整 JSON 报告已写入 ${REPORT_PATH}`);
} catch (err) {
  report.failures = [String(err && err.stack ? err.stack : err)];
  try { fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8'); } catch {}
  console.error('[contrast-gate] 运行失败:', err && err.stack ? err.stack : err);
} finally {
  if (previewProc) { try { previewProc.kill('SIGTERM'); } catch {} }
}
process.exit(report.ok ? 0 : 1);

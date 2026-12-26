import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  canUseArenaFullscreen, toggleArenaFullscreen,
  canUseHaptics, isHapticsEnabled, setHapticsEnabled, hapticTick,
} from '../src/shared/arena-capabilities.ts';
import { createBoardCapabilitySheetItems } from '../src/shared/arena-board-shell.ts';
import {
  PWA_INSTALL_DISMISS_KEY, PWA_INSTALL_DISMISS_MS,
  isStandaloneMode, isProtectedInviteLanding, isDismissedRecently,
  shouldShowInstallPrompt, getInstallNudgeCopy, initPwaInstallNudge,
} from '../src/shared/pwa-install-nudge.ts';

const read = (rel: string) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function fakeWin(opts: { vibrate?: ((ms: number) => boolean) | null; stored?: Record<string, string>; reduce?: boolean } = {}) {
  const store = new Map<string, string>(Object.entries(opts.stored || {}));
  const nav: Record<string, unknown> = { userAgent: 'Mozilla/5.0' };
  if (opts.vibrate !== null && opts.vibrate !== undefined) nav.vibrate = opts.vibrate;
  else if (opts.vibrate === undefined && 'vibrate' in (globalThis as Record<string, unknown>) === false) {
    // default keep absent unless explicitly supplied
    delete nav.vibrate;
  }
  return {
    navigator: nav,
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    },
    matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') ? Boolean(opts.reduce) : false }),
    _store: store,
  } as unknown as Window;
}

test('T9 BD manifest 全部 7 个 start_url 浅色首屏冷纸 #F4F5F9 协调且仅 3 个 PNG 图标', () => {
  const files = ['', '.zh', '.en', '.ja', '.es', '.fr', '.de'].map((s) => `public/manifest${s}.webmanifest`);
  for (const f of files) {
    const j = JSON.parse(read(f));
    assert.equal(j.background_color, '#F4F5F9', `${f} background_color`);
    assert.equal(j.theme_color, '#F4F5F9', `${f} theme_color`);
    assert.equal(j.icons.length, 3, `${f} 图标数量`);
    assert.ok(j.icons.every((i: { src: string }) => i.src.startsWith('/icon-') && i.src.endsWith('.png')), `${f} 不得有 data SVG emoji 图标`);
    assert.ok(typeof j.start_url === 'string' && j.start_url.startsWith('/'), `${f} start_url 保留`);
  }
});

test('T9 BD Fullscreen 仅特性检测通过且 try/catch 捕获同步与 Promise 拒绝', async () => {
  const calls: string[] = [];
  const docOk = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => { calls.push('req'); return Promise.resolve(); } },
  } as unknown as Document;
  assert.equal(canUseArenaFullscreen(docOk), true);
  toggleArenaFullscreen(docOk);
  assert.deepEqual(calls, ['req']);

  assert.equal(canUseArenaFullscreen({ ...docOk, fullscreenEnabled: false } as Document), false);
  assert.equal(canUseArenaFullscreen({ documentElement: {} } as unknown as Document), false);
  assert.equal(canUseArenaFullscreen({ fullscreenEnabled: true, documentElement: { requestFullscreen: null } } as unknown as Document), false);

  let syncThrowCaught = true;
  const docThrow = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => { throw new Error('SecurityError sync'); } },
  } as unknown as Document;
  try { toggleArenaFullscreen(docThrow); } catch { syncThrowCaught = false; }
  assert.equal(syncThrowCaught, true);

  const docReject = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.reject(new Error('NotAllowedError reject')) },
  } as unknown as Document;
  toggleArenaFullscreen(docReject);
  await new Promise((r) => setTimeout(r, 10));
});

test('T9 BD Haptics 特性检测 + 12ms 单震 + 静音/低动效联动 + Sheet 项按能力裁剪', () => {
  const pulses: number[] = [];
  const win = fakeWin({ vibrate: (ms: number) => { pulses.push(ms); return true; } });
  assert.equal(canUseHaptics(win), true);
  assert.equal(hapticTick(win, 12), true);
  assert.deepEqual(pulses, [12]);

  // 关闭触感后不震
  setHapticsEnabled(win, false);
  assert.equal(isHapticsEnabled(win), false);
  assert.equal(hapticTick(win, 12), false);
  setHapticsEnabled(win, true);

  // 低动效（localStorage 或 data-motion）不震
  const winLs = fakeWin({ vibrate: (ms: number) => { pulses.push(ms); return true; }, stored: { 'arena-motion': 'reduced' } });
  assert.equal(hapticTick(winLs, 12), false);
  const winAttr = fakeWin({ vibrate: (ms: number) => { pulses.push(ms); return true; } });
  (winAttr as unknown as { document: unknown }).document = {
    documentElement: { getAttribute: (k: string) => (k === 'data-motion' ? 'reduced' : null) },
  };
  assert.equal(hapticTick(winAttr, 12, (winAttr as unknown as { document: Document }).document), false);
  assert.equal(pulses.length, 1, '只有开启时的一次 12ms 震动生效');

  const docWithFs = { fullscreenEnabled: true, fullscreenElement: null, documentElement: { requestFullscreen: () => Promise.resolve() } } as unknown as Document;
  const t = (k: string) => `t:${k}`;
  const both = createBoardCapabilitySheetItems({ doc: docWithFs, win, t });
  assert.deepEqual(both.map((i) => i.id), ['fullscreen', 'haptics']);
  assert.equal(both[1].closeOnSelect, false);

  const noApisWin = { ...fakeWin({ vibrate: null }), navigator: {} } as unknown as Window;
  const none = createBoardCapabilitySheetItems({ doc: { documentElement: {} } as unknown as Document, win: noApisWin, t });
  assert.deepEqual(none, [], 'API 全缺失时不渲染任何菜单项（非置灰）');
});

test('T9 BD 安装提示判定：standalone / ?room= / ?c= / /j/ / arena=0 / 0 局 / 30 天关闭记忆', () => {
  const base = { standalone: false, protectedLanding: false, completedGames: 1, now: 1000000000000, dismissedAt: 0 };
  assert.equal(shouldShowInstallPrompt(base), true);
  assert.equal(shouldShowInstallPrompt({ ...base, standalone: true }), false);
  assert.equal(shouldShowInstallPrompt({ ...base, protectedLanding: true }), false);
  assert.equal(shouldShowInstallPrompt({ ...base, completedGames: 0 }), false);
  assert.equal(shouldShowInstallPrompt({ ...base, installedThisSession: true }), false);
  assert.equal(isDismissedRecently(base.now - 1000, base.now), true);
  assert.equal(shouldShowInstallPrompt({ ...base, dismissedAt: base.now - (29 * 24 * 3600 * 1000) }), false);
  assert.equal(shouldShowInstallPrompt({ ...base, dismissedAt: base.now - PWA_INSTALL_DISMISS_MS - 1 }), true);

  assert.equal(isProtectedInviteLanding({ search: '?room=ABC123', pathname: '/train' }), true);
  assert.equal(isProtectedInviteLanding({ search: '?c=XYZ', pathname: '/' }), true);
  assert.equal(isProtectedInviteLanding({ search: '', pathname: '/j/ABC123' }), true);
  assert.equal(isProtectedInviteLanding({ search: '?arena=0', pathname: '/' }), true);
  assert.equal(isProtectedInviteLanding({ search: '?lang=de', pathname: '/' }), false);

  const stStandalone = { matchMedia: (q: string) => ({ matches: q.includes('display-mode: standalone') }), navigator: {} } as unknown as Window;
  assert.equal(isStandaloneMode(stStandalone), true);
  const stIos = { matchMedia: () => ({ matches: false }), navigator: { standalone: true } } as unknown as Window;
  assert.equal(isStandaloneMode(stIos), true);
  const stNormal = { matchMedia: () => ({ matches: false }), navigator: {} } as unknown as Window;
  assert.equal(isStandaloneMode(stNormal), false);
});

test('T9 BD 安装提示文案：无 beforeinstallprompt 给静态说明而非假按钮且 6 语齐全无 emoji', () => {
  for (const lang of ['en', 'zh', 'ja', 'es', 'fr', 'de']) {
    const withEv = getInstallNudgeCopy(lang, true, false);
    const noEv = getInstallNudgeCopy(lang, false, false);
    assert.ok(withEv.message.trim().length > 0 && noEv.message.trim().length > 0);
    assert.notEqual(withEv.message, noEv.message, `${lang} 有无安装事件文案应区分`);
    assert.ok(withEv.actionLabel.trim().length > 0);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(withEv.message + noEv.message + withEv.actionLabel), `${lang} 无彩色 emoji`);
  }
  assert.equal(PWA_INSTALL_DISMISS_KEY, 'arena-pwa-install-dismissed-at');
});

test('T9 BD 行为回归：横幅先挂载后晚到 beforeinstallprompt 幂等补安装按钮且无自循环', async () => {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const observers = new Set<{ cb: (rs: Array<{ target: unknown }>) => void; targets: unknown[] }>();
  class FakeMO {
    cb: (rs: Array<{ target: unknown }>) => void; targets: unknown[] = [];
    constructor(cb: (rs: Array<{ target: unknown }>) => void) { this.cb = cb; observers.add(this as never); }
    observe(t: unknown) { this.targets.push(t); }
    disconnect() { observers.delete(this as never); }
  }
  const notify = (target: unknown) => {
    for (const mo of Array.from(observers)) {
      if (mo.targets.some((t) => t === target || (t as { contains: (n: unknown) => boolean }).contains(target))) mo.cb([{ target }]);
    }
  };
  const mk = (tag: string): Record<string, unknown> => {
    const el: Record<string, unknown> = {
      tagName: tag.toUpperCase(), nodeType: 1, children: [] as Record<string, unknown>[], parentNode: null, parentElement: null,
      attrs: {} as Record<string, string>, hidden: false, isConnected: true, type: '', title: '',
      _cls: '', _txt: '', _listeners: {} as Record<string, Array<(e: unknown) => void>>,
    };
    Object.defineProperty(el, 'className', { get() { return el._cls; }, set(v) { el._cls = String(v); notify(el); } });
    Object.defineProperty(el, 'textContent', { get() { return el._txt; }, set(v) { el._txt = String(v); notify(el); } });
    el.setAttribute = (k: string, v: string) => { (el.attrs as Record<string, string>)[k] = String(v); if (k === 'class') el._cls = String(v); notify(el); };
    el.getAttribute = (k: string) => (el.attrs as Record<string, string>)[k] ?? null;
    el.addEventListener = (k: string, fn: (e: unknown) => void) => { const m = el._listeners as Record<string, Array<(e: unknown) => void>>; (m[k] ||= []).push(fn); };
    el.appendChild = (c: Record<string, unknown>) => { c.parentNode = el; c.parentElement = el; (el.children as unknown[]).push(c); notify(el); return c; };
    el.append = (...cs: Array<Record<string, unknown>>) => { cs.forEach((c) => (el.appendChild as (x: unknown) => void)(c)); };
    el.insertBefore = (c: Record<string, unknown>, ref: Record<string, unknown>) => {
      const arr = el.children as Record<string, unknown>[]; const i = arr.indexOf(ref);
      if (i < 0) arr.push(c); else arr.splice(i, 0, c);
      c.parentNode = el; c.parentElement = el; notify(el); return c;
    };
    el.removeChild = (c: Record<string, unknown>) => { el.children = (el.children as unknown[]).filter((x) => x !== c); c.parentNode = null; notify(el); return c; };
    el.remove = () => { if (el.parentNode) (el.parentNode as Record<string, unknown> & { removeChild: (n: unknown) => void }).removeChild(el); };
    el.contains = (n: unknown) => n === el || (el.children as Array<Record<string, unknown>>).some((c) => (c.contains as (x: unknown) => boolean)(n));
    el.click = () => { const m = el._listeners as Record<string, Array<(e: unknown) => void>>; (m.click || []).forEach((f) => f({ stopPropagation() {} })); };
    const match = (n: Record<string, unknown>, sel: string) => {
      if (sel.startsWith('.')) return String(n._cls).split(/\s+/).includes(sel.slice(1));
      const am = sel.match(/^([a-z]+)?\[([^\]]+)\]$/i);
      if (am) return (!am[1] || n.tagName === am[1].toUpperCase()) && (am[2] in (n.attrs as Record<string, string>));
      return n.tagName === sel.toUpperCase();
    };
    el.querySelectorAll = (sel: string) => {
      const out: unknown[] = [];
      const walk = (n: Record<string, unknown>) => { (n.children as Array<Record<string, unknown>>).forEach((c) => { if (match(c, sel)) out.push(c); walk(c); }); };
      walk(el); return out;
    };
    el.querySelector = (sel: string) => (el.querySelectorAll as (s: string) => unknown[])(sel)[0] || null;
    return el;
  };
  const htmlEl = mk('html'); htmlEl.getAttribute = (k: string) => (k === 'lang' ? 'zh' : null);
  const doc = {
    documentElement: htmlEl, head: mk('head'), body: mk('body'), defaultView: null,
    createElement: (tag: string) => mk(tag),
    querySelector: (sel: string) => (doc.head.querySelector as (s: string) => unknown)(sel),
  };
  (doc.defaultView as unknown) = null;
  const store = new Map<string, string>();
  const win = {
    document: doc, location: { search: '', pathname: '/games/tictactoe/' },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, String(v)) },
    navigator: { userAgent: 'node-test' }, matchMedia: () => ({ matches: false }), MutationObserver: FakeMO,
    addEventListener: (k: string, fn: (e: unknown) => void) => { (listeners.get(k) || listeners.set(k, []).get(k)!).push(fn); },
    removeEventListener: () => {},
  };
  const card = mk('div'); (doc.body.appendChild as (c: unknown) => void)(card);
  const prevMO = (globalThis as Record<string, unknown>).MutationObserver;
  (globalThis as Record<string, unknown>).MutationObserver = FakeMO;
  const handle = initPwaInstallNudge({ win: win as never, doc: doc as never, resolveHost: () => ({ container: card as never, appendTarget: card as never }) });
  (globalThis as Record<string, unknown>).MutationObserver = prevMO;
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(handle.isShown(), true);
  assert.equal(handle.hasDeferredPrompt(), false);
  assert.equal((card.querySelector as (s: string) => unknown)('.pwa-nudge-install'), null, '无 BIP 时无安装按钮');

  // 晚到 beforeinstallprompt：横幅已挂载，应补出安装按钮
  let promptCalls = 0;
  const fakeEv = { preventDefault() {}, prompt: () => { promptCalls++; return Promise.resolve(); }, userChoice: Promise.resolve({ outcome: 'accepted' }) };
  for (const fn of listeners.get('beforeinstallprompt') || []) fn(fakeEv);
  await new Promise((r) => setTimeout(r, 20));
  const installBtn = (card.querySelector as (s: string) => unknown)('.pwa-nudge-install') as { click: () => void; textContent: string } | null;
  assert.ok(installBtn && installBtn.textContent === '安装', '晚到 BIP 后应出现中文安装按钮');
  assert.equal(promptCalls, 0, '未点击不调 prompt');

  // 幂等与无自循环
  const bEl = (card.querySelector as (s: string) => unknown)('[data-t9-pwa-nudge]') as Record<string, unknown>;
  let internal = 0;
  const probe = { cb: (rs: Array<{ target: unknown }>) => { internal += rs.filter((r) => (bEl.contains as (x: unknown) => boolean)(r.target)).length; }, targets: [] as unknown[] };
  observers.add(probe); probe.targets.push(bEl);
  for (let i = 0; i < 30; i++) handle.refresh();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(internal, 0, '已挂载横幅 30 次 refresh 内部 mutation 必须为 0');

  installBtn!.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(promptCalls, 1, '点击一次只调一次 prompt');
  handle.destroy();
});

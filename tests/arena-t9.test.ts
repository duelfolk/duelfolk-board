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
  shouldShowInstallPrompt, getInstallNudgeCopy,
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

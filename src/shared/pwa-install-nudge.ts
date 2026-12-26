/**
 * BoardDuel · T9 结算页非阻断 PWA 安装轻提示（非锁模块）
 * 规则（对齐 phase2 §2.4 / phase3 §3.5）：
 *  - 仅同时满足：非 standalone + 已完成 ≥1 局（命中真实结算卡）+ 非邀请/房间落地（?room= / ?c= / /j/ / ?arena=0）
 *    + 未被关闭（localStorage 记忆 30 天）
 *  - 有 beforeinstallprompt 才渲染「安装」按钮并调原生 prompt()；无该事件（iOS / 非 Chromium）
 *    渲染静态说明文案，绝不放假按钮、绝不自动弹原生安装框
 *  - 以 in-flow 节点追加在结算卡内部最底部（按钮组之后），不 fixed 覆盖再来一局/主 CTA，无 backdrop-filter
 */

export const PWA_INSTALL_DISMISS_KEY = 'arena-pwa-install-dismissed-at';
export const PWA_INSTALL_DISMISS_MS = 30 * 24 * 60 * 60 * 1000;

export interface PwaInstallDecisionInput {
  standalone: boolean;
  protectedLanding: boolean;
  completedGames: number;
  now: number;
  dismissedAt: number;
  installedThisSession?: boolean;
  windowMs?: number;
}

export interface PwaResultHost {
  container: HTMLElement;
  appendTarget: HTMLElement;
}

export interface PwaNudgeCopy {
  message: string;
  actionLabel: string;
  closeLabel: string;
  regionLabel: string;
}

const PITCH_MAP: Record<string, string> = {
  en: 'Add to Home Screen for fullscreen play',
  zh: '添加到主屏幕，全屏畅玩',
  ja: 'ホーム画面に追加して全画面でプレイ',
  es: 'Añadir a pantalla de inicio para jugar a pantalla completa',
  fr: 'Ajouter à l’écran d’accueil pour jouer en plein écran',
  de: 'Zum Home-Bildschirm für Vollbild hinzufügen',
};

const HINT_MAP: Record<string, string> = {
  en: 'Use browser menu → Add to Home Screen',
  zh: '浏览器菜单 →「添加到主屏幕」',
  ja: 'ブラウザのメニュー →「ホーム画面に追加」',
  es: 'Menú del navegador → «Añadir a pantalla de inicio»',
  fr: 'Menu du navigateur → « Ajouter à l’écran d’accueil »',
  de: 'Browser-Menü → „Zum Home-Bildschirm“',
};

const IOS_HINT_MAP: Record<string, string> = {
  en: 'Tap Share → Add to Home Screen',
  zh: '点分享 →「添加到主屏幕」',
  ja: '共有ボタン →「ホーム画面に追加」',
  es: 'Compartir → «Añadir a pantalla de inicio»',
  fr: 'Partager → « Ajouter à l’écran d’accueil »',
  de: 'Teilen → „Zum Home-Bildschirm“',
};

const ACTION_MAP: Record<string, string> = {
  en: 'Install', zh: '安装', ja: '追加', es: 'Instalar', fr: 'Installer', de: 'Installieren',
};
const CLOSE_MAP: Record<string, string> = {
  en: 'Close', zh: '关闭', ja: '閉じる', es: 'Cerrar', fr: 'Fermer', de: 'Schließen',
};

export function normalizeInstallLang(raw: string | null | undefined): string {
  const short = String(raw || '').toLowerCase().slice(0, 2);
  return PITCH_MAP[short] ? short : 'en';
}

export function isIosDevice(nav: Navigator | null | undefined): boolean {
  try {
    if (!nav) return false;
    if (/iphone|ipad|ipod/i.test(String(nav.userAgent || ''))) return true;
    return nav.platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1;
  } catch {
    return false;
  }
}

export function isStandaloneMode(win: Window): boolean {
  try {
    if (win.navigator && (win.navigator as unknown as { standalone?: boolean }).standalone === true) return true;
  } catch { /* noop */ }
  try {
    return typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

export function isProtectedInviteLanding(loc: { search?: string; pathname?: string } | null | undefined): boolean {
  if (!loc) return true;
  try {
    const q = new URLSearchParams(loc.search || '');
    const p = String(loc.pathname || '');
    return q.has('room') || q.has('c') || p.startsWith('/j/') || q.get('arena') === '0';
  } catch {
    return true;
  }
}

export function isDismissedRecently(dismissedAt: number, now: number, windowMs: number = PWA_INSTALL_DISMISS_MS): boolean {
  if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
  return now - dismissedAt < windowMs;
}

export function shouldShowInstallPrompt(input: PwaInstallDecisionInput): boolean {
  if (input.standalone || input.protectedLanding) return false;
  if (input.installedThisSession) return false;
  if (!(input.completedGames >= 1)) return false;
  return !isDismissedRecently(input.dismissedAt, input.now, input.windowMs);
}

export function getInstallNudgeCopy(langRaw: string, canPrompt: boolean, ios: boolean): PwaNudgeCopy {
  const lang = normalizeInstallLang(langRaw);
  return {
    message: canPrompt ? PITCH_MAP[lang] : (ios ? IOS_HINT_MAP[lang] : HINT_MAP[lang]),
    actionLabel: ACTION_MAP[lang],
    closeLabel: CLOSE_MAP[lang],
    regionLabel: PITCH_MAP[lang],
  };
}

export function readDismissedAt(storage: Pick<Storage, 'getItem'> | null | undefined): number {
  try {
    if (!storage) return 0;
    const raw = storage.getItem(PWA_INSTALL_DISMISS_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function writeDismissedAt(storage: Pick<Storage, 'setItem'> | null | undefined, now: number): void {
  try {
    if (storage) storage.setItem(PWA_INSTALL_DISMISS_KEY, String(now));
  } catch { /* 隐私模式忽略 */ }
}

interface BeforeInstallPromptLike {
  prompt: () => Promise<void> | void;
  userChoice?: Promise<{ outcome?: string } | undefined>;
}

export interface PwaInstallNudgeOptions {
  win?: Window;
  doc?: Document;
  variant?: 'dark' | 'light';
  resolveHost?: (doc: Document) => PwaResultHost | null;
}

export interface PwaInstallNudgeHandle {
  refresh: () => void;
  isShown: () => boolean;
  hasDeferredPrompt: () => boolean;
  destroy: () => void;
}

const handles = new WeakMap<Window, PwaInstallNudgeHandle>();

const CLOSE_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function defaultBdResolveHost(doc: Document): PwaResultHost | null {
  const ids = ['ch-end', 'go-end', 'tt-end', 'c4-end', 'rv-end', 'ck-end', 'xq-end'];
  for (const id of ids) {
    const el = doc.getElementById(id) as HTMLElement | null;
    if (!el || el.hidden) continue;
    try {
      const cs = doc.defaultView ? doc.defaultView.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) continue;
    } catch { /* noop */ }
    return { container: el, appendTarget: (el.querySelector('.go-endbar') as HTMLElement | null) || el };
  }
  return null;
}

function injectNudgeStyles(doc: Document): void {
  if (doc.querySelector('style[data-pwa-install-style]')) return;
  const style = doc.createElement('style');
  style.setAttribute('data-pwa-install-style', '1');
  style.textContent = [
    '.pwa-install-nudge{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 10px;width:100%;max-width:100%;box-sizing:border-box;margin-top:14px;padding:10px 12px;border-radius:16px;font-size:13px;line-height:1.45;font-weight:500;text-align:left;box-shadow:none;}',
    '.pwa-install-nudge.is-light{background:var(--surface,#FFFFFF);color:var(--text,#1E1B39);border:1px solid var(--border,rgba(30,27,57,.14));}',
    '.pwa-install-nudge.is-dark{background:rgba(18,19,31,.94);color:#F4F5F9;border:1px solid rgba(255,255,255,.16);}',
    '.pwa-install-nudge .pwa-nudge-msg{flex:1 1 150px;min-width:0;overflow-wrap:anywhere;}',
    '.pwa-install-nudge .pwa-nudge-install{flex:0 0 auto;min-height:40px;padding:8px 14px;border-radius:999px;border:0;font:inherit;font-weight:700;cursor:pointer;touch-action:manipulation;background:#4F46E5;color:#FFFFFF;}',
    '.pwa-install-nudge.is-dark .pwa-nudge-install{background:#818CF8;color:#12131F;}',
    '.pwa-install-nudge .pwa-nudge-close{flex:0 0 auto;width:44px;height:44px;margin:-8px -8px -8px 0;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:0;border-radius:12px;color:inherit;opacity:.78;cursor:pointer;touch-action:manipulation;}',
    '.pwa-install-nudge .pwa-nudge-close:focus-visible,.pwa-install-nudge .pwa-nudge-install:focus-visible{outline:2px solid currentColor;outline-offset:2px;}',
  ].join('');
  (doc.head || doc.documentElement).appendChild(style);
}

export function initPwaInstallNudge(opts: PwaInstallNudgeOptions = {}): PwaInstallNudgeHandle | null {
  const win = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!win || !doc || !doc.body) return null;
  const existing = handles.get(win);
  if (existing) return existing;

  const variant = opts.variant === 'dark' ? 'dark' : 'light';
  const resolveHost = opts.resolveHost || defaultBdResolveHost;
  let deferred: BeforeInstallPromptLike | null = null;
  let installedThisSession = false;
  let banner: HTMLDivElement | null = null;
  let mountedContainer: HTMLElement | null = null;
  let promptBusy = false;
  let scheduled = false;
  let destroyed = false;

  const removeBanner = (): void => {
    if (banner && banner.parentElement) banner.parentElement.removeChild(banner);
    banner = null;
    mountedContainer = null;
  };

  const getLang = (): string => {
    try {
      const w = win as unknown as { i18n?: { getLang?: () => string } };
      if (w.i18n && typeof w.i18n.getLang === 'function') {
        const v = w.i18n.getLang();
        if (v) return String(v);
      }
    } catch { /* noop */ }
    return doc.documentElement.getAttribute('lang') || 'en';
  };

  const paintBannerText = (): void => {
    if (!banner || !banner.isConnected) return;
    const b = banner;
    const canPrompt = Boolean(deferred) && !promptBusy;
    const copy = getInstallNudgeCopy(getLang(), canPrompt, isIosDevice(win.navigator));
    const msgEl = b.querySelector('.pwa-nudge-msg') as HTMLElement | null;
    if (msgEl && msgEl.textContent !== copy.message) msgEl.textContent = copy.message;
    if (b.getAttribute('aria-label') !== copy.regionLabel) b.setAttribute('aria-label', copy.regionLabel);
    const cb = b.querySelector('.pwa-nudge-close') as HTMLButtonElement | null;
    if (cb && cb.getAttribute('aria-label') !== copy.closeLabel) {
      cb.setAttribute('aria-label', copy.closeLabel); cb.title = copy.closeLabel;
    }
    const oldAct = b.querySelector('.pwa-nudge-install') as HTMLButtonElement | null;
    if (canPrompt) {
      if (!oldAct) {
        const act = doc.createElement('button');
        act.type = 'button';
        act.className = 'pwa-nudge-install';
        act.setAttribute('data-t9-pwa-action', 'install');
        act.textContent = copy.actionLabel;
        act.addEventListener('click', () => { void runInstall(); });
        if (cb && cb.parentNode === b) b.insertBefore(act, cb); else b.appendChild(act);
      } else if (oldAct.textContent !== copy.actionLabel) {
        oldAct.textContent = copy.actionLabel;
      }
    } else if (oldAct) {
      oldAct.remove();
    }
  };

  const refresh = (): void => {
    if (destroyed || !doc.body) return;
    let host: PwaResultHost | null = null;
    try { host = resolveHost(doc); } catch { host = null; }

    if (banner) {
      if (!host || banner.parentElement !== host.appendTarget || mountedContainer !== host.container) removeBanner();
      else { paintBannerText(); return; } /* 已挂载且仍在当前结算卡底部：幂等同步晚到的 BIP 按钮 */
    }
    if (!host || installedThisSession) return;

    let standalone = false;
    try { standalone = isStandaloneMode(win); } catch { standalone = false; }
    const canShow = shouldShowInstallPrompt({
      standalone,
      protectedLanding: isProtectedInviteLanding(win.location),
      completedGames: 1,
      now: Date.now(),
      dismissedAt: readDismissedAt(win.localStorage),
      installedThisSession,
    });
    if (!canShow) return;

    injectNudgeStyles(doc);
    const el = doc.createElement('div');
    el.className = `pwa-install-nudge is-${variant}`;
    el.setAttribute('data-t9-pwa-nudge', '1');
    el.setAttribute('role', 'region');

    const msg = doc.createElement('span');
    msg.className = 'pwa-nudge-msg';

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pwa-nudge-close';
    closeBtn.setAttribute('data-t9-pwa-close', '1');
    closeBtn.innerHTML = CLOSE_SVG;

    const paintText = (): void => {
      const canPrompt = Boolean(deferred) && !promptBusy;
      const copy = getInstallNudgeCopy(getLang(), canPrompt, isIosDevice(win.navigator));
      msg.textContent = copy.message;
      el.setAttribute('aria-label', copy.regionLabel);
      closeBtn.setAttribute('aria-label', copy.closeLabel);
      closeBtn.setAttribute('title', copy.closeLabel);
      const oldAct = el.querySelector('.pwa-nudge-install');
      if (canPrompt) {
        if (!oldAct) {
          const act = doc.createElement('button');
          act.type = 'button';
          act.className = 'pwa-nudge-install';
          act.setAttribute('data-t9-pwa-action', 'install');
          act.textContent = copy.actionLabel;
          act.addEventListener('click', () => { void runInstall(); });
          el.insertBefore(act, closeBtn);
        } else {
          (oldAct as HTMLButtonElement).textContent = copy.actionLabel;
        }
      } else if (oldAct) {
        oldAct.remove();
      }
    };

    closeBtn.addEventListener('click', () => {
      writeDismissedAt(win.localStorage, Date.now());
      removeBanner();
    });

    el.append(msg, closeBtn);
    host.appendTarget.appendChild(el);
    banner = el;
    mountedContainer = host.container;
    paintText();
  };

  async function runInstall(): Promise<void> {
    const ev = deferred;
    if (!ev || promptBusy || destroyed) return;
    promptBusy = true;
    deferred = null;
    try {
      await ev.prompt();
      if (ev.userChoice) await ev.userChoice;
    } catch { /* 用户取消或浏览器拒绝均静默 */ }
    promptBusy = false;
    removeBanner();
    refresh();
  }

  const schedule = (): void => {
    if (scheduled || destroyed) return;
    scheduled = true;
    Promise.resolve().then(() => {
      scheduled = false;
      try { refresh(); } catch { /* 绝不抛出 */ }
    });
  };

  const onBeforeInstall = (ev: Event): void => {
    try { ev.preventDefault(); } catch { /* noop */ }
    deferred = ev as unknown as BeforeInstallPromptLike;
    schedule();
  };
  const onInstalled = (): void => {
    installedThisSession = true;
    deferred = null;
    removeBanner();
  };

  win.addEventListener('beforeinstallprompt', onBeforeInstall);
  win.addEventListener('appinstalled', onInstalled);
  const onLang = (): void => {
    if (banner) {
      const copy = getInstallNudgeCopy(getLang(), Boolean(deferred) && !promptBusy, isIosDevice(win.navigator));
      const msgEl = banner.querySelector('.pwa-nudge-msg') as HTMLElement | null;
      if (msgEl) msgEl.textContent = copy.message;
      closeBtnLabelUpdate();
    } else {
      schedule();
    }
  };
  const closeBtnLabelUpdate = (): void => {
    if (!banner) return;
    const copy = getInstallNudgeCopy(getLang(), Boolean(deferred) && !promptBusy, isIosDevice(win.navigator));
    const cb = banner.querySelector('.pwa-nudge-close') as HTMLButtonElement | null;
    if (cb) { cb.setAttribute('aria-label', copy.closeLabel); cb.title = copy.closeLabel; }
    const act = banner.querySelector('.pwa-nudge-install') as HTMLButtonElement | null;
    if (act) act.textContent = copy.actionLabel;
  };
  win.addEventListener('i18n:change', onLang);
  win.addEventListener('i18n:ready', onLang);

  const observer = new MutationObserver(() => schedule());
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });

  const handle: PwaInstallNudgeHandle = {
    refresh: () => refresh(),
    isShown: () => Boolean(banner && banner.isConnected),
    hasDeferredPrompt: () => Boolean(deferred),
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      win.removeEventListener('beforeinstallprompt', onBeforeInstall);
      win.removeEventListener('appinstalled', onInstalled);
      win.removeEventListener('i18n:change', onLang);
      win.removeEventListener('i18n:ready', onLang);
      removeBanner();
      handles.delete(win);
      try { delete (win as unknown as Record<string, unknown>).__arenaPwaNudge; } catch { /* noop */ }
    },
  };
  handles.set(win, handle);
  try { (win as unknown as Record<string, unknown>).__arenaPwaNudge = handle; } catch { /* noop */ }
  schedule();
  return handle;
}

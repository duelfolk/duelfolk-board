/**
 * BoardDuel · T9 设备能力检测与轻触感工具（纯 TS 非锁模块，可在 Node strip-types 直接单测）
 * - Fullscreen：仅当 requestFullscreen 在 documentElement 上且未被浏览器禁用时可渲染入口
 * - Haptics：仅当 navigator.vibrate 存在时显示开关；单次 10–15ms 轻震，低动效下强制静默
 */
export const HAPTICS_STORAGE_KEY = 'arena-haptics';
export const MOTION_PREF_STORAGE_KEY = 'arena-motion';

export interface CapabilityStrings {
  haptics: string;
}

const CAP_STRINGS: Record<string, CapabilityStrings> = {
  en: { haptics: 'Haptic feedback' },
  zh: { haptics: '触感反馈' },
  ja: { haptics: '触覚フィードバック' },
  es: { haptics: 'Vibración háptica' },
  fr: { haptics: 'Vibration haptique' },
  de: { haptics: 'Haptisches Feedback' },
};

export function canUseArenaFullscreen(doc: Document | null | undefined): boolean {
  if (!doc || !doc.documentElement) return false;
  try {
    if (!('requestFullscreen' in doc.documentElement)) return false;
    if (typeof (doc.documentElement as HTMLElement).requestFullscreen !== 'function') return false;
    if (doc.fullscreenEnabled === false) return false;
    return true;
  } catch {
    return false;
  }
}

export function toggleArenaFullscreen(doc: Document): void {
  try {
    if (doc.fullscreenElement) {
      if (typeof doc.exitFullscreen === 'function') {
        const p = doc.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => undefined);
      }
    } else if (canUseArenaFullscreen(doc)) {
      const p = doc.documentElement.requestFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    }
  } catch {
    /* 同步抛错（非用户手势/权限策略）静默降级 */
  }
}

export function canUseHaptics(win: Window | null | undefined, nav?: Navigator | null): boolean {
  try {
    const n = nav !== undefined ? nav : (win ? win.navigator : null);
    if (!n) return false;
    return 'vibrate' in n && typeof n.vibrate === 'function';
  } catch {
    return false;
  }
}

export function isHapticsEnabled(win: Window): boolean {
  try {
    return win.localStorage.getItem(HAPTICS_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(win: Window, enabled: boolean): void {
  try {
    win.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    /* 隐私模式忽略 */
  }
}

export function isReducedMotionForHaptics(win: Window, doc?: Document): boolean {
  try {
    const d = doc || win.document;
    if (d && d.documentElement && d.documentElement.getAttribute('data-motion') === 'reduced') return true;
  } catch { /* noop */ }
  try {
    if (win.localStorage.getItem(MOTION_PREF_STORAGE_KEY) === 'reduced') return true;
  } catch { /* noop */ }
  try {
    if (typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  } catch { /* noop */ }
  return false;
}

/** 单次 10–15ms 轻震；低动效/关闭触感/不支持平台一律返回 false 且不震动 */
export function hapticTick(win: Window, ms = 12, doc?: Document): boolean {
  if (!canUseHaptics(win)) return false;
  if (!isHapticsEnabled(win)) return false;
  if (isReducedMotionForHaptics(win, doc)) return false;
  const dur = Math.min(15, Math.max(10, Math.round(ms)));
  try {
    return Boolean(win.navigator.vibrate(dur));
  } catch {
    return false;
  }
}

export function resolveCapabilityLang(win: Window, doc?: Document): string {
  let raw = '';
  try {
    const w = win as unknown as { i18n?: { getLang?: () => string } };
    if (w.i18n && typeof w.i18n.getLang === 'function') raw = String(w.i18n.getLang() || '');
  } catch { /* noop */ }
  if (!raw && doc && doc.documentElement) {
    try { raw = doc.documentElement.getAttribute('lang') || ''; } catch { raw = ''; }
  }
  const short = raw.toLowerCase().slice(0, 2);
  return CAP_STRINGS[short] ? short : 'en';
}

export function getCapabilityStrings(lang: string): CapabilityStrings {
  return CAP_STRINGS[lang] || CAP_STRINGS.en;
}

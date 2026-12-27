/**
 * BoardDuel · T9 设备能力检测与轻触感工具（薄 DOM 适配层，内部委托 fe-shared capabilities-core 纯逻辑）
 * - Fullscreen：仅当 requestFullscreen 在 documentElement 上且未被浏览器禁用时可渲染入口
 * - Haptics：仅当 navigator.vibrate 存在时显示开关；单次 10–15ms 轻震，低动效下强制静默
 */
import {
  CAP_HAPTICS_STORAGE_KEY,
  CAP_MOTION_STORAGE_KEY,
  detectCanFullscreen,
  detectCanVibrate,
  detectPrefersReducedMotion,
  parseHapticsEnabled,
  formatHapticsStoredValue,
  clampHapticDurationMs,
  shouldFireHaptic,
  snapshotCapabilities,
  collectCapabilityEnv,
  type CapabilitySnapshot,
} from '../../public/shared/capabilities-core.ts';

export const HAPTICS_STORAGE_KEY = CAP_HAPTICS_STORAGE_KEY;
export const MOTION_PREF_STORAGE_KEY = CAP_MOTION_STORAGE_KEY;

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
  return detectCanFullscreen(doc);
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
    return detectCanVibrate(nav !== undefined ? nav : (win ? win.navigator : null));
  } catch {
    return false;
  }
}

export function isHapticsEnabled(win: Window): boolean {
  try {
    return parseHapticsEnabled(win.localStorage.getItem(HAPTICS_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function setHapticsEnabled(win: Window, enabled: boolean): void {
  try {
    win.localStorage.setItem(HAPTICS_STORAGE_KEY, formatHapticsStoredValue(enabled));
  } catch {
    /* 隐私模式忽略 */
  }
}

export function isReducedMotionForHaptics(win: Window, doc?: Document): boolean {
  try {
    const d: any = doc || (win ? win.document : null);
    const el: any = d && d.documentElement;
    const attrMotion = el && typeof el.getAttribute === 'function' ? el.getAttribute('data-motion') : null;
    const dataMotion = el && el.dataset ? el.dataset.motion || null : null;
    let lsMotion: string | null = null;
    try { lsMotion = win ? win.localStorage.getItem(MOTION_PREF_STORAGE_KEY) : null; } catch { lsMotion = null; }
    let mediaReduce = false;
    try { mediaReduce = Boolean(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { mediaReduce = false; }
    return detectPrefersReducedMotion({ attrMotion, dataMotion, lsMotion, mediaReduce });
  } catch {
    return false;
  }
}

/** 单次 10–15ms 轻震；低动效/关闭触感/不支持平台一律返回 false 且不震动 */
export function hapticTick(win: Window, ms = 12, doc?: Document): boolean {
  try {
    if (!shouldFireHaptic({ canVibrate: canUseHaptics(win), hapticsEnabled: isHapticsEnabled(win), reducedMotion: isReducedMotionForHaptics(win, doc) })) return false;
    return Boolean(win.navigator.vibrate(clampHapticDurationMs(ms)));
  } catch {
    return false;
  }
}

/** 统一能力布尔/位掩码快照（纯函数封装，环境显式注入） */
export function getDeviceCapabilitySnapshot(win: Window | null | undefined, doc?: Document | null): CapabilitySnapshot {
  return snapshotCapabilities(collectCapabilityEnv(win, doc ?? (win ? win.document : null)));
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

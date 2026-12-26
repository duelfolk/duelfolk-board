/**
 * BoardDuel · T5 多棋类 Arena 外壳共享接线
 * 复用 T3 验证过的 mountArenaShell，统一 Settings Bottom Sheet 项（音效 / 减少动态 / 全屏 / 玩法 / 退出）
 * 与无障碍标签；各棋只提供自己的 Dock 项与状态回调，原 DOM、i18n 与 Esc 契约零改动。
 * 纯 TS 模块：不 import CSS，可在 Node strip-types 单测中直接加载。
 */
import { sfxOn } from './sfx.ts';
import { getMotionPref, setMotionPref } from './motion-pref.ts';
import { mountArenaShell, type ArenaDockItem, type ArenaSheetItem, type ArenaShellHandle } from './arena-match.ts';
import {
  canUseArenaFullscreen, toggleArenaFullscreen,
  canUseHaptics, isHapticsEnabled, setHapticsEnabled, hapticTick,
  resolveCapabilityLang, getCapabilityStrings,
} from './arena-capabilities.ts';

export interface BoardArenaSheetOptions {
  soundBtn: HTMLElement;
  rulesUrl: string;
  openLeaveCard: () => void;
  doc?: Document;
  win?: Window;
}

export interface BoardArenaShellOptions extends BoardArenaSheetOptions {
  isActive: () => boolean;
  isMatchScreen: () => boolean;
  statusText: () => string;
  onBack: () => void;
  dockItems: ArenaDockItem[];
  /** 追加到 Sheet 的棋类专属开关/动作（插入在 rules 之前；传函数可保持 checked 实时刷新） */
  extraSheetItems?: ArenaSheetItem[] | (() => ArenaSheetItem[]);
}

export function createBoardArenaSheetItems(opts: BoardArenaSheetOptions): ArenaSheetItem[] {
  const doc = opts.doc ?? document;
  const win = opts.win ?? doc.defaultView ?? window;
  const t = (key: string): string => win.t(key);

  const items: ArenaSheetItem[] = [
    {
      id: 'sound',
      icon: sfxOn() ? 'soundOn' : 'soundOff',
      label: () => t('arena.sound'),
      checked: sfxOn(),
      closeOnSelect: false,
      onSelect: () => opts.soundBtn.click(),
    },
    {
      id: 'motion',
      icon: 'motion',
      label: () => t('arena.reducedMotion'),
      checked: getMotionPref() === 'reduced',
      closeOnSelect: false,
      onSelect: () => setMotionPref(getMotionPref() === 'reduced' ? 'full' : 'reduced'),
    },
  ];
  items.push(...createBoardCapabilitySheetItems({ doc, win, t }));
  items.push(
    {
      id: 'rules',
      icon: 'rules',
      label: () => t('arena.rules'),
      onSelect: () => { win.open(opts.rulesUrl, '_blank', 'noopener,noreferrer'); },
    },
    {
      id: 'exit',
      icon: 'exit',
      label: () => t('arena.exitGame'),
      danger: true,
      restoreFocus: false,
      onSelect: opts.openLeaveCard,
    },
  );
  return items;
}

/** Fullscreen 与触感反馈：仅特性检测通过时返回对应 Sheet 项，不支持平台不渲染（不置灰） */
export function createBoardCapabilitySheetItems(opts: { doc: Document; win: Window; t: (k: string) => string }): ArenaSheetItem[] {
  const { doc, win, t } = opts;
  const items: ArenaSheetItem[] = [];
  if (canUseArenaFullscreen(doc)) {
    items.push({
      id: 'fullscreen',
      icon: 'fullscreen',
      label: () => t('arena.fullscreen'),
      checked: Boolean(doc.fullscreenElement),
      closeOnSelect: false,
      onSelect: () => { toggleArenaFullscreen(doc); },
    });
  }
  if (canUseHaptics(win)) {
    const label = () => getCapabilityStrings(resolveCapabilityLang(win, doc)).haptics;
    items.push({
      id: 'haptics',
      icon: 'haptics',
      label,
      checked: isHapticsEnabled(win),
      closeOnSelect: false,
      onSelect: () => {
        const next = !isHapticsEnabled(win);
        setHapticsEnabled(win, next);
        if (next) hapticTick(win, 12, doc);
      },
    });
  }
  return items;
}

export function mountBoardArenaShell(opts: BoardArenaShellOptions): ArenaShellHandle {
  const doc = opts.doc ?? document;
  const win = opts.win ?? doc.defaultView ?? window;
  const t = (key: string): string => win.t(key);
  const handle = mountArenaShell({
    doc,
    win,
    isActive: opts.isActive,
    isMatchScreen: opts.isMatchScreen,
    statusText: opts.statusText,
    onBack: opts.onBack,
    dockItems: opts.dockItems,
    sheetTitle: () => t('common.settings'),
    labels: {
      back: () => t('common.back'),
      more: () => t('common.settings'),
      close: () => t('common.close'),
      hudRegion: () => t('common.settings'),
      dockRegion: () => t('common.settings'),
    },
    sheetItems: () => {
      const base = createBoardArenaSheetItems(opts);
      const extra = typeof opts.extraSheetItems === 'function' ? opts.extraSheetItems() : (opts.extraSheetItems ?? []);
      if (!extra.length) return base;
      const idx = base.findIndex((i) => i.id === 'rules');
      const at = idx >= 0 ? idx : base.length;
      return [...base.slice(0, at), ...extra, ...base.slice(at)];
    },
  });
  try { doc.addEventListener('fullscreenchange', () => handle.sync()); } catch { /* noop */ }
  return handle;
}

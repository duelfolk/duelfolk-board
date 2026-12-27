/**
 * E2-09 个人档案浮层：把侧栏裸露的昵称输入（.sb-me）折叠进底部「个人档案」入口。
 * - 不改动 public/shared/identity.js（锁内共享文件）与 input 节点本身：直接移动原 DOM 节点，事件绑定完整保留
 * - 兼容 identity.js 异步挂载 / 点击「修改」重建 input：每次打开与 DOM 变化时确保 input 有稳定 id="sbNickInput"
 * - Esc / 点外部 / 关闭按钮关闭；Esc 与关闭按钮归还焦点给 #sbProfileBtn
 */

export interface ProfileStrings {
  label: string;
  title: string;
  close: string;
}

export const PROFILE_STRINGS: Record<string, ProfileStrings> = {
  zh: { label: '个人档案', title: '个人档案', close: '关闭个人档案浮层' },
  en: { label: 'Profile', title: 'Profile', close: 'Close profile popover' },
  ja: { label: 'プロフィール', title: 'プロフィール', close: 'プロフィールを閉じる' },
  de: { label: 'Profil', title: 'Profil', close: 'Profil schließen' },
  es: { label: 'Perfil', title: 'Perfil', close: 'Cerrar perfil' },
  fr: { label: 'Profil', title: 'Profil', close: 'Fermer le profil' },
};

export function normProfileLang(raw: string | null | undefined): string {
  const k = String(raw || 'en').toLowerCase().slice(0, 2);
  return Object.prototype.hasOwnProperty.call(PROFILE_STRINGS, k) ? k : 'en';
}

export function profileStrings(rawLang?: string | null): ProfileStrings {
  return PROFILE_STRINGS[normProfileLang(rawLang)];
}

const USER_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>';
const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function currentLang(): string {
  try {
    const win = (globalThis as unknown as { window?: { i18n?: { getLang?: () => string } } }).window;
    const fromI18n = win?.i18n?.getLang?.();
    if (fromI18n) return fromI18n;
  } catch { /* noop */ }
  return typeof document !== 'undefined' ? document.documentElement.lang || 'zh' : 'zh';
}

export function mountSbProfilePopover(): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.body.getAttribute('data-shell') !== 'arcade') return;
  if (document.getElementById('sbProfileBtn')) return;

  const sidebar = document.getElementById('sidebar');
  const sbMe = sidebar ? (sidebar.querySelector('.sb-me') as HTMLElement | null) : null;
  if (!sidebar || !sbMe) return;

  const navFoot = sidebar.querySelector('.nav-foot') as HTMLElement | null;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'sbProfileBtn';
  trigger.className = 'sb-profile-btn';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'sbProfilePop');
  trigger.innerHTML = USER_ICON + '<span class="sb-profile-label"></span>';
  if (navFoot) sidebar.insertBefore(trigger, navFoot);
  else sidebar.appendChild(trigger);

  const pop = document.createElement('div');
  pop.id = 'sbProfilePop';
  pop.className = 'sb-profile-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'false');
  pop.setAttribute('aria-labelledby', 'sbProfileTitle');
  pop.hidden = true;
  pop.innerHTML = '<div class="sb-profile-head"><h2 class="sb-profile-title" id="sbProfileTitle"></h2><button type="button" class="sb-profile-close" id="sbProfileClose">' + CLOSE_ICON + '</button></div><div class="sb-profile-body"></div>';
  document.body.appendChild(pop);

  const bodyEl = pop.querySelector('.sb-profile-body') as HTMLElement;
  bodyEl.appendChild(sbMe);

  function syncInputId(): void {
    const inp = pop.querySelector('input.idt-in') as HTMLInputElement | null;
    if (inp && !inp.id) inp.id = 'sbNickInput';
  }
  syncInputId();

  function syncText(): void {
    const s = profileStrings(currentLang());
    const lbl = trigger.querySelector('.sb-profile-label');
    if (lbl) lbl.textContent = s.label;
    trigger.setAttribute('aria-label', s.label);
    trigger.title = s.title;
    const h = pop.querySelector('#sbProfileTitle');
    if (h) h.textContent = s.title;
    const c = pop.querySelector('#sbProfileClose');
    if (c) { c.setAttribute('aria-label', s.close); c.setAttribute('title', s.close); }
  }

  function positionPop(): void {
    const r = trigger.getBoundingClientRect();
    pop.style.left = '';
    pop.style.bottom = '';
    const isMobileDrawer = window.innerWidth < 1120;
    const left = isMobileDrawer ? Math.max(8, Math.min(r.left, window.innerWidth - 312)) : Math.max(8, r.left - 4);
    pop.style.left = left + 'px';
    const aboveBottom = window.innerHeight - r.top + 8;
    if (isMobileDrawer || aboveBottom + 220 > window.innerHeight) {
      // 抽屉内或上方空间不足时，贴近视口底部安全区或按钮下方
      pop.style.top = Math.min(window.innerHeight - 230, r.bottom + 8) + 'px';
    } else {
      pop.style.bottom = aboveBottom + 'px';
    }
  }

  function openPop(): void {
    if (!pop.hidden) return;
    pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    syncInputId();
    syncText();
    positionPop();
    const inp = pop.querySelector('input.idt-in') as HTMLInputElement | null;
    if (inp) { try { inp.focus({ preventScroll: true }); } catch { inp.focus(); } }
    else { try { pop.focus({ preventScroll: true }); } catch { /* noop */ } }
  }

  function closePop(restoreFocus = false): void {
    if (pop.hidden) return;
    pop.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      try { trigger.focus({ preventScroll: true }); } catch { trigger.focus(); }
    }
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop.hidden) openPop();
    else closePop(true);
  });

  (pop.querySelector('#sbProfileClose') as HTMLButtonElement).addEventListener('click', () => closePop(true));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closePop(true);
    }
  }, true);

  document.addEventListener('click', (e) => {
    if (pop.hidden) return;
    const t = e.target as Node | null;
    if (t && (pop.contains(t) || trigger.contains(t))) return;
    closePop(false);
  });

  window.addEventListener('resize', () => { if (!pop.hidden) positionPop(); });

  const mo = new MutationObserver(() => { syncInputId(); });
  mo.observe(pop, { childList: true, subtree: true });

  window.addEventListener('i18n:change', syncText);
  window.addEventListener('i18n:ready', syncText);
  syncText();
}

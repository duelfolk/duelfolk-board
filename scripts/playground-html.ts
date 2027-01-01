import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Board Playground — Vite 后置 HTML 外壳装配插件（只改 dist 产物，不动源 HTML）
 *
 *  - 门户页（首页 / 8 大厅 / 内容页）→ body.pg-shell，注入悬浮白胶囊导航 + 四色分区外壳
 *  - 对局页 → body.pg-match-page，DOM 完全不动，仅换奶油浅木皮肤 CSS
 *  - 旧 topbar / overlay / sidebar 收纳进 display:none 的 .pg-legacy-chrome，保留全部 ID 供原生 TS 查找
 *  - 仅 .boardduel-web.pages.dev 预览域由 functions/index.js 放行 "/"，生产域名行为不变
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const SLUGS = ['chess', 'xiangqi', 'go', 'gomoku', 'reversi', 'checkers', 'connect4', 'tictactoe'] as const;
type Slug = (typeof SLUGS)[number];

const NAV_KEY: Record<Slug, string> = {
  chess: 'nav.chess',
  xiangqi: 'nav.xiangqi',
  go: 'nav.go',
  gomoku: 'nav.gomoku',
  reversi: 'nav.othello',
  checkers: 'nav.checkers',
  connect4: 'nav.connect4',
  tictactoe: 'nav.ttt',
};

const KW: Record<Slug, string> = {
  chess: 'chess 国际象棋 象棋 チェス ajedrez echecs schach',
  xiangqi: 'xiangqi 中国象棋 象棋 シャンチー xiangqi ajedrez chino',
  go: 'go weiqi baduk 围棋 囲碁 碁 igo igo 바둑',
  gomoku: 'gomoku renju five in a row 五子棋 五目 五子棋 五目並べ',
  reversi: 'reversi othello 黑白棋 オセロ reversi リバーシ',
  checkers: 'checkers draughts 跳棋 国际跳棋 チェッカー',
  connect4: 'connect4 connect four 四子棋 コネクトフォー 四连棋',
  tictactoe: 'tictactoe tic tac toe 井字棋 三目並べ 圈圈叉叉',
};

const FAST_SLUGS = new Set<Slug>(['gomoku', 'reversi', 'connect4', 'tictactoe']);

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr',
]);

interface NodeInfo {
  start: number;
  openEnd: number;
  closeStart: number;
  end: number;
  openTag: string;
  closeTag: string;
  outer: string;
  inner: string;
  tag: string;
}

interface ChildPart {
  kind: 'element' | 'raw';
  start: number;
  end: number;
  node?: NodeInfo;
  raw: string;
}

function createDoc(html: string) {
  const low = html.toLowerCase();

  function readOpen(pos: number) {
    let i = pos + 1;
    if (html[i] === '/') i++;
    const nameStart = i;
    while (i < html.length && /[a-zA-Z0-9:-]/.test(html[i])) i++;
    const name = html.slice(nameStart, i).toLowerCase();
    let quote = '';
    while (i < html.length) {
      const c = html[i];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '>') {
        i++;
        break;
      }
      i++;
    }
    const openTag = html.slice(pos, i);
    return {
      name,
      openEnd: i,
      openTag,
      selfClosing: /\/\s*>$/.test(openTag) || VOID_TAGS.has(name),
    };
  }

  function extractAt(pos: number): NodeInfo {
    const o = readOpen(pos);
    if (o.selfClosing) {
      return {
        start: pos, openEnd: o.openEnd, closeStart: o.openEnd, end: o.openEnd,
        openTag: o.openTag, closeTag: '', outer: o.openTag, inner: '', tag: o.name,
      };
    }
    let depth = 1;
    let i = o.openEnd;
    while (i < html.length) {
      const lt = html.indexOf('<', i);
      if (lt === -1) break;
      if (html.startsWith('<!--', lt)) {
        const ec = html.indexOf('-->', lt + 4);
        i = ec === -1 ? html.length : ec + 3;
        continue;
      }
      if (html[lt + 1] === '!' || html[lt + 1] === '?') {
        const gt = html.indexOf('>', lt + 2);
        i = gt === -1 ? html.length : gt + 1;
        continue;
      }
      if (html[lt + 1] === '/') {
        const op = readOpen(lt);
        if (op.name === o.name) {
          depth--;
          if (depth === 0) {
            return {
              start: pos, openEnd: o.openEnd, closeStart: lt, end: op.openEnd,
              openTag: o.openTag, closeTag: html.slice(lt, op.openEnd),
              outer: html.slice(pos, op.openEnd), inner: html.slice(o.openEnd, lt), tag: o.name,
            };
          }
        }
        i = op.openEnd;
        continue;
      }
      if (!/[a-zA-Z]/.test(html[lt + 1] || '')) {
        i = lt + 1;
        continue;
      }
      const op = readOpen(lt);
      if (op.name === 'script' || op.name === 'style') {
        const cl = low.indexOf('</' + op.name, op.openEnd);
        const gt = cl === -1 ? html.length : html.indexOf('>', cl + 2 + op.name.length);
        i = gt === -1 ? html.length : gt + 1;
        continue;
      }
      if (op.name === o.name && !op.selfClosing) depth++;
      i = op.openEnd;
    }
    return {
      start: pos, openEnd: o.openEnd, closeStart: html.length, end: html.length,
      openTag: o.openTag, closeTag: '', outer: html.slice(pos), inner: html.slice(o.openEnd), tag: o.name,
    };
  }

  function topLevel(start: number, end: number): ChildPart[] {
    const out: ChildPart[] = [];
    let pos = start;
    while (pos < end) {
      if (html[pos] !== '<') {
        const lt = html.indexOf('<', pos);
        const stop = lt === -1 || lt > end ? end : lt;
        out.push({ kind: 'raw', start: pos, end: stop, raw: html.slice(pos, stop) });
        pos = stop;
        continue;
      }
      if (html.startsWith('<!--', pos)) {
        const ec = html.indexOf('-->', pos + 4);
        const stop = ec === -1 ? end : Math.min(end, ec + 3);
        out.push({ kind: 'raw', start: pos, end: stop, raw: html.slice(pos, stop) });
        pos = stop;
        continue;
      }
      if (html[pos + 1] === '!' || html[pos + 1] === '?' || !/[a-zA-Z]/.test(html[pos + 1] || '')) {
        const gt = html.indexOf('>', pos + 1);
        const stop = gt === -1 ? end : Math.min(end, gt + 1);
        out.push({ kind: 'raw', start: pos, end: stop, raw: html.slice(pos, stop) });
        pos = stop;
        continue;
      }
      const node = extractAt(pos);
      out.push({ kind: 'element', start: pos, end: node.end, node, raw: node.outer });
      pos = node.end;
    }
    return out;
  }

  function findAll(pred: (n: NodeInfo) => boolean): NodeInfo[] {
    const out: NodeInfo[] = [];
    function walk(s: number, e: number) {
      for (const part of topLevel(s, e)) {
        if (part.kind !== 'element' || !part.node) continue;
        const n = part.node;
        if (pred(n)) out.push(n);
        if (!n.closeTag) continue;
        walk(n.openEnd, n.closeStart);
      }
    }
    walk(0, html.length);
    return out;
  }

  function findById(id: string): NodeInfo | null {
    const arr = findAll((n) => getAttr(n.openTag, 'id') === id);
    return arr.length ? arr[0] : null;
  }

  return { html, topLevel, findAll, findById, extractAt };
}

function getAttr(openTag: string, name: string): string | null {
  const re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  const m = re.exec(openTag);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : (m[3] || '');
}

function hasClass(openTag: string, cls: string): boolean {
  const c = getAttr(openTag, 'class') || '';
  return c.split(/\s+/).includes(cls);
}

function setClass(openTag: string, value: string): string {
  if (/\sclass\s*=/.test(openTag)) {
    return openTag.replace(/\sclass\s*=\s*("[^"]*"|'[^']*')/i, ` class="${value}"`);
  }
  return openTag.replace(/^<([a-zA-Z0-9:-]+)/, `<$1 class="${value}"`);
}

function addClass(openTag: string, ...classes: string[]): string {
  const list = (getAttr(openTag, 'class') || '').split(/\s+/).filter(Boolean);
  for (const c of classes) if (!list.includes(c)) list.push(c);
  return setClass(openTag, list.join(' '));
}

function setOpenTag(outer: string, newOpenTag: string): string {
  const doc = createDoc(outer);
  const n = doc.extractAt(0);
  return n.closeTag ? newOpenTag + n.inner + n.closeTag : newOpenTag;
}

function replaceOuterClasses(outer: string, ...adds: string[]): string {
  return setOpenTag(outer, addClass(createDoc(outer).extractAt(0).openTag, ...adds));
}

function cleanMainClass(outer: string): string {
  const n = createDoc(outer).extractAt(0);
  const list = (getAttr(n.openTag, 'class') || '').split(/\s+/).filter((c) => c && c !== 'main');
  return setOpenTag(outer, setClass(n.openTag, list.join(' ')));
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let enCache: Record<string, unknown> | null = null;
function enDict(): Record<string, unknown> {
  if (!enCache) enCache = JSON.parse(readFileSync(resolve(ROOT, 'public/i18n/en.json'), 'utf8'));
  return enCache!;
}
function tEn(key: string): string {
  let cur: unknown = enDict();
  for (const p of key.split('.')) {
    if (cur && typeof cur === 'object' && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else return key;
  }
  return typeof cur === 'string' ? cur : key;
}
function bi(key: string): string {
  return `<span data-i18n="${key}">${esc(tEn(key))}</span>`;
}

/* ---------------- SVG constants & custom art ---------------- */
const ICO_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.8c0-1.2 1.3-1.9 2.3-1.3l11 7.2c1 .6 1 2 0 2.6l-11 7.2c-1 .6-2.3-.1-2.3-1.3V4.8z"/></svg>`;
const ICO_BOLT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/></svg>`;
const ICO_GRID = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9h17M3.5 15h17M9 3.5v17M15 3.5v17"/></svg>`;
const ICO_CHECK_CIRCLE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

const ART_AI = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <path d="M60 15v12" stroke="#002b50" stroke-width="3.8" stroke-linecap="round"/>
  <circle cx="60" cy="14" r="7" fill="#ffdc00" stroke="#002b50" stroke-width="3.4"/>
  <rect x="15" y="46" width="10" height="26" rx="5" fill="#c4b5fd" stroke="#002b50" stroke-width="3.4"/>
  <rect x="95" y="46" width="10" height="26" rx="5" fill="#c4b5fd" stroke="#002b50" stroke-width="3.4"/>
  <rect x="23" y="26" width="74" height="68" rx="22" fill="#ffffff" stroke="#002b50" stroke-width="4"/>
  <rect x="31" y="37" width="58" height="45" rx="15" fill="#7c3aed" stroke="#002b50" stroke-width="3.4"/>
  <circle cx="48" cy="56" r="6" fill="#7ef5d8"/><circle cx="72" cy="56" r="6" fill="#7ef5d8"/>
  <path d="M51 69c3 4 15 4 18 0" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
  <rect x="45" y="93" width="30" height="11" rx="4" fill="#c4b5fd" stroke="#002b50" stroke-width="3.4"/>
</svg>`;

const ART_FRIEND = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <g transform="rotate(-12 43 62)">
    <rect x="17" y="31" width="52" height="66" rx="14" fill="#7ef5d8" stroke="#002b50" stroke-width="3.8"/>
    <circle cx="43" cy="54" r="11" fill="#ffffff" stroke="#002b50" stroke-width="3.4"/>
    <path d="M27 86c3-11 10-14 16-14s13 3 16 14" fill="#ffffff" stroke="#002b50" stroke-width="3.4" stroke-linecap="round"/>
  </g>
  <g transform="rotate(11 79 62)">
    <rect x="53" y="27" width="52" height="66" rx="14" fill="#ffdc00" stroke="#002b50" stroke-width="3.8"/>
    <circle cx="79" cy="50" r="11" fill="#ffffff" stroke="#002b50" stroke-width="3.4"/>
    <path d="M63 82c3-11 10-14 16-14s13 3 16 14" fill="#ffffff" stroke="#002b50" stroke-width="3.4" stroke-linecap="round"/>
  </g>
  <circle cx="61" cy="72" r="15" fill="#ec4899" stroke="#002b50" stroke-width="3.5"/>
  <path d="M53 72l5.5 5.5L70 66" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const ART_PASS = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <g transform="rotate(-10 42 68)">
    <rect x="18" y="40" width="46" height="58" rx="11" fill="#ffffff" stroke="#002b50" stroke-width="3.8"/>
    <circle cx="41" cy="61" r="10" fill="#002b50"/>
    <path d="M32 84c2-7 6-10 9-10s7 3 9 10" fill="#002b50"/>
  </g>
  <g transform="rotate(10 78 68)">
    <rect x="56" y="42" width="46" height="58" rx="11" fill="#ffe169" stroke="#002b50" stroke-width="3.8"/>
    <circle cx="79" cy="64" r="10" fill="#ec4899" stroke="#002b50" stroke-width="3"/>
    <path d="M70 87c2-7 6-10 9-10s7 3 9 10" fill="#ec4899" stroke="#002b50" stroke-width="2.5"/>
  </g>
  <path d="M27 28c11-15 40-17 58-6" fill="none" stroke="#002b50" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M77 11l11 12-15 4" fill="none" stroke="#002b50" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M91 109c-12 12-40 13-57 3" fill="none" stroke="#002b50" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M42 119l-10-8 13-6" fill="none" stroke="#002b50" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const ART_CROWN = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <path d="M24 36l10 2-3 10-10-2z" fill="#7ef5d8" stroke="#002b50" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M96 24l8 2-2 8-8-2z" fill="#ffdc00" stroke="#002b50" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M22 86l6-38 21 19 11-33 11 33 21-19 6 38z" fill="#ffdc00" stroke="#002b50" stroke-width="4" stroke-linejoin="round"/>
  <circle cx="28" cy="44" r="5.5" fill="#7ef5d8" stroke="#002b50" stroke-width="3"/>
  <circle cx="60" cy="30" r="6" fill="#ff8fab" stroke="#002b50" stroke-width="3"/>
  <circle cx="92" cy="44" r="5.5" fill="#7ef5d8" stroke="#002b50" stroke-width="3"/>
  <rect x="21" y="85" width="78" height="15" rx="6" fill="#f59e0b" stroke="#002b50" stroke-width="3.6"/>
  <circle cx="44" cy="72" r="4" fill="#7c3aed"/>
  <circle cx="60" cy="68" r="4.5" fill="#0074e0"/>
  <circle cx="76" cy="72" r="4" fill="#7c3aed"/>
</svg>`;

const ART_PODIUM = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <path d="M57 6l3.2 6.6 7.3 1-5.3 5.1 1.3 7.3L57 22.6 50.5 26l1.3-7.3-5.3-5.1 7.3-1L57 6z" fill="#ffdc00" stroke="#002b50" stroke-width="3" stroke-linejoin="round"/>
  <rect x="12" y="84" width="26" height="25" rx="5" fill="#7ef5d8" stroke="#002b50" stroke-width="3.5"/>
  <rect x="82" y="91" width="26" height="18" rx="5" fill="#ffc7d9" stroke="#002b50" stroke-width="3.5"/>
  <rect x="41" y="70" width="38" height="39" rx="6" fill="#ffdc00" stroke="#002b50" stroke-width="3.5"/>
  <path d="M47 36h-6c-3 0-5 3-4 7 1 5 5 8 10 8M73 36h6c3 0 5 3 4 7-1 5-5 8-10 8" fill="none" stroke="#002b50" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M46 33h28v13c0 9-6 15-14 15s-14-6-14-15V33z" fill="#ffdc00" stroke="#002b50" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M60 34v25" stroke="#f5b800" stroke-width="5" stroke-linecap="round"/>
  <rect x="54" y="59" width="12" height="8" fill="#ffdc00" stroke="#002b50" stroke-width="3"/>
  <rect x="50" y="65" width="20" height="6" rx="3" fill="#ffdc00" stroke="#002b50" stroke-width="3"/>
</svg>`;

const ART_BLITZ = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <rect x="51" y="13" width="18" height="11" rx="3" fill="#ef5b4c" stroke="#002b50" stroke-width="3.4"/>
  <path d="M45 16h30M83 30l6-6 6 6" fill="none" stroke="#002b50" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="60" cy="68" r="35" fill="#ffffff" stroke="#002b50" stroke-width="4"/>
  <circle cx="60" cy="68" r="27" fill="#fff6cc"/>
  <path d="M64 43L49 71h11l-5 21 20-29H63l1-20z" fill="#ffdc00" stroke="#002b50" stroke-width="3.4" stroke-linejoin="round"/>
  <path d="M11 54h9M7 68h11M12 82h9" stroke="#ef5b4c" stroke-width="4" stroke-linecap="round"/>
</svg>`;

interface ModeStyle {
  stage: string;
  color: string;
  dot: string;
  chip: string;
  art: string;
}
const MODE_STYLES: Record<string, ModeStyle> = {
  ai: { stage: 'stage-violet', color: '#c4b5fd', dot: '#8b5cf6', chip: 'chip_ai', art: ART_AI },
  friend: { stage: 'stage-pink', color: '#ffc7d9', dot: '#ec4899', chip: 'chip_friend', art: ART_FRIEND },
  pass: { stage: 'stage-mint', color: '#7ef5d8', dot: '#14b8a6', chip: 'chip_pass', art: ART_PASS },
  master: { stage: 'stage-yellow', color: '#ffe169', dot: '#f59e0b', chip: 'chip_master', art: ART_CROWN },
  tournament: { stage: 'stage-blue', color: '#60a5fa', dot: '#0074e0', chip: 'chip_tournament', art: ART_PODIUM },
  ranked: { stage: 'stage-yellow', color: '#ffe169', dot: '#f59e0b', chip: 'chip_ranked', art: ART_BLITZ },
};

function pgSpan(key: string, fallback?: string): string {
  return `<span data-pg-text="${key}" data-i18n-skip>${esc(fallback || tPgEn(key))}</span>`;
}
function pgLeafTag(tag: string, cls: string, key: string, attrs = ''): string {
  return `<${tag} class="${cls}"${attrs ? ' ' + attrs : ''} data-pg-text="${key}" data-i18n-skip>${esc(tPgEn(key))}</${tag}>`;
}

const PG_EN_FALLBACK: Record<string, string> = {
  home_h1_a: 'Classic boards.', home_h1_b: 'Instant duels.',
  home_sub: 'Eight timeless strategy games in one bright playground. Challenge a friend with a room code or sharpen your game against AI — free, instant, right in your browser.',
  hero_badge: '8 classic boards · Free 1v1 rooms',
  play_chess: 'Play Chess', browse_all: 'Browse all 8 boards',
  trust_1: 'Free forever', trust_2: 'No download or sign-up', trust_3: 'Phone, tablet & desktop',
  friend_h2: 'Duel a friend. Right now.',
  friend_sub: 'Pick a board, share the room link or 6-character code — you are both in.',
  rail_chip: '1v1 rooms open', open_lobby: 'Open lobby →',
  step1_t: 'Pick your game', step1_b: 'From deep Chess and Go to two-minute Gomoku and Connect 4.',
  step2_t: 'Share the code', step2_b: 'Create a Friend Room and send the link or 6-character code in chat.',
  step3_t: 'Play & rematch', step3_b: 'Built-in clocks and one-tap rematches keep the duel going.',
  dir_title: 'Find your next board',
  dir_sub: "Every square cover opens that game's mode lobby — AI, friend rooms and pass & play.",
  filter_all: 'All games', filter_fast: 'Quick rounds', filter_strategy: 'Deep strategy', filter_1v1: '1v1 Duel',
  search_ph: 'Search games... (e.g. chess, 围棋)',
  empty_t: 'No boards matched your search', empty_p: 'Try another keyword or reset the filters to see all 8 games.',
  reset_filters: 'Reset filters', other_cat_t: 'In the mood for something else?', games_unit: 'games',
  lobby_eyebrow: 'BoardDuel Arena · Free to play', quick_play: 'Play vs AI', all_modes: 'All modes below',
  lobby_float_a: 'Friend rooms open', free_noreg: 'Free · No signup',
  choose_duel: 'Choose your duel', choose_duel_sub: 'Tap a card to pick your mode, then launch from the bar below.',
  start_cta: 'Start game', lb_title: 'Weekly leaderboard',
  chip_ai: '3 levels · Instant', chip_friend: 'Invite link · Code', chip_pass: 'Same screen · 2P',
  chip_master: 'Hard AI · Tough', chip_tournament: 'Bracket · Hub', chip_ranked: 'Rated · Elo',
  yellow_h2: 'Daily boards & your ladder',
  yellow_sub: 'Three rotating boards a day, real player standings and coins to spend in the shop.',
  soon_note: 'Still in development — not open yet',
};
function tPgEn(key: string): string {
  return PG_EN_FALLBACK[key] || key;
}

/* ---------------- Shared shell fragments ---------------- */
function pgNav(isHome: boolean, playHref: string): string {
  const searchBtn = isHome
    ? `<button type="button" class="icon-btn js-focus-search" aria-label="Search boards" title="Search boards"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button>`
    : '';
  return `<header class="nav-dock">
    <nav class="top-pill" aria-label="Main navigation">
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
        <a class="brand" href="/" aria-label="DuelFolk Board">
          <img class="brand-mark" src="/playground-assets/duelfolk-mark.svg" alt="" width="34" height="34" />
          <span class="brand-word">duelf<span class="bw-blue">o</span>lk</span>
        </a>
        <a class="brand-cat" href="/">Board</a>
      </div>
      <div class="nav-links cat-nav">
        <a class="is-active" aria-current="page" href="/"><span class="cat-nav-dot" style="background:#14b8a6"></span>Board</a><a href="https://duelfolk.com/math/"><span class="cat-nav-dot" style="background:#f59e0b"></span>Math</a><a href="https://duelfolk.com/memory/"><span class="cat-nav-dot" style="background:#8b5cf6"></span>Memory</a><a href="https://duelfolk.com/quiz/"><span class="cat-nav-dot" style="background:#ec4899"></span>Quiz</a>
      </div>
      <div class="nav-actions">
        ${searchBtn}
        <button type="button" class="icon-btn js-random" aria-label="Open a random board" title="Open a random board"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/></svg></button>
        <div id="lang-switcher"></div>
        <a class="pg-play-cta" href="${playHref}">${bi('home_v2.play_now')}</a>
      </div>
    </nav>
  </header>`;
}

function zoneHead(badgeCls: string, badgeSvg: string, titleHtml: string, subHtml: string, rightHtml = ''): string {
  return `<div class="zone-head">
    <div class="zh-left">
      <span class="zh-badge ${badgeCls}" aria-hidden="true">${badgeSvg}</span>
      <div><h2 class="zone-title">${titleHtml}</h2><p class="zone-sub">${subHtml}</p></div>
    </div>
    ${rightHtml ? `<div class="zone-head-right">${rightHtml}</div>` : ''}
  </div>`;
}

const RAIL_PREV = `<button type="button" class="rail-btn" data-rail-target="partyRail" data-dir="prev" aria-label="Scroll left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
const RAIL_NEXT = `<button type="button" class="rail-btn" data-rail-target="partyRail" data-dir="next" aria-label="Scroll right"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
const BADGE_USERS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1.2-3.8 3.8-5 6.5-5s5.3 1.2 6.5 5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 15.3c1.8.7 3 2.1 3.7 4.7"/></svg>`;
const BADGE_ROBOT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 3v4M8.5 12.5h.01M15.5 12.5h.01M9 16.5h6"/></svg>`;
const BADGE_GRID = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9h17M3.5 15h17M9 3.5v17M15 3.5v17"/></svg>`;
const BADGE_SWORDS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8a3.2 3.2 0 0 1 1.9 5.8L15.2 14H8.8l1.3-5.4A3.2 3.2 0 0 1 12 2.8z"/><path d="M7 17.5h10M8.8 14l-1.5 3.5h9.4L15.2 14"/></svg>`;

function buildHomeMain(): string {
  const mosaicSlugs: Slug[] = ['chess', 'xiangqi', 'reversi', 'gomoku'];
  const mosaic = mosaicSlugs.map((s) => `<a class="mm-card" href="/games/${s}/lobby/">
    <img src="/playground-assets/games/${s}.svg" alt="${esc(tEn(NAV_KEY[s]))}" />
    <span class="mm-cap"><span data-i18n="${NAV_KEY[s]}">${esc(tEn(NAV_KEY[s]))}</span><small data-pg-text="free_noreg" data-i18n-skip>${esc(tPgEn('free_noreg'))}</small></span>
    <span class="mm-play">${ICO_PLAY}</span>
  </a>`).join('');

  const railCards = SLUGS.map((s) => `<a class="rail-card" href="/games/${s}/lobby/">
    <img src="/playground-assets/games/${s}.svg" alt="${esc(tEn(NAV_KEY[s]))}" />
    <span class="tile-pill pill-1v1">1v1</span>
    <span class="card-cap"><span data-i18n="${NAV_KEY[s]}">${esc(tEn(NAV_KEY[s]))}</span><small data-pg-text="open_lobby" data-i18n-skip>${esc(tPgEn('open_lobby'))}</small></span>
  </a>`).join('');

  const tiles = SLUGS.map((s) => {
    const tags = FAST_SLUGS.has(s) ? '1v1 fast' : '1v1 strategy';
    return `<a class="game-tile" href="/games/${s}/lobby/" data-tags="${tags}" data-kw="${esc(KW[s])}">
      <img src="/playground-assets/games/${s}.svg" alt="${esc(tEn(NAV_KEY[s]))}" width="220" height="220" />
      <span class="tile-pill pill-1v1">1v1</span>
      <span class="card-cap"><span data-i18n="${NAV_KEY[s]}">${esc(tEn(NAV_KEY[s]))}</span><small>BoardDuel</small></span>
    </a>`;
  }).join('');

  const stepPairs: [string, string][] = [['step1_t', 'step1_b'], ['step2_t', 'step2_b'], ['step3_t', 'step3_b']];
  const stepsHtml = stepPairs.map(([t, b], i) => `<div class="step-card"><span class="step-num">${i + 1}</span><div><h3 data-pg-text="${t}" data-i18n-skip>${esc(tPgEn(t))}</h3><p data-pg-text="${b}" data-i18n-skip>${esc(tPgEn(b))}</p></div></div>`).join('');

  const tnt = `<a class="pg-tnt-strip" href="/tournament/">
    <div class="tnt-l">
      <span class="tnt-cup" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/></svg></span>
      <div><b class="tnt-t">${bi('home_v2.tnt_title')}</b><p class="tnt-s" data-i18n="home_v2.tnt_sub">${esc(tEn('home_v2.tnt_sub'))}</p></div>
    </div>
    <span class="tnt-cta">${bi('home_v2.tnt_cta')}</span>
  </a>`;

  return `<main class="pg-main">
    <section class="zone zone-mint">
      <div class="zone-inner">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="https://duelfolk.com/">DuelFolk</a><span class="crumb-sep">/</span>${bi('nav.home')}</nav>
        <div class="hero-split">
          <div>
            <div class="live-row"><span class="live-pill"><span class="live-dot"></span>${pgSpan('hero_badge')}</span></div>
            <h1 class="hero-title"><span data-pg-text="home_h1_a" data-i18n-skip>${esc(tPgEn('home_h1_a'))}</span><br /><span class="hl" data-pg-text="home_h1_b" data-i18n-skip>${esc(tPgEn('home_h1_b'))}</span></h1>
            <p class="hero-sub" data-pg-text="home_sub" data-i18n-skip>${esc(tPgEn('home_sub'))}</p>
            <div class="btn-row" style="margin-top:24px">
              <a class="btn-toy btn-sun" href="/games/chess/lobby/">${ICO_PLAY}${pgSpan('play_chess')}</a>
              <a class="btn-toy btn-white" href="#all-games">${ICO_GRID}${pgSpan('browse_all')}</a>
            </div>
            <div class="trust-line" style="margin-top:20px">${pgSpan('trust_1')}${pgSpan('trust_2')}${pgSpan('trust_3')}</div>
          </div>
          <div class="mini-mosaic" aria-label="Featured games">${mosaic}</div>
        </div>
        <div class="cat-points">
          <div class="cat-point"><span class="cat-point-check" aria-hidden="true">✓</span>${bi('home_v2.why_engines_t')}</div>
          <div class="cat-point"><span class="cat-point-check" aria-hidden="true">✓</span>${bi('home_v2.why_friend_t')}</div>
          <div class="cat-point"><span class="cat-point-check" aria-hidden="true">✓</span>${bi('home_v2.why_free_t')}</div>
        </div>
      </div>
    </section>

    <section class="zone zone-pink slant-top-r">
      <div class="zone-inner">
        ${zoneHead('badge-pink', BADGE_USERS, pgSpan('friend_h2'), pgSpan('friend_sub'), `<span class="count-chip">${pgSpan('rail_chip')}</span>${RAIL_PREV}${RAIL_NEXT}`)}
        <div class="rail-wrap"><div class="rail" id="partyRail">${railCards}</div></div>
        ${tnt}
        <div class="steps-grid" style="margin-top:22px">${stepsHtml}</div>
      </div>
    </section>

    <section class="zone zone-yellow slant-top-l">
      <div class="zone-inner">
        ${zoneHead('', BADGE_ROBOT, pgSpan('yellow_h2'), pgSpan('yellow_sub'))}
        <div class="pg-yellow-grid">
          <div class="pg-panel-card">
            <div class="pg-card-head">
              <h3>${bi('home_v2.daily_title')}</h3>
              <span class="pg-meta">★ <b id="dailyDone">0</b>/<span id="dailyTotal">3</span></span>
            </div>
            <div class="daily-tiles pg-daily-tiles" id="dailyTiles">
              <a class="dtile" href="/games/chess/lobby/" data-daily="chess" data-stage="live"><img src="/games/chess/cover.svg" alt="" aria-hidden="true" />Chess</a>
              <a class="dtile" href="/games/gomoku/lobby/" data-daily="gomoku" data-stage="live"><img src="/games/gomoku/cover.svg" alt="" aria-hidden="true" />Gomoku</a>
              <a class="dtile" href="/games/connect4/lobby/" data-daily="connect4" data-stage="live"><img src="/games/connect4/cover.svg" alt="" aria-hidden="true" />Connect 4</a>
            </div>
            <div class="progress"><i id="dailyBar" style="width:0%"></i></div>
            <p class="daily-msg"><span id="dailyMsg" data-i18n="home_v2.daily_msg">${esc(tEn('home_v2.daily_msg'))}</span> &middot; <span data-i18n="home_v2.daily_reset">${esc(tEn('home_v2.daily_reset'))}</span> <span class="cd num" id="dailyCountdown">--:--:--</span></p>
          </div>
          <div class="pg-panel-card">
            <div class="pg-card-head">
              <h3>${bi('home_v2.lb_title')}</h3>
              <a class="pg-meta" href="/rank/">${bi('home_v2.lb_full')}</a>
            </div>
            <p class="daily-msg" style="margin-bottom:10px"><span id="lbSub" data-i18n="home_v2.lb_loading">${esc(tEn('home_v2.lb_loading'))}</span></p>
            <div class="pg-wrows" id="lbRows"></div>
            <div class="eco-card" id="ecoCard" aria-live="polite">
              <div class="eco-row">
                <span class="eco-balance" id="ecoBalance"><span class="eco-coin" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" style="fill:none;stroke:currentColor;stroke-width:1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/></svg></span> <span class="eco-num" id="ecoNum">&mdash;</span></span>
                <button class="eco-checkin" id="ecoCheckin" type="button">Sign in daily +10</button>
              </div>
              <div class="eco-sub" id="ecoSub" data-i18n="home_v2.eco_sub_earn">${esc(tEn('home_v2.eco_sub_earn'))}</div>
            </div>
            <a class="btn-exchange pg-shop-btn" href="/shop/" data-i18n="home_v2.lb_spend">${esc(tEn('home_v2.lb_spend'))}</a>
          </div>
        </div>
      </div>
    </section>

    <section class="zone zone-ice slant-top-r" id="all-games">
      <div class="zone-inner">
        ${zoneHead('badge-blue', BADGE_GRID, pgSpan('dir_title'), pgSpan('dir_sub'), `<span class="count-chip"><b>8</b> ${pgSpan('games_unit')}</span>`)}
        <div class="dir-toolbar">
          <div class="filter-tabs" role="tablist" aria-label="Board games">
            <button type="button" role="tab" class="ftab" data-filter="all" aria-selected="true">${pgSpan('filter_all')}<span class="ft-num">8</span></button>
            <button type="button" role="tab" class="ftab" data-filter="fast" aria-selected="false">${pgSpan('filter_fast')}<span class="ft-num">4</span></button>
            <button type="button" role="tab" class="ftab" data-filter="strategy" aria-selected="false">${pgSpan('filter_strategy')}<span class="ft-num">4</span></button>
            <button type="button" role="tab" class="ftab" data-filter="1v1" aria-selected="false">${pgSpan('filter_1v1')}<span class="ft-num">8</span></button>
          </div>
          <label class="search-pill">
            <span class="sr-only" data-pg-text="filter_all" data-i18n-skip>${esc(tPgEn('filter_all'))}</span>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input id="pgSearchInput" type="search" data-pg-ph="search_ph" data-i18n-skip placeholder="${esc(tPgEn('search_ph'))}" autocomplete="off" />
          </label>
        </div>
        <div class="all-grid" id="pgAllGamesGrid">${tiles}</div>
        <div class="empty-state" id="pgEmptyState" style="display:none">
          <h3 data-pg-text="empty_t" data-i18n-skip>${esc(tPgEn('empty_t'))}</h3>
          <p data-pg-text="empty_p" data-i18n-skip>${esc(tPgEn('empty_p'))}</p>
          ${pgLeafTag('button', 'btn-toy btn-sun', 'reset_filters', 'type="button" id="pgResetFilters"')}
        </div>
        <div class="other-cats-bar">
          <b data-pg-text="other_cat_t" data-i18n-skip>${esc(tPgEn('other_cat_t'))}</b>
          <div class="arena-links">
            <a class="arena-chip" href="https://duelfolk.com/math/"><span class="dot" style="background:#f59e0b"></span>Math</a>
            <a class="arena-chip" href="https://duelfolk.com/memory/"><span class="dot" style="background:#8b5cf6"></span>Memory</a>
            <a class="arena-chip" href="https://duelfolk.com/quiz/"><span class="dot" style="background:#ec4899"></span>Quiz</a>
          </div>
        </div>
      </div>
    </section>
  </main>`;
}

function buildLobbyMain(slug: Slug, origMain: string): string {
  const md = createDoc(origMain);
  const h1Node = md.findAll((n) => n.tag === 'h1')[0];
  const h1Html = h1Node ? setOpenTag(h1Node.outer, addClass(h1Node.openTag, 'hero-title')) : `<h1 class="hero-title">${esc(tEn(NAV_KEY[slug]))}</h1>`;
  const subNode = md.findAll((n) => n.tag === 'p' && hasClass(n.openTag, 'sub'))[0];
  const subHtml = subNode
    ? setOpenTag(subNode.outer, setClass(subNode.openTag, 'hero-sub'))
    : `<p class="hero-sub">${esc(tEn('home_v2.why_friend_t'))}</p>`;

  const chipsWrap = md.findAll((n) => hasClass(n.openTag, 'chips'))[0];
  const chipTags: string[] = [];
  if (chipsWrap) {
    const chipNodes = createDoc(chipsWrap.inner).findAll((n) => n.tag === 'span' && hasClass(n.openTag, 'chip'));
    for (const ch of chipNodes) {
      const label = createDoc(ch.inner).findAll((n) => getAttr(n.openTag, 'data-i18n') !== null)[0];
      if (!label) continue;
      const key = getAttr(label.openTag, 'data-i18n')!;
      chipTags.push(`<span class="pg-tag"><i></i><span data-i18n="${key}">${label.inner}</span></span>`);
    }
  }
  const tagRow = chipTags.length ? `<div class="pg-tag-row">${chipTags.join('')}</div>` : '';

  const modeLinks = md.findAll((n) => n.tag === 'a' && hasClass(n.openTag, 'mode'));
  const soonNodes = md.findAll((n) => hasClass(n.openTag, 'mode') && hasClass(n.openTag, 'soon'));

  const cards: { mode: string; href: string; st: ModeStyle; titleHtml: string }[] = [];
  modeLinks.forEach((a) => {
    const mode = getAttr(a.openTag, 'data-mode') || 'ai';
    const href = getAttr(a.openTag, 'href') || `/games/${slug}/?mode=ai`;
    const st = MODE_STYLES[mode] || MODE_STYLES.ai;
    const label = createDoc(a.inner).findAll((n) => getAttr(n.openTag, 'data-i18n') !== null)[0];
    const titleHtml = label
      ? `<span class="mc-name" data-i18n="${getAttr(label.openTag, 'data-i18n')}">${label.inner}</span>`
      : `<span class="mc-name">${esc(mode)}</span>`;
    cards.push({ mode, href, st, titleHtml });
  });

  let selIdx = cards.findIndex((c) => c.mode === 'ai');
  if (selIdx < 0) selIdx = 0;
  const sel = cards[selIdx] || { mode: 'ai', href: `/games/${slug}/?mode=ai`, st: MODE_STYLES.ai, titleHtml: esc('Play vs AI') };

  const gridCls = cards.length === 3 ? 'mode-grid mc-grid-3 mc-grid-narrow' : 'mode-grid';
  const cardsHtml = cards.map((c, i) => `<a class="mode-card${i === selIdx ? ' is-selected' : ''}" href="${c.href}" data-mode="${esc(c.mode)}" data-color="${c.st.color}">
    <span class="mc-check">${ICO_CHECK_CIRCLE}</span>
    <span class="mc-stage ${c.st.stage}">${c.st.art}</span>
    <span class="mc-body">
      ${c.titleHtml}
      <span class="mc-chip" style="--chip-dot:${c.st.dot}"><i style="background:${c.st.dot}"></i><span data-pg-text="${c.st.chip}" data-i18n-skip>${esc(tPgEn(c.st.chip))}</span></span>
    </span>
  </a>`).join('');

  const soonHtml = soonNodes.length ? `<div class="pg-soon-strip">
    <span class="pg-soon-tag">SOON</span>
    ${soonNodes.map((sn) => {
      const label = createDoc(sn.inner).findAll((n) => getAttr(n.openTag, 'data-i18n') !== null)[0];
      return `<span class="pg-soon-item">${label ? `<span data-i18n="${getAttr(label.openTag, 'data-i18n')}">${label.inner}</span>` : ''}</span>`;
    }).join('')}
    <span class="pg-soon-note" data-pg-text="soon_note" data-i18n-skip>${esc(tPgEn('soon_note'))}</span>
  </div>` : '';

  const quickPlayHref = (cards.find((c) => c.mode === 'ai') || sel).href;

  const lbRankRows = md.findById('rankRows');
  const rankRowsHtml = lbRankRows
    ? setOpenTag(lbRankRows.outer, addClass(lbRankRows.openTag, 'pg-rank-rows'))
    : `<div class="pg-rank-rows" id="rankRows" aria-live="polite"><div class="rank-empty">Loading the standings…</div></div>`;

  const inputNode = md.findAll((n) => n.tag === 'input' && getAttr(n.openTag, 'id') === 'roomInput')[0];
  const roomInputHtml = inputNode ? setOpenTag(inputNode.outer, addClass(inputNode.openTag, 'code-input')) : '';

  const createNode = md.findById('createRoom');

  // Clean class list on room buttons to only keep btn-toy + id (styles come from .pg-room-btns #id)
  const cleanRoomBtn = (outer: string, extraClass = 'btn-toy') => {
    const n = createDoc(outer).extractAt(0);
    let ot = n.openTag;
    if (/\sclass\s*=/.test(ot)) ot = ot.replace(/\sclass\s*=\s*("[^"]*"|'[^']*')/i, ` class="${extraClass}"`);
    else ot = ot.replace(/^<([a-zA-Z0-9:-]+)/, `<$1 class="${extraClass}"`);
    return setOpenTag(outer, ot);
  };
  const createBtnHtml = createNode ? cleanRoomBtn(createNode.outer) : `<a class="btn-toy" id="createRoom" href="/games/${slug}/?mode=friend">${bi('bl.bl_panel_room_create')}</a>`;
  const joinNode = md.findById('joinRoom');
  const joinBtnHtml = joinNode ? cleanRoomBtn(joinNode.outer) : `<button class="btn-toy" id="joinRoom" type="button">${bi('bl.bl_panel_room_join')}</button>`;
  const errNode = md.findById('roomErr');
  const errHtml = errNode ? setOpenTag(errNode.outer, setClass(errNode.openTag, 'pg-err')) : `<p class="pg-err" id="roomErr" role="alert"></p>`;

  const quickLinks = `<div class="pg-quick-links">
    <a href="/rank/"><span class="ql-dot" style="background:#f59e0b"></span>${bi('nav.leaderboard')}</a>
    <a href="/tournament/"><span class="ql-dot" style="background:#ec4899"></span>${bi('nav.tournament')}</a>
    <a href="/how-to-play/${slug}/"><span class="ql-dot" style="background:#0074e0"></span>${bi('home_v2.how_to_play')}</a>
  </div>`;

  // How-to-play 4 steps
  const stepNodes = md.findAll((n) => n.tag === 'div' && hasClass(n.openTag, 'step')).filter((n) => {
    const cd = createDoc(n.inner);
    const t = cd.findAll((x) => x.tag === 'b')[0];
    const b = cd.findAll((x) => x.tag === 'span' && !hasClass(x.openTag, 'sn'))[0];
    return Boolean(t && b);
  });
  const stepsHtml = stepNodes.length ? `<div class="pg-subblock">
    <div class="pg-subblock-head"><h3>${bi('arenaHall.howTitle')}</h3></div>
    <div class="pg-steps-grid">
      ${stepNodes.slice(0, 4).map((sn, i) => {
        const cd = createDoc(sn.inner);
        const tn = cd.findAll((x) => x.tag === 'b')[0]!;
        const bn = cd.findAll((x) => x.tag === 'span' && !hasClass(x.openTag, 'sn'))[0]!;
        const kt = getAttr(tn.openTag, 'data-i18n');
        const kb = getAttr(bn.openTag, 'data-i18n');
        const ta = kt ? ` data-i18n="${kt}"` : '';
        const ba = kb ? ` data-i18n="${kb}"` : '';
        return `<div class="pg-step"><span class="step-num">${i + 1}</span><h4${ta}>${tn.inner}</h4><p${ba}>${bn.inner}</p></div>`;
      }).join('')}
    </div>
  </div>` : '';

  const ladderTitle = md.findAll((n) => hasClass(n.openTag, 'ladder-title'))[0];
  const tiersNode = md.findAll((n) => hasClass(n.openTag, 'tiers'))[0];
  const ladderHtml = tiersNode && ladderTitle ? `<div class="pg-ladder-card">
    <div class="pg-ladder-head">
      <b>${(() => {
        const s = createDoc(ladderTitle.inner).findAll((x) => x.tag === 'span')[0];
        return s ? bi(getAttr(s.openTag, 'data-i18n') || 'home_v2.ladder_title') : bi('home_v2.ladder_title');
      })()}</b>
      <span>${(() => {
        const sm = createDoc(ladderTitle.inner).findAll((x) => x.tag === 'small')[0];
        const k = sm ? getAttr(sm.openTag, 'data-i18n') : null;
        return k ? `<span data-i18n="${k}">${sm!.inner}</span>` : esc(tEn('arenaHall.ladderNote'));
      })()}</span>
    </div>
    <div class="tiers">${tiersNode.inner.replace(/(<i[^>]*style="height:)(\d+)(px")/g, (_, pre, h, post) => `${pre}${Math.round(Number(h) * 1.45)}${post}`)}</div>
  </div>` : '';

  return `<main class="pg-main">
    <section class="zone zone-mint">
      <div class="zone-inner">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Board</a><span class="crumb-sep">/</span>${bi(NAV_KEY[slug])}</nav>
        <div class="hero-split">
          <div>
            <div class="eyebrow-pill"><span class="eyebrow-dot" style="background:#14b8a6"></span>${pgSpan('lobby_eyebrow')}</div>
            ${h1Html}
            ${subHtml}
            ${tagRow}
            <div class="btn-row" style="margin-top:24px">
              <a class="btn-toy btn-sun" href="${quickPlayHref}">${ICO_BOLT}${pgSpan('quick_play')}</a>
              <a class="btn-toy btn-white" href="#modes">${ICO_GRID}${pgSpan('all_modes')}</a>
            </div>
            ${quickLinks}
          </div>
          <div class="lobby-showcase">
            <div class="ls-float-a"><span class="live-dot"></span>${pgSpan('lobby_float_a')}</div>
            <div class="ls-main"><img src="/playground-assets/games/${slug}.svg" alt="${esc(tEn(NAV_KEY[slug]))}" /></div>
            <div class="ls-float-b" data-pg-text="free_noreg" data-i18n-skip>${esc(tPgEn('free_noreg'))}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="zone zone-pink slant-top-r" id="modes">
      <div class="zone-inner">
        ${zoneHead('badge-pink', BADGE_SWORDS, pgSpan('choose_duel'), pgSpan('choose_duel_sub'), `<span class="count-chip">${pgSpan('all_modes')}</span>`)}
        <div class="${gridCls}" style="--mc-cols:${cards.length === 6 ? 3 : Math.min(5, Math.max(1, cards.length))}">${cardsHtml}</div>
        ${soonHtml}
        <div class="start-bar">
          <div class="sb-left">
            <span class="sb-swatch" id="pgStartSwatch" style="background:${sel.st.color}"></span>
            <div><b id="pgStartName">${sel.titleHtml.replace(/^<span class="mc-name"[^>]*>|<\/span>$/g, '')}</b><span id="pgStartChip" data-pg-text="${sel.st.chip}" data-i18n-skip>${esc(tPgEn(sel.st.chip))}</span></div>
          </div>
          <a class="btn-toy btn-sun" id="pgLobbyStartBtn" href="${sel.href}" data-mode="${esc(sel.mode)}">${ICO_PLAY}${pgSpan('start_cta')}</a>
        </div>
      </div>
    </section>

    <section class="zone zone-ice slant-top-l">
      <div class="zone-inner">
        <div class="lobby-bottom-grid">
          <div class="lb-card">
            <div class="card-h"><span class="ch-title" data-pg-text="lb_title" data-i18n-skip>${esc(tPgEn('lb_title'))}</span><a class="ch-link" href="/rank/">${bi('home_v2.lb_full')} →</a></div>
            ${rankRowsHtml}
            <p class="pg-note" style="margin:14px 0 0">${bi('arenaHall.ladderNote')}</p>
          </div>
          <div class="join-card">
            <div class="card-h"><span class="ch-title">${bi('bl.bl_panel_room_title')}</span></div>
            <p class="pg-note" data-i18n="bl.bl_panel_room_note">${esc(tEn('bl.bl_panel_room_note'))}</p>
            <span class="pg-field-label">${bi('bl.bl_panel_room_label')}</span>
            ${roomInputHtml}
            <div class="pg-room-btns">${createBtnHtml}${joinBtnHtml}</div>
            ${errHtml}
          </div>
        </div>
        ${stepsHtml}
        ${ladderHtml}
      </div>
    </section>
  </main>`;
}

/* ---------------- Body shell assembly ---------------- */
function isDirectChrome(n: NodeInfo): boolean {
  if (n.tag === 'aside' && (getAttr(n.openTag, 'id') === 'sidebar' || hasClass(n.openTag, 'sidebar'))) return true;
  if (n.tag === 'div' && hasClass(n.openTag, 'topbar')) return true;
  if (n.tag === 'div' && getAttr(n.openTag, 'id') === 'overlay') return true;
  return false;
}

function transformPortalBody(html: string, mode: 'home' | 'lobby' | 'content', slug: Slug | null): string {
  const doc = createDoc(html);
  const bodyM = /<body\b[^>]*>/i.exec(html);
  if (!bodyM || bodyM.index === undefined) return html;
  const bodyStart = bodyM.index;
  const bodyOpenEnd = bodyStart + bodyM[0].length;
  const bodyCloseStart = html.toLowerCase().lastIndexOf('</body>');
  if (bodyCloseStart < bodyOpenEnd) return html;

  const mainPart = doc.topLevel(bodyOpenEnd, bodyCloseStart).find((p) => p.kind === 'element' && p.node && p.node.tag === 'main');
  const footerPart = doc.topLevel(bodyOpenEnd, bodyCloseStart).find((p) => p.kind === 'element' && p.node && p.node.tag === 'footer');
  const origMain = mainPart && mainPart.node ? mainPart.node.outer : '';
  const origFooter = footerPart && footerPart.node ? footerPart.node.outer : '';

  let newMain: string;
  if (mode === 'home') newMain = buildHomeMain();
  else if (mode === 'lobby' && slug) newMain = buildLobbyMain(slug, origMain);
  else newMain = origMain; // 内容页保留原 <main> 内全部模块与 ID，仅换外壳与皮肤

  const legacyNodes: string[] = [];
  const parts = doc.topLevel(bodyOpenEnd, bodyCloseStart);
  let rebuiltMiddle = '';
  let mainInserted = false;

  for (const part of parts) {
    if (part.kind === 'raw') {
      rebuiltMiddle += part.raw;
      continue;
    }
    const n = part.node!;
    if (isDirectChrome(n)) {
      legacyNodes.push(n.outer);
      continue;
    }
    if (n.tag === 'main') {
      rebuiltMiddle += '\n' + newMain + '\n';
      mainInserted = true;
      continue;
    }
    if (n.tag === 'footer') {
      rebuiltMiddle += '\n' + (origFooter ? cleanMainClass(origFooter) : '') + '\n';
      continue;
    }
    rebuiltMiddle += part.raw;
  }
  if (!mainInserted) rebuiltMiddle = newMain + rebuiltMiddle;

  let legacyInner = legacyNodes.join('\n')
    .replace(/\sid="lang-switcher"/gi, ' data-pg-old-lsw="1"')
    .replace(/\sdata-lang-switcher(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/gi, '');

  const origBodyTag = bodyM[0];
  let newBodyTag: string;
  if (mode === 'home') newBodyTag = setClass(removeAttr(origBodyTag, 'data-shell'), 'home-v2 pg-shell pg-home');
  else if (mode === 'lobby') newBodyTag = setClass(removeAttr(origBodyTag, 'data-shell'), 'home-v2 pg-shell pg-lobby');
  else {
    const dp = getAttr(origBodyTag, 'data-page');
    let ot = removeAttr(origBodyTag, 'data-shell');
    ot = setClass(ot, 'home-v2 pg-shell pg-content');
    newBodyTag = dp !== null ? setAttr(ot, 'data-page', dp) : ot;
  }

  const aiPlay = `/games/${slug || 'chess'}/lobby/`;
  const navHtml = pgNav(mode === 'home', mode === 'lobby' ? firstAiHref(origMain, aiPlay) : aiPlay);
  const legacyHtml = legacyInner.trim()
    ? `<div class="pg-legacy-chrome" aria-hidden="true">${legacyInner}</div>`
    : '';

  let out = html.slice(0, bodyStart) + newBodyTag + '\n' + navHtml + '\n' + legacyHtml + rebuiltMiddle + html.slice(bodyCloseStart);
  out = out.replace('</body>', '<script src="/js/playground-shell.js?v=2" defer></script>\n</body>');
  out = injectHead(out, true);
  return out;
}

function removeAttr(openTag: string, name: string): string {
  return openTag.replace(new RegExp('\\s+' + name + '(?:\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s>]+))?', 'gi'), '');
}
function setAttr(openTag: string, name: string, value: string): string {
  if (getAttr(openTag, name) !== null) {
    return openTag.replace(new RegExp('(\\s' + name + '\\s*=\\s*)("[^"]*"|\'[^\']*\')', 'i'), `$1"${value}"`);
  }
  return openTag.replace(/>$/, ` ${name}="${value}">`);
}
function firstAiHref(origMain: string, fallback: string): string {
  const a = createDoc(origMain).findAll((n) => n.tag === 'a' && hasClass(n.openTag, 'mode') && getAttr(n.openTag, 'data-mode') === 'ai')[0];
  return a ? getAttr(a.openTag, 'href') || fallback : fallback;
}

function injectHead(html: string, withPortalCss: boolean): string {
  const links = (withPortalCss ? '<link id="pgPortalCss" rel="stylesheet" href="/css/playground-portal.css?v=pg1">\n  ' : '') +
    '<link id="pgBoardCss" rel="stylesheet" href="/css/playground-board.css?v=pg1">\n';
  return html.replace(/<\/head>/i, '  ' + links + '</head>');
}

function transformMatch(html: string): string {
  const bodyM = /<body\b[^>]*>/i.exec(html);
  if (!bodyM || bodyM.index === undefined) return html;
  const newTag = addClass(bodyM[0], 'pg-match-page');
  const s = html.slice(0, bodyM.index) + newTag + html.slice(bodyM.index + bodyM[0].length);
  return injectHead(s, false);
}

export function playgroundHtmlTransform(html: string, relFilename: string): string {
  const rel = relFilename.replace(/\\/g, '/');
  const mLobby = rel.match(/(?:^|\/)games\/(chess|xiangqi|go|gomoku|reversi|checkers|connect4|tictactoe)\/lobby\/index\.html$/);
  if (mLobby) return transformPortalBody(html, 'lobby', mLobby[1] as Slug);
  if (/(?:^|\/)games\/[a-z0-9-]+\/index\.html$/.test(rel)) return transformMatch(html);
  if (/(?:^|\/)index\.html$/.test(rel) && !rel.includes('/games/') && !rel.includes('/how-to-play/') && !rel.includes('/rank/') && !rel.includes('/stats/') && !rel.includes('/shop/') && !rel.includes('/tournament/')) {
    return transformPortalBody(html, 'home', null);
  }
  return transformPortalBody(html, 'content', null);
}

export function playgroundShell() {
  return {
    name: 'playground-shell',
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, ctx?: { filename?: string }) {
        const filename = (ctx && ctx.filename ? ctx.filename : '').replace(/\\/g, '/');
        const rootNorm = ROOT.replace(/\\/g, '/');
        const rel = filename.indexOf(rootNorm + '/') === 0 ? filename.slice(rootNorm.length + 1) : filename;
        if (!rel) return html;
        return playgroundHtmlTransform(html, rel);
      },
    },
  };
}

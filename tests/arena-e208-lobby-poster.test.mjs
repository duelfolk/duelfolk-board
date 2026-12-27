import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const LANGS = ['en', 'zh', 'ja', 'es', 'fr', 'de'];
const GAMES = [
  { slug: 'reversi', h1Keys: ['bm.bm_reversi_hero_h1_a', 'bm.bm_reversi_hero_h1_b'], poster: 'reversi.webp', soonLabels: ['Random Match'], navKey: 'nav.othello' },
  { slug: 'connect4', h1Keys: ['bm.bm_c4_hero_h1_a', 'bm.bm_c4_hero_h1_b'], poster: 'connect4.webp', soonLabels: ['Random Match', 'Tournament'], navKey: 'nav.connect4' },
  { slug: 'xiangqi', h1Keys: ['bm.bm_xiangqi_hero_h1_a', 'bm.bm_xiangqi_hero_h1_b'], poster: 'xiangqi.webp', soonLabels: ['Random Match', 'Tournament'], navKey: 'nav.xiangqi' },
  { slug: 'checkers', h1Keys: ['bm.bm_checkers_hero_h1_a', 'bm.bm_checkers_hero_h1_b'], poster: 'checkers.webp', soonLabels: ['Random Match', 'Tournament'], navKey: 'nav.checkers' },
];
const MIN_GRID = { reversi: 5, connect4: 4, xiangqi: 4, checkers: 4 };

function getByPath(obj, dotted) {
  return dotted.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
}

const dicts = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(read(`public/i18n/${l}.json`))]));

test('E2-08 四个目标大厅复用深色海报 hero，海报 ≤60KB 且非占位紫方框', () => {
  for (const g of GAMES) {
    const html = read(`games/${g.slug}/lobby/index.html`);
    assert.ok(html.includes(`<section class="g-hero arena-ghero" data-game="${g.slug}">`), `${g.slug} hero class`);
    assert.ok(html.includes(`src="/src/assets/arena/posters/${g.poster}"`), `${g.slug} poster src`);
    assert.match(html, /<img class="arena-ghero-bg"[^>]*width="640" height="640"[^>]*fetchpriority="high" decoding="async">/, `${g.slug} poster width/height/fetchpriority/decoding`);
    const p = path.join(ROOT, 'src/assets/arena/posters', g.poster);
    const size = fs.statSync(p).size;
    assert.ok(size > 2000 && size <= 60 * 1024, `${g.poster} size ${size} not in (2KB, 60KB]`);
    assert.ok(html.includes('class="gcover"'), `${g.slug} gcover node preserved`);
  }
});

test('E2-08 H1 双节点结构与词典渲染契约保持（FIXED_SPLIT_H1 不破）', () => {
  for (const g of GAMES) {
    const html = read(`games/${g.slug}/lobby/index.html`);
    const h1 = (html.match(/<h1>[\s\S]*?<\/h1>/) || [])[0];
    assert.ok(h1, `${g.slug} h1 exists`);
    assert.equal((h1.match(/data-i18n=/g) || []).length, 2, `${g.slug} h1 two data-i18n nodes`);
    assert.ok(h1.includes(`<span data-i18n="${g.h1Keys[0]}">`) && h1.includes(`<em data-i18n="${g.h1Keys[1]}">`), `${g.slug} h1 exact keys`);
    assert.ok(!h1.includes('data-i18n-html'), `${g.slug} no data-i18n-html`);
  }
});

test('E2-08 主玩法网格只有可用 <a> 模式，SOON 仅以非网格紧凑提示条呈现', () => {
  for (const g of GAMES) {
    const html = read(`games/${g.slug}/lobby/index.html`);
    const gridOpen = html.indexOf('<div class="modes" id="modeGrid">');
    assert.ok(gridOpen > 0, `${g.slug} modeGrid exists`);
    // 模式卡内部结构简单（mi + mt 两层 div），用非贪婪块提取每个顶层卡片节点
    const rest = html.slice(gridOpen, html.indexOf('</section>', gridOpen));
    const gridInner = rest.slice(0, rest.indexOf('\n      </div>'));
    assert.ok(!gridInner.includes('aria-disabled') && !gridInner.includes('mode soon') && !gridInner.includes('soon-pill'), `${g.slug} modeGrid contains no disabled/SOON placeholder`);
    const anchors = gridInner.match(/<a class="mode" /g) || [];
    assert.equal(anchors.length, MIN_GRID[g.slug], `${g.slug} usable anchor count`);
    assert.ok(!/<div class="mode[ "]/g.test(gridInner), `${g.slug} modeGrid no div.mode children`);
    assert.ok(gridInner.includes('data-mode="ai"') && gridInner.includes('data-mode="friend"'), `${g.slug} keeps ai & friend mode cards`);
    if (g.slug === 'reversi') assert.ok(gridInner.includes('href="/tournament/"'), 'reversi keeps live tournament link');

    const gridCloseIdx = html.indexOf('\n      </div>', gridOpen) + '\n      </div>'.length;
    const gridSectionEnd = html.indexOf('</section>', gridOpen);
    const stripMatch = html.match(/<p class="lobby-soon-strip"[^>]*>[\s\S]*?<\/p>/);
    assert.ok(stripMatch, `${g.slug} lobby-soon-strip exists outside grid`);
    assert.ok(html.indexOf(stripMatch[0]) >= gridCloseIdx && html.indexOf(stripMatch[0]) < gridSectionEnd, `${g.slug} strip placed after grid close and before section end`);
    assert.equal((stripMatch[0].match(/class="lobby-soon-item"/g) || []).length, g.soonLabels.length, `${g.slug} soon item count`);
    assert.ok(stripMatch[0].includes('data-i18n="bm.bm_mt_random"') && stripMatch[0].includes('data-i18n="bl.bl_soon_pill"'), `${g.slug} strip i18n keys`);
  }
});

test('E2-08 主次 CTA 指向正确 AI / 好友入口，图标统一线性几何，建房/联机节点与脚本绑定未破坏', () => {
  for (const g of GAMES) {
    const html = read(`games/${g.slug}/lobby/index.html`);
    assert.ok(html.includes(`<a class="arena-cta-primary" href="/games/${g.slug}/?mode=ai" data-i18n="bg.bg_mode_engine">Play the engine</a>`), `${g.slug} primary CTA`);
    assert.ok(html.includes(`<a class="arena-cta-ghost" href="/games/${g.slug}/?mode=friend" data-i18n="home_v2.why_friend_t">Play a friend</a>`), `${g.slug} ghost CTA`);
    assert.ok(!/fill="#(?:fff|7C3AED|F59E0B)"/i.test(html), `${g.slug} old solid multicolor symbol removed`);
    assert.ok(html.includes('<symbol id="mi-engine"') && html.includes('class="mi-ico"'), `${g.slug} linear icon refs`);
    for (const id of ['id="roomInput"', 'id="createRoom"', 'id="joinRoom"', 'id="roomErr"', 'id="rankRows"']) {
      assert.ok(html.includes(id), `${g.slug} keeps ${id}`);
    }
    assert.ok(html.includes('dictVersion:91'), `${g.slug} dictVersion 91 unchanged`);
    assert.ok(html.includes('content="#F4F5F9"'), `${g.slug} theme-color unchanged`);
    const ts = read(`src/games/${g.slug}/lobby.ts`);
    assert.ok(ts.includes("import '../../styles/arena-lobby.css';"), `${g.slug} lobby.ts imports arena-lobby.css`);
    assert.ok(ts.includes("input?.addEventListener('keydown'") || ts.includes("input.addEventListener('keydown'"), `${g.slug} input Enter binding`);
    assert.ok(ts.includes("$('joinRoom')?.addEventListener('click', go)"), `${g.slug} joinRoom click binding`);
  }
});

test('E2-08 全部新增 data-i18n 键在六语词典非空且英文值与 HTML 静态文案一致', () => {
  const requiredKeys = ['bg.bg_mode_engine', 'home_v2.why_friend_t', 'bm.bm_mt_random', 'bm.bm_mt_tournament', 'bl.bl_soon_pill', 'bm.bm_chip_pass_play', 'bm.bm_chip_no_login'];
  for (const g of GAMES) requiredKeys.push(g.navKey, ...g.h1Keys);
  for (const k of requiredKeys) {
    for (const l of LANGS) {
      const v = getByPath(dicts[l], k);
      assert.ok(typeof v === 'string' && v.trim().length > 0, `${l} missing non-empty key ${k}`);
    }
  }
  assert.equal(dicts.zh['bg'].bg_mode_engine, '与 AI 对战');
  assert.equal(dicts.en['bg'].bg_mode_engine, 'Play the engine');
});

test('E2-08 arena-lobby.css 无 @layer / --brand 声明，保留动效降级且新增作用域规则齐全', () => {
  const css = read('src/styles/arena-lobby.css');
  assert.ok(!css.includes('@layer'), 'no @layer');
  assert.ok(!/--brand-[a-z0-9-]+\s*:/i.test(css), 'no --brand-* declaration');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'keeps reduced motion media');
  assert.ok(css.includes('html[data-motion="reduced"]'), 'keeps data-motion reduced');
  for (const needle of [
    '.home-v2 .g-hero.arena-ghero[data-game] h1 em',
    'color: #DDD6FE',
    '.home-v2 .g-hero.arena-ghero[data-game] .arena-ghero-actions',
    'min-height: 44px',
    '.home-v2 .lobby-soon-strip',
    'position: static',
  ]) assert.ok(css.includes(needle), `css missing ${needle}`);
  // chess 大厅自身契约保持原样
  const chessHtml = read('games/chess/lobby/index.html');
  assert.ok(chessHtml.includes('src="/src/assets/arena/posters/featured-chess.webp"'), 'chess still uses featured-chess.webp');
  assert.ok(!chessHtml.includes('data-game='), 'chess hero not tagged with E2-08 data-game');
  assert.ok(chessHtml.includes('class="mode soon"'), 'chess grid contract untouched');
});

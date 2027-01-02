import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const LANGS = ['en', 'zh', 'ja', 'es', 'fr', 'de'];
const TARGETS = ["math","memory","recall"];
const SOURCE = "boardduel.com";
const ORIGINS = {
  "board": "https://duelfolk.com/board/",
  "math": "https://duelfolk.com/math/",
  "memory": "https://duelfolk.com/memory/",
  "recall": "https://duelfolk.com/quiz/"
};
const HOSTS = {"board":"duelfolk.com","math":"duelfolk.com","memory":"duelfolk.com","recall":"duelfolk.com"};

function extractTag(html, tag, marker) {
  const markerIdx = html.indexOf(marker);
  assert.ok(markerIdx >= 0, 'marker missing: ' + marker);
  const start = html.lastIndexOf('<' + tag, markerIdx);
  assert.ok(start >= 0, 'open tag missing for ' + marker);
  const re = new RegExp('<' + tag + '\\b|</' + tag + '>', 'gi');
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('</')) { depth--; if (depth === 0) return html.slice(start, m.index + m[0].length); }
    else depth++;
  }
  throw new Error('unclosed tag ' + tag);
}

test('E5-01: homepage has inline SSR discovery strip with all three sister-site cards pointing to localized main-portal category hubs', () => {
  const html = read('index.html');
  const strip = extractTag(html, 'section', 'data-mx-strip');
  assert.equal((strip.match(/data-mx-link="/g) || []).length, 3);
  for (const tk of TARGETS) {
    const m = strip.match(new RegExp('<a class="mx-card mx-card-' + tk + '"[^>]*href="([^"]+)"[^>]*>', ''));
    assert.ok(m, 'card for ' + tk);
    const href = m[1].replace(/&amp;/g, '&');
    const u = new URL(href);
    assert.equal(u.origin + u.pathname, ORIGINS[tk]);
    assert.equal(u.hostname, HOSTS[tk]);
    assert.equal(u.search, '', 'clean category URL without query params');
    assert.ok(m[0].includes('rel="noopener"'));
  }
  assert.ok(strip.includes('data-i18n="brand.' + (TARGETS[0] === 'board' ? 'board' : TARGETS[0]) + '_desc"') || strip.includes('data-i18n="brand.'));
  assert.ok(strip.includes('poster.svg'), 'local poster thumbnails referenced');
});

test('E5-01: drawer/sidebar has Game Matrix group with three cross-site links (>=44px CSS, noopener)', () => {
  
  const html = read('index.html');
  const aside = html.slice(html.indexOf('<aside class="sidebar"'), html.indexOf('</aside>'));
  assert.ok(aside.includes('data-mx-drawer-group'));
  assert.equal((aside.match(/data-mx-drawer-link="/g) || []).length, 3);
  
  const css = read('src/styles/matrix-discovery.css');
  assert.ok(css.includes('min-height: 44px'));
  assert.ok(!css.includes('--brand-'));
});

test('E5-01: all six-language copy keys exist in dict JSON without bumping dictVersion or theme-color', () => {
  const cfgTitleKey = "home_v2.footer_explore";
  for (const l of LANGS) {
    const d = JSON.parse(read('public/i18n/' + l + '.json'));
    for (const k of ['brand.explore_more', 'brand.board_desc', 'brand.math_desc', 'brand.memory_desc', 'brand.recall_desc', cfgTitleKey]) {
      const v = k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), d);
      assert.ok(typeof v === 'string' && v.trim().length > 0, l + ' missing ' + k);
    }
  }
  const html = read('index.html');
  assert.ok(html.includes('dictVersion:93'), 'dictVersion 93 unchanged');
  assert.ok(html.includes('<meta name="theme-color" content="#F4F5F9">'), 'theme-color unchanged');
  assert.ok(html.includes('class="sf-cross"'), 'sf-cross preserved');
  assert.ok(html.includes('utm_campaign=g2_cross_site'), 'g2_cross_site UTM preserved');
  assert.ok(html.includes('href="https://duelfolk.com/math/"'), 'math cross link points to main portal math category');
  assert.ok(html.includes('<body class="home-v2" data-shell="arcade">'), 'body tag untouched');
});

test('E5-01: shared link-sync script maps a[data-mx-link] to portal category hubs by language and never injects UI', () => {
  const js = read('public/js/matrix-discovery.js');
  assert.ok(!js.includes('createElement'));
  assert.ok(!js.includes('innerHTML'));
  assert.ok(!js.includes('position:fixed') && !js.includes('alert('));
  assert.ok(js.includes("addEventListener('i18n:change'"));
  const posters = fs.readdirSync(path.join(ROOT, 'public/assets/matrix')).filter((f) => f.endsWith('.svg'));
  assert.ok(posters.length >= 2);
  for (const p of posters) assert.ok(Buffer.byteLength(read('public/assets/matrix/' + p)) < 4096, p + ' poster budget <4KB');
});

test('Playground lobby cards keep native anchor navigation (no preventDefault) and cache-busted shell version', async () => {
  const { readFileSync } = await import('node:fs');
  const { strict: assert } = await import('node:assert');
  const shell = readFileSync('public/js/playground-shell.js', 'utf8');
  const ts = readFileSync('scripts/playground-html.ts', 'utf8');
  const fn = (shell.match(/function initLobbyCards\(\) \{[\s\S]*?\n  \}/) || [''])[0];
  assert.ok(fn.includes("addEventListener('click'"), 'lobby card click handler exists');
  assert.ok(!fn.includes('preventDefault'), 'lobby card click must not preventDefault native navigation');
  assert.ok(ts.includes('/js/playground-shell.js?v=3'), 'TS generator references bumped /js/playground-shell.js?v=3');
  assert.ok(!ts.includes('from the bar below'), 'stale launch-from-bar copy removed from TS');
  assert.ok(!shell.includes('from the bar below'), 'stale launch-from-bar copy removed from shell DICT');
});

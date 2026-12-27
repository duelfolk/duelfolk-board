import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SQUARE = ['chess', 'gomoku', 'tictactoe', 'connect4', 'reversi', 'go', 'xiangqi', 'checkers'];

test('E3-03 首页 Featured 海报具备 srcset/sizes 且原 src 保留，移动端单图远低于 120KB', () => {
  const html = read('index.html');
  assert.ok(html.includes('src="/src/assets/arena/posters/featured-chess.webp"'), '保留原 featured src 回退');
  const m = html.match(/<img class="arena-feature-bg"[^>]*srcset="([^"]+)"[^>]*sizes="([^"]+)"[^>]*>/);
  assert.ok(m, 'Featured 海报含 srcset 与 sizes');
  assert.ok(m[2].includes('vw'), 'sizes 使用视口单位');
  const urls = m[1].split(',').map((s) => s.trim().split(/\s+/)[0]);
  assert.ok(urls.length >= 4, '至少 4 档响应式宽度');
  for (const u of urls) {
    const p = path.join(ROOT, 'public', u.replace(/^\//, ''));
    assert.ok(fs.existsSync(p), 'srcset 文件存在于 public: ' + u);
    const sz = fs.statSync(p).size;
    assert.ok(sz <= 120 * 1024, u + ' ≤120KB，实测 ' + sz);
  }
  const first = path.join(ROOT, 'public', urls[0].replace(/^\//, ''));
  assert.ok(fs.statSync(first).size < 20 * 1024, '390w 移动端海报 <20KB');
});

test('E3-03 首页 8 张卡片海报全部 srcset + loading="lazy" 且 .gcard 契约不破', () => {
  const html = read('index.html');
  assert.equal((html.match(/class="gcard"/g) || []).length, 8, '.gcard 恰好 8 张');
  for (const g of SQUARE) {
    assert.ok(html.includes('/src/assets/arena/posters/' + g + '.webp'), '保留原 ' + g + '.webp 路径');
    const re = new RegExp('<img src="/src/assets/arena/posters/' + g + '\\.webp"[^>]*srcset="[^"]+"[^>]*loading="lazy"');
    assert.match(html, re, g + ' 卡片图具备 srcset 与 lazy');
  }
});

test('E3-03 5 个棋类大厅 arena-ghero-bg 具备 srcset/sizes 且属性顺序兼容 E2-08', () => {
  const pages = { checkers: 640, chess: 1600, connect4: 640, reversi: 640, xiangqi: 640 };
  for (const [slug, w] of Object.entries(pages)) {
    const html = read('games/' + slug + '/lobby/index.html');
    const re = new RegExp('<img class="arena-ghero-bg" src="[^"]+" srcset="[^"]+" sizes="[^"]+" alt="" width="' + w + '"');
    assert.match(html, re, slug + ' 海报 srcset/sizes 与 width 顺序正确');
    const sm = html.match(new RegExp('srcset="([^"]+)" sizes="([^"]+)" alt="" width="' + w + '" height="\\d+" fetchpriority="high" decoding="async">'));
    assert.ok(sm, slug + ' 保留 fetchpriority=high decoding=async 结尾');
    for (const part of sm[1].split(',')) {
      const u = part.trim().split(/\s+/)[0];
      const p = path.join(ROOT, 'public', u.replace(/^\//, ''));
      assert.ok(fs.existsSync(p), slug + ' srcset 文件存在 ' + u);
      assert.ok(fs.statSync(p).size <= 120 * 1024, slug + ' ' + u + ' ≤120KB');
    }
  }
});

test('E3-03 静态红线：theme-color 与 dictVersion:91 未改动', () => {
  const html = read('index.html');
  assert.ok(html.includes('dictVersion:91'), 'dictVersion:91 不变');
  assert.ok(/name="theme-color" content="#F4F5F9"/.test(html), 'theme-color #F4F5F9 不变');
});

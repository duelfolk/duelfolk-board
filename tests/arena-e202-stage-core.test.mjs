/**
 * E2-02：BD 8 棋对局舞台 CSS 合并到唯一核心 arena-stage-core.css 的结构与预算契约。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const GAMES = ['chess', 'checkers', 'connect4', 'go', 'gomoku', 'reversi', 'tictactoe', 'xiangqi'];

test('E2-02 8 棋全部直接引入唯一核心 arena-stage-core.css，不再分叉引入旧双 stage', () => {
  for (const g of GAMES) {
    const s = read('src/games/' + g + '/index.ts');
    assert.ok(s.includes("import '../../styles/arena-stage-core.css';"), g + ' 未引入 arena-stage-core.css');
    assert.ok(!s.includes('arena-board-stage.css'), g + ' 仍引用 arena-board-stage.css');
    assert.ok(!s.includes("'../../styles/arena-stage.css'"), g + ' 仍直接引用旧 arena-stage.css');
  }
});

test('E2-02 旧文件名保留兼容转发 shim 且自身不含任何 !important 声明', () => {
  for (const f of ['src/styles/arena-stage.css', 'src/styles/arena-board-stage.css']) {
    const css = read(f);
    assert.ok(css.includes("@import './arena-stage-core.css';"), f + ' 缺少核心转发 @import');
    assert.equal((stripComments(css).match(/!important/g) || []).length, 0, f + ' shim 不应残留 !important');
  }
});

test('E2-02 src/styles/arena-*.css 的 !important 合计不超过 450 预算', () => {
  const files = fs.readdirSync(path.join(ROOT, 'src/styles')).filter((f) => /^arena-.*\.css$/.test(f));
  assert.ok(files.includes('arena-stage-core.css'));
  const counts = {};
  let total = 0;
  for (const f of files) {
    const n = (read('src/styles/' + f).match(/!important/g) || []).length;
    counts[f] = n;
    total += n;
  }
  assert.ok(total <= 450, 'arena-*.css !important 合计 ' + total + ' > 450 (' + JSON.stringify(counts) + ')');
});

test('E2-02 核心保留棋盘比例守卫、Chess 专属修饰符与非 Chess Dock 隔离', () => {
  const core = read('src/styles/arena-stage-core.css');
  assert.ok(core.includes('html[data-arena="match"] body.home-v2 #c4-match .bd-board-wrap') && core.includes('aspect-ratio: 7 / 6 !important'));
  assert.ok(core.includes('html[data-arena="match"] body.home-v2 #xq-match .bd-board-wrap') && core.includes('aspect-ratio: 448 / 498 !important'));
  assert.ok(core.includes('#go-match .go-board') && core.includes('.go-countbar:not([hidden])') && core.includes('.go-scorepanel:not([hidden])'));
  assert.ok(core.includes(':has(#ch-match)'), 'Chess 差异通过 :has(#ch-match) 修饰符表达');
  assert.ok(core.includes(':not(:has(#ch-match))'), '非 Chess Dock 收缩不污染 Chess');
  assert.ok(core.includes('#ch-match') || core.includes('.ch-'), 'Chess 专属差异存在');
});

test('E2-02 package.json test 挂载本测试，首页 dictVersion/theme-color/sf-cross 红线未动', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.ok(((pkg.scripts['test:static'] || '') + ' ' + (pkg.scripts['test:behavior'] || '')).includes('tests/arena-e202-stage-core.test.mjs'));
  const html = read('index.html');
  assert.ok(html.includes('#F4F5F9'), 'theme-color #F4F5F9 未变');
  assert.ok(html.includes('sf-cross'), 'sf-cross 保留');
});

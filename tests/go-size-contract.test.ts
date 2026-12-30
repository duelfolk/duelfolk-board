/**
 * T-003（GD-GO-01 / GD-GO-02）围棋尺寸契约回归测试
 *
 * 背景（2026-12-30 全站评测）：
 *   engine.ts / render.ts 顶部注释写「支持 9 / 13 / 19 路」，产品层 src/games/go/index.ts
 *   却是 type Size = 19 + size: 19 as const；games/go/index.html 的 meta / og / twitter /
 *   JSON-LD / hero 首段还在宣传「9×9 / 13×13 / 19×19 boards」。9/13 路其实已于 2026-10-05
 *   产品决定永久下线（提交 43109bc），精准落子辅助 / KataGo 模型 / 联机协议都按 19 路标定。
 *
 * 本测试把「引擎泛型可用、产品层只开 19 路」这条契约固化：
 *   1) 引擎与渲染器在 9/13/19 上功能可用（泛型能力不能被误删）；
 *   2) 产品层 index.ts 尺寸类型/初值固定 19，且不再保留 ?size= 透传与 .go-sizes 死样式；
 *   3) 围棋页对外文案（meta / og / twitter / JSON-LD / hero）不再宣称 9×9 或 13×13；
 *   4) 引擎/渲染器顶部注释必须写明产品层仅开放 19 路。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initialState, legalMoves, notation, idx, KOMI } from '../src/games/go/engine.ts';
import { renderGoBoardSVG } from '../src/games/go/render.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('引擎泛型：9/13/19 均可开局并产生合法着点，贴目常量固定 7.5（19 路中国规则）', () => {
  for (const size of [9, 13, 19]) {
    const s = initialState(size);
    assert.equal(s.size, size);
    assert.equal(s.board.length, size * size);
    assert.equal(legalMoves(s).length, size * size, `${size} 路空盘应全部合法`);
    assert.equal(notation(size, idx(size, size - 1, 0)), 'ABCDEFGHJKLMNOPQRST'[size - 1] + String(size), `${size} 路右上角记谱`);
  }
  assert.equal(KOMI, 7.5);
});

test('渲染器泛型：9/13/19 都能产出完整 SVG 命中区（size² 个落子点）', () => {
  for (const size of [9, 13, 19]) {
    const svg = renderGoBoardSVG({ size, board: initialState(size).board, interactive: true });
    const cells = svg.split('class="go-cell"').length - 1;
    assert.equal(cells, size * size, `${size} 路命中区数量`);
  }
});

test('产品层单值 19：index.ts 的 type Size 与初始 state.size 均锁 19，且不再透传 ?size=', () => {
  const src = read('src/games/go/index.ts');
  assert.match(src, /type Size = 19;/, '产品层尺寸类型必须是单值 19');
  assert.match(src, /size: 19 as const,/, '初始 state.size 必须 19');
  assert.ok(!/location\.replace\(sz \?/.test(src), '不得再把 ?size= 透传给 lobby（lobby 无尺寸入口）');
  assert.ok(!/state\.size\s*=\s*(9|13)\b/.test(src), '不得存在切到 9/13 路的赋值');
});

test('产品层无小盘入口：go 页面 HTML 无尺寸按钮容器，样式无 .go-sizes 死规则', () => {
  const html = read('games/go/index.html');
  const css = read('src/styles/go-paper.css');
  assert.ok(!/id="go-sizes"|data-size=/.test(html), 'go 页面不应保留尺寸切换按钮');
  assert.ok(!/\.go-sizes\b/.test(css), 'go-paper.css 不应保留已下线的 .go-sizes 规则');
});

test('对外文案与产品一致：go 页面 meta/og/twitter/JSON-LD/hero 不再宣称 9×9 或 13×13', () => {
  const html = read('games/go/index.html');
  for (const bad of [/9×9/, /13×13/, /9\/13\/19/, /9x9/, /13x13/]) {
    assert.ok(!bad.test(html), `games/go/index.html 仍含过期尺寸宣传: ${bad}`);
  }
  assert.match(html, /<meta name="description" content="Go \(围棋\) — 19×19 board/);
  assert.match(html, /<meta property="og:description" content="Go \(围棋\) — 19×19 board/);
  assert.match(html, /<meta name="twitter:description" content="Go \(围棋\) — 19×19 board/);
  assert.match(html, /<p class="bd-lead">A 19×19 board/);
});

test('引擎/渲染器注释口径与产品一致：不再笼统宣称支持 9/13/19 而不提产品仅开 19', () => {
  const engine = read('src/games/go/engine.ts');
  const render = read('src/games/go/render.ts');
  for (const [name, src] of [['engine.ts', engine], ['render.ts', render]] as const) {
    assert.ok(!/支持 9 \/ 13 \/ 19 路/.test(src), `${name} 顶部注释不得再笼统宣称支持 9/13/19`);
    assert.match(src, /仅开放 19 路/, `${name} 注释必须写明产品层仅开放 19 路`);
  }
});

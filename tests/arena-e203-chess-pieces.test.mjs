import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  PIECE_SHAPES, PIECE_VIEWBOX, PIECE_COLORS, pieceInlineSvg, pieceInnerSvg, pieceCodeToKindSide,
} from '../src/games/chess/pieces.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('E2-03：K 与 R 及六兵种 path 数据互不相同，王十字顶与车城垛顶结构分离', () => {
  const kinds = Object.keys(PIECE_SHAPES).sort();
  assert.deepEqual(kinds, ['B', 'K', 'N', 'P', 'Q', 'R']);
  const unique = new Set(Object.values(PIECE_SHAPES));
  assert.equal(unique.size, 6, '六个兵种几何必须各不相同');
  assert.notEqual(PIECE_SHAPES.K, PIECE_SHAPES.R);
  assert.match(PIECE_SHAPES.K, /M20\.7 3\.2h3\.6v3\.3/, '王必须有顶部十字架');
  assert.match(PIECE_SHAPES.R, /M5 8\.5h7\.2/, '车必须有方正城垛顶');
  assert.equal(PIECE_VIEWBOX, '0 0 45 45');
});

test('E2-03：12 个黑白内联 SVG 统一 viewBox 45 与标准配色，stroke-width 符合卡面', () => {
  assert.deepEqual(PIECE_COLORS.w, { body: '#F8FAFC', edge: '#1E243B', sw: 1.5 });
  assert.deepEqual(PIECE_COLORS.b, { body: '#1F2540', edge: '#E2E8F0', sw: 1.2 });
  for (const kind of Object.keys(PIECE_SHAPES)) {
    const w = pieceInlineSvg(kind, 'w');
    const b = pieceInlineSvg(kind, 'b');
    assert.match(w, /viewBox="0 0 45 45"/);
    assert.match(w, /fill="#F8FAFC" stroke="#1E243B" stroke-width="1\.5"/);
    assert.match(b, /fill="#1F2540" stroke="#E2E8F0" stroke-width="1\.2"/);
    assert.notEqual(w, b, `${kind} 黑白棋子外观必须可区分`);
    assert.ok(pieceInnerSvg(kind, 'w').length > 100);
  }
  assert.deepEqual(pieceCodeToKindSide('Q'), { kind: 'Q', side: 'w' });
  assert.deepEqual(pieceCodeToKindSide('n'), { kind: 'N', side: 'b' });
  assert.equal(pieceCodeToKindSide('.'), null);
});

test('E2-03：全仓棋子 SVG path 单一数据源收口（棋盘+升变器共用 pieces.ts，无重复硬编码）', () => {
  const idx = readFileSync(path.join(ROOT, 'src/games/chess/index.ts'), 'utf8');
  assert.ok(!idx.includes('const PIECE_G'), '旧 PIECE_G 内联表必须移除');
  assert.ok(idx.includes("from './pieces'"), 'index.ts 必须从 ./pieces 导入棋子');
  assert.ok(idx.includes('pieceInnerSvg(') && idx.includes('pieceInlineSvg('), '棋盘与升变器均调用统一函数');

  const html = readFileSync(path.join(ROOT, 'games/chess/index.html'), 'utf8');
  const promoM = html.match(/<div class="go-level-opts" id="ch-promo-opts">([\s\S]*?)<\/div>/);
  assert.ok(promoM, '升变按钮组存在');
  assert.equal((promoM[1].match(/<path /g) || []).length, 0, '升变器 HTML 不硬编码棋子 path');
  assert.equal((promoM[1].match(/data-promo-ico=/g) || []).length, 4, '四个升变按钮都有图标槽位');

  // 其他棋类目录与 src 下不得再出现国象专属旧路径片段
  assert.ok(!idx.includes('M11.5 8.5h4.6v3.6'), '旧王车共用 path 片段彻底消失');
});

test('E2-03：package.json test 正确执行 arena-e104 与 arena-e203 测试文件', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const t = (pkg.scripts['test:static'] || '') + ' && ' + (pkg.scripts['test:behavior'] || '');
  const pre = t;
  assert.ok(pre.includes('tests/arena-e104-chrome.test.mjs'), 'E1-04 测试必须在 node --test 参数列表内');
  assert.ok(pre.includes('tests/arena-e203-chess-pieces.test.mjs'), 'E2-03 测试必须在 node --test 参数列表内');
});

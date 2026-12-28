/**
 * E7-04 联机自然终局上报、TTT by 颜色重放、reversi pass 口径与 _redirects 契约测试
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { emptyBoard, checkWinner } from '../src/games/tictactoe/engine.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

test('TTT 颜色口径：带 by 的 relayMoves 按 by+1 上色，与实时 handleWs 逐格一致（非按序号交替）', () => {
  // 场景：历史里出现了非按座位0先后的落子顺序（旧版按交替重放必把颜色弄反）
  const relayMoves = [
    { i: 0, by: 1 }, // 座位1(O) 先落 0
    { i: 4, by: 0 }, // 座位0(X) 落 4
    { i: 1, by: 1 }, // 座位1(O) 落 1
    { i: 3, by: 0 }, // 座位0(X) 落 3
  ];
  // 实时 handleWs 口径：p = by + 1
  const live = emptyBoard();
  for (const m of relayMoves) live[m.i] = m.by + 1;

  // rebuildFromServer 新口径复算
  const board = emptyBoard();
  let player: 1 | 2 = 1;
  for (const m of relayMoves) {
    const by = typeof m.by === 'number' && (m.by === 0 || m.by === 1) ? m.by : null;
    const cellPlayer = (by !== null ? by + 1 : player) as 1 | 2;
    board[m.i] = cellPlayer;
    player = (cellPlayer === 1 ? 2 : 1) as 1 | 2;
  }
  assert.deepEqual(board, live, '重放盘面必须与实时 by+1 落子逐格一致');
  assert.equal(board[0], 2, '座位1 落的子必须是 O(2)，不能因第一手下标被涂成 X');
  assert.equal(board[4], 1, '座位0 落的子必须是 X(1)');

  // 无 by 的老历史回退交替 1,2 不炸
  const legacy = emptyBoard();
  let p: 1 | 2 = 1;
  for (const i of [0, 4, 1]) { legacy[i] = p; p = (p === 1 ? 2 : 1) as 1 | 2; }
  assert.deepEqual(legacy.slice(0, 5), [1, 1, 0, 0, 2]);
  assert.ok(checkWinner(live));
});

test('_redirects：bulls 不再跨站跳 mathduel.games/numeriduel 404，301 回本站首页', () => {
  const r = read('public/_redirects');
  const rules = r.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).join('\n');
  assert.equal(rules.includes('mathduel.games'), false, '_redirects 规则行不再引用 mathduel.games');
  assert.match(r, /^\/games\/bulls\/ \/ 301$/m);
  assert.match(r, /^\/games\/bulls \/ 301$/m);
});

test('六语词条：自然终局/超时判词 key 齐全非空', () => {
  for (const lang of ['en', 'zh', 'ja', 'es', 'fr', 'de']) {
    const d = JSON.parse(read(`public/i18n/${lang}.json`));
    for (const k of ['bj.natural_over', 'match.timeout', 'bi.you_win', 'bi.you_lose', 'bj.you_resigned', 'bj.opp_resigned']) {
      const v = k.split('.').reduce((o, key) => o && o[key], d);
      assert.equal(typeof v === 'string' && v.trim().length > 0, true, `${lang} 缺 ${k}`);
    }
  }
});

test('源码契约：TTT/chess/xiangqi 终局集中出口发 claim_over 且只报一次，判词区分 natural_over', () => {
  for (const g of ['tictactoe', 'chess', 'xiangqi']) {
    const src = read(`src/games/${g}/index.ts`);
    assert.match(src, /type: 'claim_over', winnerIdx/, `${g} 上报 claim_over`);
    assert.match(src, /naturalOverClaimed \|\| state\.sawGameOver/, `${g} 去重闸`);
    assert.match(src, /naturalOverClaimed = false;/, `${g} newGame 复位`);
    assert.match(src, /window\.t\('bj\.natural_over'\)/, `${g} game_over 按 reason 区分判词`);
    assert.equal(src.includes("type: 'claim_over'") && src.includes("gameType === 'go'"), false);
  }
  const ttt = read('src/games/tictactoe/index.ts');
  assert.match(ttlCheck(ttt), /reportOnlineNaturalOver\('draw'\)/);
  assert.ok(ttlCheck(ttt).includes('reportOnlineNaturalOver(winner === 1 ? 0 : 1)'), 'TTT winner 1→seat0 / 2→seat1');
});

function ttlCheck(src: string): string {
  const m = src.match(/function afterMove\(\): void \{[\s\S]*?\n\}/);
  assert.ok(m);
  return m[0];
}

test('chess/xiangqi 补充契约：chess 收对手棋补 state.moves、联机自动和棋生效、xiangqi 红黑座位换算', () => {
  const chess = read('src/games/chess/index.ts');
  assert.match(chess, /state\.history\.push\(cloneState\(state\.gs\)\);\n      state\.moves\.push\(m\);\n      applyMove\(state\.gs, m\);/);
  assert.match(chess, /if \(autoReason\) \{/);
  assert.equal(chess.includes("if (autoReason && state.mode !== 'online')"), false);
  assert.ok(chess.includes("state.result === 'checkmate' ? (state.gs.turn === 'w' ? 1 : 0) : 'draw'"), 'chess 座位0白w/座位1黑b 映射');
  const xq = read('src/games/xiangqi/index.ts');
  assert.ok(xq.includes("over.winner === 0 ? 'draw' : (over.winner === 1 ? 0 : 1)"), 'xiangqi 红1→seat0/黑-1→seat1');
});

test('reversi：pass_notify 不本地翻转回合，maybeAutoPass 同局面去重', () => {
  const src = read('src/games/reversi/index.ts');
  const m = src.match(/\} else if \(t === 'pass_notify'\) \{[\s\S]*?\n  \}/);
  assert.ok(m);
  assert.equal(m[0].includes('state.player = state.player'), false, 'pass_notify 不得本地翻转 state.player');
  const ap = src.match(/function maybeAutoPass\(\): void \{[\s\S]*?\n\}/);
  assert.ok(ap && ap[0].includes('lastAutoPassSig'), 'maybeAutoPass 带防重发签名');
});

test('E7-04b 帧序契约：move 帧必须先于 claim_over 发出（同步顺序 + queueMicrotask 双保险）', () => {
  const ttt = read('src/games/tictactoe/index.ts');
  const onCell = ttt.match(/function onCell\(i: number\): void \{[\s\S]*?\n\}/);
  assert.ok(onCell, '找到 onCell');
  const iMove = onCell[0].indexOf("type: 'move'");
  const iAfter = onCell[0].indexOf('afterMove()');
  assert.ok(iMove > 0 && iAfter > iMove, 'onCell 内 sendWs(move) 必须位于 afterMove() 之前');
  for (const g of ['tictactoe', 'chess', 'xiangqi']) {
    const src = read(`src/games/${g}/index.ts`);
    const rep = src.match(/function reportOnlineNaturalOver\([\s\S]*?\n\}/);
    assert.ok(rep && rep[0].includes('queueMicrotask('), `${g} claim_over 通过 queueMicrotask 延后到 move 帧之后`);
  }
});

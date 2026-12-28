/**
 * E7-03 联机协议回归测试：online-core 真实模块（FakeWebSocket 驱动真实 enterRoom/openSocket/sendWs 分发）
 * + 六款接入棋种的源码契约断言（不重复造状态机，直接执行被测模块导出与消息回调）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  enterRoom, sendWs, isMoveRejected,
  type OnlineState, type OnlineHandlers,
} from '../src/games/online-core.ts';

type Listener = (ev: { data?: string }) => void;

class FakeWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  url: string;
  sent: string[] = [];
  listeners: Record<string, Listener[]> = {};
  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }
  addEventListener(type: string, fn: Listener): void {
    (this.listeners[type] ||= []).push(fn);
  }
  send(data: string): void {
    this.sent.push(String(data));
  }
  close(): void {
    this.readyState = 3;
    this.emit('close');
  }
  open(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.emit('open');
  }
  emit(type: string, payload?: unknown): void {
    for (const fn of this.listeners[type] || []) {
      fn(payload === undefined ? {} : { data: typeof payload === 'string' ? payload : JSON.stringify(payload) });
    }
  }
  recv(obj: Record<string, unknown>): void {
    this.emit('message', obj);
  }
}

const g = globalThis as Record<string, any>;
g.WebSocket = FakeWebSocket;
Object.defineProperty(g, 'location', {
  configurable: true,
  value: { protocol: 'https:', host: 'www.boardduel.com', href: 'https://www.boardduel.com/games/chess/', search: '' },
});
if (!g.window) g.window = g;
const memStore = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => (memStore.has(k) ? memStore.get(k)! : null),
  setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
  removeItem: (k: string) => { memStore.delete(k); },
};
g.document = {
  cookie: '',
  createElement: () => ({ onload: null as null | (() => void), onerror: null as null | (() => void) }),
  head: {
    appendChild: (el: { onerror?: () => void }) => {
      queueMicrotask(() => { if (el.onerror) el.onerror(); });
    },
  },
};
if (!g.fetch || String(g.fetch).includes('native')) {
  g.fetch = async () => ({ ok: true, json: async () => ({}) });
}
const origFetch = g.fetch;
g.fetch = async (...args: unknown[]) => {
  if (typeof args[0] === 'string' && args[0].startsWith('/api/')) return { ok: true, json: async () => ({}) };
  return origFetch(...args);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function connectFake(state: OnlineState, code: string, handlers: OnlineHandlers): Promise<FakeWebSocket> {
  const before = FakeWebSocket.instances.length;
  enterRoom(state, code, handlers);
  for (let i = 0; i < 50 && FakeWebSocket.instances.length === before; i++) await sleep(5);
  const ws = FakeWebSocket.instances.findLast((w) => w.url.includes(`code=${code}`));
  assert.ok(ws, 'WebSocket created for room ' + code);
  ws.open();
  ws.recv({ type: 'state', you: state.myIdx ?? 0, code, roomStatus: 'playing', players: [{ idx: 0, name: 'A' }, { idx: 1, name: 'B' }] });
  return ws;
}

test('isMoveRejected 使用白名单：只认走子合法性拒绝码，不认协商/再战/会话错误', () => {
  for (const code of ['illegal_move', 'not_your_turn', 'bad_move', '还没轮到你', '落子越界', '该位置无效', '该列已满', '列号无效', '对局已结束', '该格已占']) {
    assert.equal(isMoveRejected({ code }), true, `${code} 应触发回滚`);
  }
  const nonMove = [
    'no_draw_offer', 'restart_not_allowed_while_playing', 'no_takeback_pending',
    'takeback_not_your_move', 'takeback_not_your_request', 'takeback_unavailable',
    'bad_claim', 'claim_unavailable', 'pass_unavailable', 'has_move',
    'bad_msg', '对局未开始', '对局未开始，需两名玩家', '对方未连接', '未知玩家', '需两名玩家',
    'some_future_protocol_error', '',
  ];
  for (const code of nonMove) {
    assert.equal(isMoveRejected({ code }), false, `${code || '(空)'} 绝不能触发走子回滚`);
  }
  assert.equal(isMoveRejected({ message: 'illegal_move' }), true);
});

test('再战协议：发送 restart 不本地预清盘；被拒不动棋盘；restart_notify 两端（含发起方）各重置一次', async () => {
  const aState: OnlineState = { ws: null, roomCode: null, myIdx: 0, mode: 'online', roomLive: false };
  const bState: OnlineState = { ws: null, roomCode: null, myIdx: 1, mode: 'online', roomLive: false };
  let aRestarts = 0;
  let bRestarts = 0;
  const aErrors: string[] = [];
  const wsA = await connectFake(aState, 'RMTEST', {
    onRestart: () => { aRestarts++; },
    onError: (m) => { aErrors.push(String(m.code || m.message || '')); },
  });
  aState.myIdx = 0;
  const wsB = await connectFake(bState, 'RMTEST', { onRestart: () => { bRestarts++; } });
  bState.myIdx = 1;
  aRestarts = 0; bRestarts = 0; // 排除首帧 state 的 onConnect 干扰

  sendWs(aState, { type: 'restart' });
  assert.deepEqual(wsA.sent.map((s) => JSON.parse(s).type), ['restart']);
  assert.equal(aRestarts, 0, '发送 restart 那一刻不能本地预清盘');

  // 服务端拒绝（房间仍 playing）：A 收 error，任何一端都不得 newGame
  wsA.recv({ type: 'error', code: 'restart_not_allowed_while_playing', message: 'restart_not_allowed_while_playing' });
  assert.deepEqual(aErrors, ['restart_not_allowed_while_playing']);
  assert.equal(isMoveRejected({ code: aErrors[0] }), false, '再战被拒不得触发走子回滚');
  assert.equal(aRestarts, 0);
  assert.equal(bRestarts, 0);

  // 服务端接受后无差别广播：发起方 A 与对手 B 都执行 onRestart 恰好一次
  wsA.recv({ type: 'restart_notify' });
  wsB.recv({ type: 'restart_notify' });
  assert.equal(aRestarts, 1, '发起方不能被吞回声而漏掉权威重置');
  assert.equal(bRestarts, 1);

  aState.roomCode = null; bState.roomCode = null;
  aState.ws = null; bState.ws = null;
});

test('协商帧与 resumed start 分发：draw/takeback 五类帧准确送达，未挂可选 handler 时不抛异常', async () => {
  const state: OnlineState = { ws: null, roomCode: null, myIdx: 1, mode: 'online', roomLive: false };
  const seen: string[] = [];
  let resumedFlag: unknown = null;
  const ws = await connectFake(state, 'NEGO01', {
    onStart: (m) => { resumedFlag = m.resumed; },
    onDrawOffer: (m) => seen.push('draw_offer:' + String(m.by)),
    onDrawDeclined: () => seen.push('draw_declined'),
    onTakebackRequest: (m) => seen.push('takeback_request:' + String(m.by)),
    onTakebackDeclined: () => seen.push('takeback_declined'),
    onTakebackDone: () => seen.push('takeback_done'),
  });
  ws.recv({ type: 'start', resumed: true });
  assert.equal(resumedFlag, true, 'start 的 resumed 标记必须透传给各棋种 onStart');

  ws.recv({ type: 'draw_offer', by: 0 });
  ws.recv({ type: 'draw_declined' });
  ws.recv({ type: 'takeback_request', by: 0 });
  ws.recv({ type: 'takeback_declined' });
  ws.recv({ type: 'takeback_done', clock: { w: 100, b: 100 } });
  assert.deepEqual(seen, ['draw_offer:0', 'draw_declined', 'takeback_request:0', 'takeback_declined', 'takeback_done']);

  // 第二间房不挂任何协商回调，收到协商帧静默忽略不 crash
  const bare: OnlineState = { ws: null, roomCode: null, myIdx: 0, mode: 'online', roomLive: false };
  const wsBare = await connectFake(bare, 'NEGO02', {});
  assert.doesNotThrow(() => {
    wsBare.recv({ type: 'draw_offer', by: 1 });
    wsBare.recv({ type: 'takeback_done' });
  });
  state.roomCode = null; bare.roomCode = null;
});

test('六款 online-core 接入棋种源码契约：再战不预清盘、回滚不强改 over=false、onStart 尊重 resumed、协商帧已接线', () => {
  const root = path.resolve(import.meta.dirname, '..');
  for (const gName of ['tictactoe', 'connect4', 'reversi', 'chess', 'xiangqi', 'checkers']) {
    const src = fs.readFileSync(path.join(root, 'src/games', gName, 'index.ts'), 'utf8');
    assert.equal(src.includes('state.over = false; newGame(); return;'), false, `${gName} rematch 仍在发送 restart 后本地预清盘`);
    assert.match(src, /onStart: \(m: OnlineMsg\) => \{ if \(m\.resumed !== true/, `${gName} onStart 未拦截 resumed 帧`);
    assert.match(src, /onDrawOffer: \(\) => \{/, `${gName} 未接 onDrawOffer`);
    assert.match(src, /onTakebackRequest: \(\) => \{/, `${gName} 未接 onTakebackRequest`);
    const rbMatch = src.match(/function rollbackRejected\(\): void \{[\s\S]*?\n\}/);
    if (rbMatch) assert.equal(rbMatch[0].includes('state.over = false'), false, `${gName} rollbackRejected 仍硬写 state.over = false`);
    if (['tictactoe', 'reversi'].includes(gName)) {
      assert.equal(rbMatch && rbMatch[0].includes('state.sawGameOver = false'), false, `${gName} rollback 仍重置 sawGameOver`);
    }
  }
});

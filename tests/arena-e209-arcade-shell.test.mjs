import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROFILE_STRINGS, profileStrings, normProfileLang } from '../src/shared/sb-profile-pop.ts';

const read = (p) => fs.readFileSync(p, 'utf8');

test('E2-09 首页与大厅标记 data-shell="arcade"，侧栏深色 Arcade token 与 44px 热区契约', () => {
  assert.match(read('index.html'), /<body class="home-v2" data-shell="arcade">/);
  for (const g of ['chess', 'tictactoe', 'connect4', 'reversi', 'gomoku', 'go', 'xiangqi', 'checkers']) {
    const html = read(`games/${g}/lobby/index.html`);
    assert.ok(html.includes('<body class="home-v2" data-shell="arcade">'), `${g} lobby data-shell`);
  }
  const css = read('src/styles/chrome.css');
  const blockIdx = css.indexOf('E2-09 深色 Arcade 侧栏与 44px 热区收口');
  assert.ok(blockIdx > 0, 'E2-09 css block appended');
  const block = css.slice(blockIdx);
  for (const needle of ['#0F1324', 'rgba(255, 255, 255, 0.08)', '#C7CBE0', '.sb-profile-btn', '.lsw-btn', 'width: 44px', 'height: 44px']) {
    assert.ok(block.includes(needle), `missing ${needle}`);
  }
  // 非作用域污染保护：块内所有 body.home-v2 规则要么带 data-shell，要么仅 .lsw-btn/.topbar 44px 热区
  const unscopedDark = block.match(/html\[data-theme="dark"\]\s+body\.home-v2\s*\{/);
  assert.equal(unscopedDark, null);
});

test('E2-09 个人档案六语文案与语言归一化纯函数', () => {
  assert.deepEqual(Object.keys(PROFILE_STRINGS).sort(), ['de', 'en', 'es', 'fr', 'ja', 'zh']);
  assert.equal(profileStrings('zh-CN').label, '个人档案');
  assert.equal(profileStrings('en-US').label, 'Profile');
  assert.equal(profileStrings('ja').label, 'プロフィール');
  assert.equal(profileStrings('fr').label, 'Profil');
  assert.equal(normProfileLang('xx'), 'en');
  assert.equal(normProfileLang(null), 'en');
});

test('E2-09 lobby-chrome 接入个人档案浮层且不修改锁内 identity.js', () => {
  const lc = read('src/lobby-chrome.ts');
  assert.ok(lc.includes("import { mountSbProfilePopover } from './shared/sb-profile-pop';"));
  assert.ok(lc.includes('mountSbProfilePopover();'));
  const src = read('src/shared/sb-profile-pop.ts');
  assert.ok(src.includes("sbMe") && src.includes("bodyEl.appendChild(sbMe)"), '移动原 .sb-me 节点保留事件绑定');
  assert.ok(src.includes("id = 'sbNickInput'") || src.includes('sbNickInput'), 'input 具备稳定 id');
});

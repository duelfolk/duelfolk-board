import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function parseHex(hex) {
  const h = hex.replace('#', '').trim();
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function relLum(rgb) {
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrast(hexA, hexB) {
  const l1 = relLum(parseHex(hexA)), l2 = relLum(parseHex(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function parseRootTokens(css) {
  const out = {};
  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
  if (!rootMatch) return out;
  for (const m of rootMatch[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) out[m[1]] = m[2].trim();
  return out;
}
function assertInBehavior(pkgText) {
  const pkg = JSON.parse(pkgText);
  assert.ok((pkg.scripts['test:behavior'] || '').includes('tests/arena-e207-interactive-token.test.mjs'), 'registered in behavior');
  assert.ok(!(pkg.scripts['test:static'] || '').includes('tests/arena-e207-interactive-token.test.mjs'), 'not duplicated in static');
}

const read = (p) => fs.readFileSync(p, 'utf8');

test('E2-07 BD --arena-interactive 与 --arena-interactive-hi 在本地 token 层定义且 --brand-600 锁定', () => {
  const tokens = read('src/styles/arena-tokens.css');
  assert.ok(tokens.includes('--arena-interactive: #4F46E5;'));
  assert.ok(tokens.includes('--arena-interactive-hi: #818CF8;'));
  const root = parseRootTokens(tokens);
  assert.equal(root['--arena-interactive'].toUpperCase(), '#4F46E5');
  assert.equal(root['--arena-interactive-hi'].toUpperCase(), '#818CF8');
  // 锁定的共享品牌主色不改
  assert.ok(read('src/styles/_shared-tokens.css').includes('--brand-600: #4F46E5'));
});

test('E2-07 BD 开关 on 态与焦点环不再消费 --arena-accent 青色，同源交互 token', () => {
  const shell = read('src/styles/arena-shell.css');
  assert.ok(shell.includes('.arena-sheet-item.is-on .arena-switch { background: var(--arena-interactive, #4F46E5); }'));
  const onRule = shell.match(/\.arena-sheet-item\.is-on \.arena-switch\s*\{[^}]*\}/)[0];
  assert.ok(!onRule.includes('--arena-accent') && !onRule.includes('#38BDF8'));
  assert.ok(onRule.includes('.arena-switch-knob') === false, '仅改变量值，不改开关类名与结构');

  const skin = read('src/styles/arena-skin.css');
  assert.ok(skin.includes('outline: 2px solid var(--arena-interactive-hi, #818CF8);'));
  assert.ok(!skin.includes('outline: 2px solid var(--arena-accent)'), 'old accent outline removed');
  assert.ok(skin.includes('.arena-btn.is-primary { background: var(--arena-cta-bg);'), '主 CTA 仍走 --arena-cta-bg');

  const core = read('src/styles/arena-stage-core.css');
  const selRule = core.match(/\.go-level-opt\.is-cur\s*\{[^}]*\}/)[0];
  assert.ok(selRule.includes('border-color: var(--arena-interactive-hi, #818CF8) !important;'), '选项选中描边用交互 hi token');
  assert.ok(selRule.includes('rgba(56, 189, 248') === false, '选项选中态不再用青色半透明底');
});

test('E2-07 BD 非文本对比度：白旋钮对交互底色 ≥3:1，hi 焦点环对深底 ≥3:1', () => {
  const root = parseRootTokens(read('src/styles/arena-tokens.css'));
  assert.ok(contrast('#FFFFFF', root['--arena-interactive']) >= 3, 'knob vs switch on bg');
  assert.ok(contrast(root['--arena-interactive-hi'], root['--arena-bg']) >= 3, 'focus ring hi vs arena bg');
  assert.ok(contrast(root['--arena-interactive-hi'], '#1B1D30') >= 3, 'focus ring hi vs glass approx');
  assert.ok(contrast('#FFFFFF', root['--arena-interactive']) >= 4.5, 'white text on interactive');
  assertInBehavior(read('package.json'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, LOBBIES, FIXED_SPLIT_H1, getByPath, readLobbyHtml, extractH1,
  expectedH1TextFromDict, runStaticChecks,
} from '../scripts/check-i18n-completeness.mjs';

function readDict(l) {
  return JSON.parse(readFileSync(join(ROOT, 'public', 'i18n', `${l}.json`), 'utf8'));
}

test('E1-03 静态完整性门禁：非 en 词典无空串、8 大厅 H1 六语词条完整且无英文回退', () => {
  const r = runStaticChecks();
  assert.deepEqual(r.errors, [], r.errors.join('\n'));
  assert.equal(r.ok, true);
});

test('E1-03 8 个大厅 zh H1 textContent 期望串与 zh.json 一致且零英文单词', () => {
  const zh = readDict('zh');
  const en = readDict('en');
  for (const g of LOBBIES) {
    const h1 = extractH1(readLobbyHtml(g));
    assert.ok(h1, `${g} 有 h1`);
    const expZh = expectedH1TextFromDict(h1, zh).rendered;
    const expEn = expectedH1TextFromDict(h1, en).rendered;
    assert.ok(expZh.length > 0, `${g} zh H1 非空`);
    assert.ok(!/[A-Za-z]{2,}/.test(expZh), `${g} zh H1 不含英文单词: ${expZh}`);
    if (g !== 'chess') assert.ok(!expZh.includes('undefined'), `${g} zh H1 无 undefined`);
    assert.notEqual(expZh, expEn, `${g} zh H1 不得等于英文原句`);
  }
});

test('E1-03 修复大厅双节点 <span data-i18n> + <em data-i18n> 层级与静态兜底文案正确', () => {
  for (const [g, pair] of Object.entries(FIXED_SPLIT_H1)) {
    const h1 = extractH1(readLobbyHtml(g));
    assert.ok(h1.includes(`<em data-i18n="${pair[1]}">`), `${g} em 携带 ${pair[1]}`);
    assert.ok(h1.includes(`data-i18n="${pair[0]}"`), `${g} span 携带 ${pair[0]}`);
    const en = readDict('en');
    const { staticFallback, rendered } = expectedH1TextFromDict(h1, en);
    assert.equal(staticFallback, rendered, `${g} 静态英文兜底文本与 en.json 渲染结果一致`);
    for (const l of ['zh', 'ja', 'es', 'fr', 'de']) {
      const d = readDict(l);
      for (const k of pair) {
        assert.ok(getByPath(d, k) && String(getByPath(d, k)).length >= 2, `${l} ${k} 非空`);
      }
    }
  }
});

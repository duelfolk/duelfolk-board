import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const LANGS = ['en', 'zh', 'ja', 'es', 'fr', 'de'];
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff]/;

test('会员页内联脚本/可见文本无硬编码中文（i18n 键名与注释除外）', () => {
  const html = read('public/membership/index.html');
  // 1) 内联脚本（不含 src 外链脚本与 JSON-LD）：剥掉注释后不得含 CJK
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 4, '应至少有 4 段内联脚本（早主题×2 + 会员逻辑 + Booster）');
  for (const src of scripts) {
    const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, '');
    const noLine = noBlock.replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
    assert.ok(!CJK.test(noLine), `内联脚本仍含硬编码中文: ${(noLine.match(/[^\n]*[\u4e00-\u9fff][^\n]*/) || [''])[0].trim().slice(0, 120)}`);
  }
  // 2) 可见文本节点：剥掉注释、style/script 块、标签（含属性里的 i18n key 名）后不得含 CJK
  const visible = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, ' ');
  assert.ok(!CJK.test(visible), `页面可见文本仍含硬编码中文: ${(visible.match(/[^\n]*[\u4e00-\u9fff][^\n]*/) || [''])[0].trim().slice(0, 120)}`);
  // 3) 动态容器必须豁免 applyLiterals（data-i18n-skip），避免 LITERALS 二次改写译文
  for (const id of ['quests-list', 'history-list', 'lb-content', 'm-booster-list', 'm-booster-timer', 'm-adfree-status', 'm-adfree-meta', 'm-invite-next']) {
    const re = new RegExp(`id="${id}"[^>]*data-i18n-skip|data-i18n-skip[^>]*id="${id}"`);
    assert.ok(re.test(html), `#${id} 缺 data-i18n-skip`);
  }
  // 4) 字典版本已 bump，并引用新键
  assert.ok(html.includes('dictVersion:92'), 'dictVersion 应升到 92');
  for (const k of ['membership.booster_title', 'membership.quest_claim_success', 'membership.invite_next_milestone', 'membership.lb_total_players', 'membership.booster_timer']) {
    assert.ok(html.includes(k), `页面未使用键 ${k}`);
  }
});

test('会员页新增 membership.* 键六语齐全、非空且占位符一致', () => {
  const keys = ['jsonld_name', 'jsonld_desc', 'booster_title', 'booster_desc', 'adfree_days', 'adfree_expires', 'adfree_inactive', 'adfree_no_ads', 'quest_claimed', 'quest_claim_btn', 'quest_incomplete', 'quest_reward', 'load_failed', 'quest_claim_success', 'quest_claim_failed', 'quest_claim_network_error', 'booster_active', 'booster_activate', 'booster_buy', 'booster_short', 'booster_empty', 'booster_timer', 'booster_b15', 'booster_b2x', 'invite_next_milestone', 'invite_all_milestones', 'history_empty', 'col_type', 'col_source', 'col_points', 'col_time', 'col_invites', 'src_checkin', 'src_game_complete', 'src_quest', 'src_invite', 'src_purchase', 'lb_empty', 'lb_col_rank', 'lb_col_uuid', 'lb_adfree_badge', 'lb_total_players', 'copy_done', 'quest_play_3', 'quest_win_1', 'quest_daily_challenge', 'quest_streak_3', 'quest_checkin', 'coins_total_pre', 'coins_total_post', 'invited_pre', 'invited_post', 'claim_all_pre', 'claim_all_post'];
  for (const lang of LANGS) {
    const d = JSON.parse(read(`public/i18n/${lang}.json`));
    for (const k of keys) {
      const v = d.membership && d.membership[k];
      assert.equal(typeof v, 'string', `${lang} 缺 membership.${k}`);
      assert.ok(v.trim().length > 0, `${lang} membership.${k} 为空`);
    }
  }
  const probe = {
    adfree_days: ['n'], adfree_expires: ['date'], quest_claim_btn: ['reward'], quest_reward: ['reward'],
    quest_claim_success: ['n'], quest_claim_failed: ['error'], booster_buy: ['cost'], booster_short: ['gap'],
    booster_timer: ['time'], invite_next_milestone: ['next', 'left'], lb_total_players: ['n'],
  };
  for (const lang of LANGS) {
    const d = JSON.parse(read(`public/i18n/${lang}.json`));
    for (const [k, vars] of Object.entries(probe)) {
      for (const v of vars) assert.ok(d.membership[k].includes('{' + v + '}'), `${lang} membership.${k} 缺占位符 {${v}}`);
    }
  }
});

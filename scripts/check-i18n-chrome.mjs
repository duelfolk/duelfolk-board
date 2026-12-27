#!/usr/bin/env node
/**
 * E1-04：chrome（按钮/导航）词条纯净度门禁。
 * chrome 词条一律纯文本，禁止 emoji、异体图形字符、HTML <span 标签。
 * 非 chrome 白名单（不在本清单、允许保留 emoji）：
 *   - 庆祝/结果反馈：status.win_emoji（BD/ND）、battle.you_win（MD，src/train/ai.ts 与 online.ts 在用）
 *   - 社交/分享/聊天表情：common.share_*、chat.emoji 类词条
 * 本清单为固化的显式 chrome 键集合（来自 <button data-i18n>、<button data-i18n-aria-label>、本站 nav.* 与对局 CTA）。
 * BD 本站 nav.ttt/gomoku/chess/checkers 等为自有游戏导航，保留键名仅清理符号前缀，不删除
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LANGS = ['zh', 'en', 'ja', 'es', 'fr', 'de'];
export const CHROME_KEYS = [
  "bg.bg_checkers_back_lobby",
  "bg.bg_checkers_leave",
  "bg.bg_checkers_level",
  "bg.bg_checkers_resign",
  "bg.bg_checkers_sound_on",
  "bg.bg_checkers_stay",
  "bg.bg_checkers_undo",
  "bg.bg_chess_back_lobby",
  "bg.bg_chess_leave",
  "bg.bg_chess_level",
  "bg.bg_chess_replay",
  "bg.bg_chess_review",
  "bg.bg_chess_rp_exit",
  "bg.bg_chess_rp_first",
  "bg.bg_chess_rp_last",
  "bg.bg_chess_rp_next",
  "bg.bg_chess_rp_play",
  "bg.bg_chess_rp_prev",
  "bg.bg_chess_sound_on",
  "bg.bg_chess_stay",
  "bg.bg_chess_undo",
  "bg.bg_connect4_back_lobby",
  "bg.bg_connect4_chat",
  "bg.bg_connect4_leave",
  "bg.bg_connect4_level",
  "bg.bg_connect4_replay",
  "bg.bg_connect4_review",
  "bg.bg_connect4_rp_exit",
  "bg.bg_connect4_rp_first",
  "bg.bg_connect4_rp_last",
  "bg.bg_connect4_rp_next",
  "bg.bg_connect4_rp_play",
  "bg.bg_connect4_rp_prev",
  "bg.bg_connect4_sound_on",
  "bg.bg_connect4_stay",
  "bg.bg_connect4_undo",
  "bg.bg_go_back_lobby",
  "bg.bg_go_cancel",
  "bg.bg_go_count_clear",
  "bg.bg_go_count_ok",
  "bg.bg_go_leave",
  "bg.bg_go_level",
  "bg.bg_go_pass",
  "bg.bg_go_replay",
  "bg.bg_go_review",
  "bg.bg_go_rp_exit",
  "bg.bg_go_rp_first",
  "bg.bg_go_rp_last",
  "bg.bg_go_rp_next",
  "bg.bg_go_rp_play",
  "bg.bg_go_rp_prev",
  "bg.bg_go_score_panel_aria",
  "bg.bg_go_score_panel_close_aria",
  "bg.bg_go_situation_aria",
  "bg.bg_go_sound_on",
  "bg.bg_go_stay",
  "bg.bg_go_undo",
  "bg.bg_gomoku_back_lobby",
  "bg.bg_gomoku_cancel",
  "bg.bg_gomoku_chat",
  "bg.bg_gomoku_close_hint",
  "bg.bg_gomoku_draw",
  "bg.bg_gomoku_draw_accept",
  "bg.bg_gomoku_draw_decline",
  "bg.bg_gomoku_hint",
  "bg.bg_gomoku_leave",
  "bg.bg_gomoku_level",
  "bg.bg_gomoku_replay",
  "bg.bg_gomoku_review",
  "bg.bg_gomoku_rp_exit",
  "bg.bg_gomoku_rp_first",
  "bg.bg_gomoku_rp_last",
  "bg.bg_gomoku_rp_next",
  "bg.bg_gomoku_rp_play",
  "bg.bg_gomoku_rp_prev",
  "bg.bg_gomoku_sound_on",
  "bg.bg_gomoku_stay",
  "bg.bg_gomoku_undo",
  "bg.bg_reversi_back_lobby",
  "bg.bg_reversi_leave",
  "bg.bg_reversi_level",
  "bg.bg_reversi_replay",
  "bg.bg_reversi_review",
  "bg.bg_reversi_rp_exit",
  "bg.bg_reversi_rp_first",
  "bg.bg_reversi_rp_last",
  "bg.bg_reversi_rp_next",
  "bg.bg_reversi_rp_play",
  "bg.bg_reversi_rp_prev",
  "bg.bg_reversi_sound_on",
  "bg.bg_reversi_stay",
  "bg.bg_reversi_undo",
  "bg.bg_share_result",
  "bg.bg_tictactoe_back_lobby",
  "bg.bg_tictactoe_chat",
  "bg.bg_tictactoe_leave",
  "bg.bg_tictactoe_level",
  "bg.bg_tictactoe_replay",
  "bg.bg_tictactoe_review",
  "bg.bg_tictactoe_rp_exit",
  "bg.bg_tictactoe_rp_first",
  "bg.bg_tictactoe_rp_last",
  "bg.bg_tictactoe_rp_next",
  "bg.bg_tictactoe_rp_play",
  "bg.bg_tictactoe_rp_prev",
  "bg.bg_tictactoe_sound_on",
  "bg.bg_tictactoe_stay",
  "bg.bg_tictactoe_undo",
  "bg.bg_xq_back_lobby",
  "bg.bg_xq_leave",
  "bg.bg_xq_level",
  "bg.bg_xq_replay",
  "bg.bg_xq_review",
  "bg.bg_xq_rp_exit",
  "bg.bg_xq_rp_first",
  "bg.bg_xq_rp_last",
  "bg.bg_xq_rp_next",
  "bg.bg_xq_rp_play",
  "bg.bg_xq_rp_prev",
  "bg.bg_xq_sound_on",
  "bg.bg_xq_stay",
  "bg.bg_xq_undo",
  "bj.resign",
  "bj.takeback_accept",
  "bj.takeback_decline",
  "bl.bl_panel_room_join",
  "bn.bn_teacher_copy_all",
  "bn.bn_teacher_export_csv",
  "bn.bn_teacher_guide",
  "bn.bn_teacher_projector",
  "bn.bn_teacher_session",
  "common.play_again",
  "match.ai",
  "match.create_room",
  "match.mode_ai",
  "match.mode_online",
  "match.mode_random",
  "match.online",
  "match.random",
  "membership.copy_link",
  "membership.lb_coins",
  "membership.lb_invites",
  "membership.login_btn",
  "membership.tab_history",
  "membership.tab_leaderboard",
  "membership.tab_quests",
  "nav.about",
  "nav.blog",
  "nav.bottom_nav",
  "nav.checkers",
  "nav.chess",
  "nav.connect4",
  "nav.contact",
  "nav.game_24",
  "nav.game_equation_pyramid",
  "nav.game_sudoku",
  "nav.games",
  "nav.go",
  "nav.gomoku",
  "nav.help",
  "nav.home",
  "nav.leaderboard",
  "nav.main_navigation",
  "nav.othello",
  "nav.privacy",
  "nav.rank",
  "nav.register",
  "nav.shop",
  "nav.stats",
  "nav.terms",
  "nav.tournament",
  "nav.ttt",
  "nav.xiangqi",
  "tournament.remind_dismiss"
];
export const REMOVED_KEYS = ["nav.g_title"];
export const CELEBRATION_KEY = "status.win_emoji";
export const BAD_CHROME_RE = /\p{Extended_Pictographic}|[\u{1F000}-\u{1FAFF}]|[\u{25A0}-\u{25FF}\u{2600}-\u{27BF}\u{2660}-\u{266F}\u{2B00}-\u{2BFF}]|<span/iu;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'legacy', 'vendor', 'i18n']);

function getPath(obj, dotted) {
  let cur = obj;
  for (const part of dotted.split('.')) {
    if (!cur || typeof cur !== 'object' || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function walkCodeFiles(root, out = []) {
  for (const name of fs.readdirSync(root)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = path.join(root, name);
    if (fs.statSync(p).isDirectory()) { if (name !== 'tests') walkCodeFiles(p, out); }
    else if (name !== 'check-i18n-chrome.mjs' && /\.(ts|js|mjs|cjs|html)$/.test(name) && !p.includes('/public/i18n/')) out.push(p);
  }
  return out;
}

export function runChromeCheck(rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const dicts = {};
  for (const l of LANGS) dicts[l] = JSON.parse(fs.readFileSync(path.join(rootDir, 'public/i18n', l + '.json'), 'utf8'));
  const errors = [];

  for (const key of CHROME_KEYS) {
    for (const l of LANGS) {
      const v = getPath(dicts[l], key);
      if (typeof v !== 'string' || !v.trim()) {
        errors.push(key + ' [' + l + '] 缺失或非字符串: ' + JSON.stringify(v));
      } else if (BAD_CHROME_RE.test(v)) {
        errors.push(key + ' [' + l + '] 含 emoji/异体图形字符/HTML: ' + JSON.stringify(v));
      }
    }
  }

  for (const key of REMOVED_KEYS) {
    for (const l of LANGS) {
      if (getPath(dicts[l], key) !== undefined) errors.push('已删除键仍存在: ' + key + ' [' + l + ']');
    }
  }

  // 全仓（排除 legacy/vendor/i18n 目录与构建产物）业务代码引用检查：被删导航键引用必须为 0
  for (const file of walkCodeFiles(rootDir)) {
    const txt = fs.readFileSync(file, 'utf8');
    for (const key of REMOVED_KEYS) {
      if (txt.includes(key)) errors.push('已删导航键在业务代码仍有引用: ' + key + ' -> ' + path.relative(rootDir, file));
    }
  }

  // 庆祝/社交词条白名单：必须保留且仍含表情符号，不被 chrome 清洗误删
  const zhCeleb = getPath(dicts.zh, CELEBRATION_KEY);
  if (typeof zhCeleb !== 'string' || !EMOJI_RE.test(zhCeleb)) {
    errors.push('庆祝词条被误删或丢失 emoji: ' + CELEBRATION_KEY + ' = ' + JSON.stringify(zhCeleb));
  }
  if (dicts.zh.mg && typeof dicts.zh.mg.shared_clear === 'string') {
    const want = { zh: '清除', en: 'Clear', ja: 'クリア', es: 'Borrar', fr: 'Effacer', de: 'Löschen' };
    for (const l of LANGS) {
      if (dicts[l].mg?.shared_clear !== want[l]) errors.push('mg.shared_clear [' + l + '] 期望 ' + want[l] + ' 实际 ' + dicts[l].mg?.shared_clear);
    }
  }

  return { ok: errors.length === 0, errors, count: CHROME_KEYS.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const r = runChromeCheck();
  if (!r.ok) {
    console.error('[check-i18n-chrome] FAILED (' + r.errors.length + '):');
    for (const e of r.errors.slice(0, 50)) console.error('  - ' + e);
    process.exitCode = 1;
  } else {
    console.log('[check-i18n-chrome] OK: ' + r.count + ' chrome keys x 6 locales = 0 emoji/pictographic/<span; removed keys 0 refs; celebration ' + CELEBRATION_KEY + ' intact.');
  }
}

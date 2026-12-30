#!/usr/bin/env node
/**
 * E1-03 i18n 词典完整性与大厅 H1 绑定静态门禁（接入 pnpm test）。
 *
 * 校验项：
 * 1) 运行时非 en 词典 public/i18n/{zh,ja,es,fr,de}.json 不存在空串或纯空白字符串值。
 * 2) i18n/tm/*.json 属于离线 seed/merge 翻译记忆库：先核实是否被线上运行时（public/games/src）引用；
 *    若被线上引用则同样纳入空串硬门禁，未被引用则打印说明并按任务卡条件豁免。
 * 3) 8 个大厅 H1 上的全部 data-i18n 键在六语词典中均存在且非空；H1 不使用未净化的 data-i18n-html innerHTML 注入。
 * 4) 已修复的双节点 H1 在非 en 语言下不回退英文原句，zh 值含 CJK 且不残留英文单词。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const NON_EN = ['zh', 'ja', 'es', 'fr', 'de'];
export const ALL_LANGS = ['en', 'zh', ...NON_EN.filter((l) => l !== 'zh')];
export const LOBBIES = ['checkers', 'connect4', 'reversi', 'xiangqi', 'chess', 'go', 'gomoku', 'tictactoe'];
export const FIXED_SPLIT_H1 = {
  connect4: ['bm.bm_c4_hero_h1_a', 'bm.bm_c4_hero_h1_b'],
  reversi: ['bm.bm_reversi_hero_h1_a', 'bm.bm_reversi_hero_h1_b'],
  xiangqi: ['bm.bm_xiangqi_hero_h1_a', 'bm.bm_xiangqi_hero_h1_b'],
  checkers: ['bm.bm_checkers_hero_h1_a', 'bm.bm_checkers_hero_h1_b'],
  go: ['bg.bg_go_hero_h1_a', 'bg.bg_go_hero_h1_b'],
  gomoku: ['bl.bl_gomoku_hero_h1_a', 'bl.bl_gomoku_hero_h1_b'],
  tictactoe: ['bl.bl_ttt_hero_h1_a', 'bl.bl_ttt_hero_h1_b'],
};

export function getByPath(obj, dotted) {
  let cur = obj;
  for (const k of String(dotted).split('.')) {
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

export function collectEmptyStringPaths(obj, prefix = '', out = []) {
  if (typeof obj === 'string') {
    if (obj.trim() === '') out.push(prefix);
    return out;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      collectEmptyStringPaths(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

/**
 * 6 语言键对齐门禁（T-002，2026-12-30）：
 * 展开 public/i18n/{en,zh,ja,es,fr,de}.json 的点路径键集合，
 * 以 en 为基准，断言每门语言与其完全一致（不多、不少）。
 * 任一非 en 词典缺键或混入 en 没有的键即硬失败。
 * 返回 { ok, errors, notes }；errors 为每条语言的 missing/extra 明细。
 */
export function collectDottedKeys(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) collectDottedKeys(v, p, out);
    else out.push(p);
  }
  return out;
}

export function assertKeyParity(dicts, langs = ALL_LANGS) {
  const errors = [];
  const notes = [];
  const ref = langs[0];
  const refSet = new Set(collectDottedKeys(dicts[ref]));
  for (const l of langs.slice(1)) {
    const s = new Set(collectDottedKeys(dicts[l]));
    const missing = [...refSet].filter((k) => !s.has(k));
    const extra = [...s].filter((k) => !refSet.has(k));
    if (missing.length || extra.length) {
      errors.push(
        `public/i18n/${l}.json 与 ${ref} 键不齐 (缺 ${missing.length} / 多 ${extra.length}):` +
          (missing.length ? ` 缺 [${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '…' : ''}]` : '') +
          (extra.length ? ` 多 [${extra.slice(0, 10).join(', ')}${extra.length > 10 ? '…' : ''}]` : ''),
      );
    } else {
      notes.push(`public/i18n/${l}.json 与 ${ref} 键完全对齐 (${s.size} 键)`);
    }
  }
  notes.push(`${langs.length} 语言键对齐门禁：基准 ${ref} = ${refSet.size} 键`);
  return { ok: errors.length === 0, errors, notes };
}

/**
 * 兄弟站私有命名空间门禁（T-004，2026-12-30）：
 * boardduel 词典曾随跨站同步带入 numeriduel/mathduel 的私有命名空间
 * （sudoku / puzzle / teacher / two048 / ml15 / pyramid / bulls），boardduel 全仓 0 引用
 * 却随 /i18n/*.json 上线（en.json 156,622 B 中 61+2 个死键）。此处断言六语词典顶层
 * 均不含这些命名空间，防止下次同步/回填把死键再带回来。
 */
export const FORBIDDEN_SIBLING_NAMESPACES = ['sudoku', 'puzzle', 'teacher', 'two048', 'ml15', 'pyramid', 'bulls'];

export function assertNoSiblingNamespaces(dicts, langs = ALL_LANGS) {
  const errors = [];
  const notes = [];
  for (const l of langs) {
    const hits = FORBIDDEN_SIBLING_NAMESPACES.filter((ns) => Object.prototype.hasOwnProperty.call(dicts[l], ns));
    if (hits.length) {
      const detail = hits.map((ns) => `${ns}(${collectDottedKeys({ [ns]: dicts[l][ns] }).length})`).join(', ');
      errors.push(`public/i18n/${l}.json 含兄弟站私有命名空间（boardduel 全仓 0 引用，不得随包上线）: ${detail}`);
    }
  }
  if (!errors.length) notes.push(`兄弟站私有命名空间门禁：${langs.length} 语均不含 ${FORBIDDEN_SIBLING_NAMESPACES.join('/')}`);
  return { ok: errors.length === 0, errors, notes };
}

export function readLobbyHtml(game, root = ROOT) {
  return fs.readFileSync(path.join(root, 'games', game, 'lobby', 'index.html'), 'utf8');
}

export function extractH1(html) {
  const m = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/);
  return m ? m[0] : null;
}

export function expectedH1TextFromDict(h1Html, dict) {
  const openTag = (h1Html.match(/^<h1\b[^>]*>/) || [''])[0];
  const selfKey = openTag.match(/data-i18n="([^"]+)"/);
  const inner = h1Html.replace(/^<h1\b[^>]*>/, '').replace(/<\/h1>$/, '');
  const plain = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (selfKey) {
    return { rendered: String(getByPath(dict, selfKey[1]) ?? '').replace(/\s+/g, ' ').trim(), staticFallback: plain };
  }
  const rendered = inner.replace(/<(span|em)\b[^>]*data-i18n="([^"]+)"[^>]*>[\s\S]*?<\/\1>/g, (_m, _tag, k) => String(getByPath(dict, k) ?? ''));
  const stripped = rendered.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return { rendered: stripped, staticFallback: plain };
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (exts.has(path.extname(ent.name).toLowerCase())) out.push(full);
  }
  return out;
}

export function isTmReferencedOnline(root = ROOT) {
  const re = /i18n\/tm(?:\/|['"`?]|$)/;
  for (const sub of ['public', 'src', 'games']) {
    const files = walkFiles(path.join(root, sub), new Set(['.html', '.js', '.mjs', '.ts', '.tsx', '.css']));
    for (const f of files) {
      const s = fs.readFileSync(f, 'utf8');
      if (re.test(s)) return f;
    }
  }
  return null;
}

export function runStaticChecks(root = ROOT) {
  const errors = [];
  const notes = [];
  const dicts = {};
  for (const l of ALL_LANGS) {
    dicts[l] = JSON.parse(fs.readFileSync(path.join(root, 'public', 'i18n', `${l}.json`), 'utf8'));
  }
  for (const l of NON_EN) {
    const empties = collectEmptyStringPaths(dicts[l]);
    if (empties.length) errors.push(`public/i18n/${l}.json 存在 ${empties.length} 个空串值: ${empties.slice(0, 10).join(', ')}`);
  }

  // 6 语言键对齐门禁（T-002，2026-12-30）：public/i18n 六语键集合必须与 en 完全一致，
  // 任一非 en 词典缺键/多键即硬失败，防止「ja/es/fr/de 漏补单一键、toast 露出原始 key」回归。
  {
    const parity = assertKeyParity(dicts);
    errors.push(...parity.errors);
    notes.push(...parity.notes);
  }

  // 兄弟站私有命名空间门禁（T-004，2026-12-30）：六语词典顶层不得出现 sudoku/puzzle/teacher/
  // two048/ml15/pyramid/bulls 等 boardduel 0 引用的跨站残留命名空间。
  {
    const sibling = assertNoSiblingNamespaces(dicts);
    errors.push(...sibling.errors);
    notes.push(...sibling.notes);
  }

  const tmRef = isTmReferencedOnline(root);
  const tmDir = path.join(root, 'i18n', 'tm');
  if (tmRef) {
    for (const l of NON_EN) {
      const f = path.join(tmDir, `${l}.json`);
      if (!fs.existsSync(f)) continue;
      const tmd = JSON.parse(fs.readFileSync(f, 'utf8'));
      const empties = collectEmptyStringPaths(tmd);
      if (empties.length) errors.push(`被线上引用(${tmRef})的 i18n/tm/${l}.json 含 ${empties.length} 个空串`);
    }
    notes.push(`i18n/tm 被线上文件 ${tmRef} 引用，已纳入空串扫描`);
  } else {
    notes.push('i18n/tm 仅由 scripts/i18n/seed.mjs、merge.mjs 离线读写（英文原文作 key 的 TM 种子库），未被线上 HTML/JS/CSS 引用，按任务卡条件不做空串硬失败');
  }

  for (const g of LOBBIES) {
    const h1 = extractH1(readLobbyHtml(g, root));
    if (!h1) { errors.push(`${g} 缺少 <h1>`); continue; }
    if (h1.includes('data-i18n-html')) errors.push(`${g} H1 仍使用未净化 innerHTML 的 data-i18n-html: ${h1}`);
    const keys = [...h1.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    if (!keys.length) { errors.push(`${g} H1 缺少 data-i18n 绑定: ${h1}`); continue; }
    for (const l of ALL_LANGS) {
      for (const k of keys) {
        const v = getByPath(dicts[l], k);
        if (typeof v !== 'string' || !v.trim()) errors.push(`${g} 键 ${k} 在 ${l}.json 缺失或为空`);
      }
    }
  }

  for (const [g, pair] of Object.entries(FIXED_SPLIT_H1)) {
    const h1 = extractH1(readLobbyHtml(g, root));
    if (!h1 || !h1.includes('<em')) errors.push(`${g} H1 未保留 <em> 子标签层级`);
    for (const l of NON_EN) {
      for (const k of pair) {
        const v = String(getByPath(dicts[l], k) ?? '');
        const en = String(getByPath(dicts.en, k) ?? '');
        if (v === en) errors.push(`${g} 键 ${k} 在 ${l} 回退英文原句: ${v}`);
        if ((l === 'zh' || l === 'ja') && /[A-Za-z]{3,}/.test(v)) errors.push(`${g} 键 ${k} 在 ${l} 含英文单词: ${v}`);
      }
      const joined = `${getByPath(dicts[l], pair[0])} ${getByPath(dicts[l], pair[1])}`;
      if (l === 'zh' && !/[\u3400-\u9fff]/.test(joined)) errors.push(`${g} zh H1 不含中文: ${joined}`);
    }
  }
  return { ok: errors.length === 0, errors, notes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = runStaticChecks();
  for (const n of r.notes) console.log('[i18n-completeness] NOTE:', n);
  if (!r.ok) {
    console.error(`[i18n-completeness] FAILED (${r.errors.length}):`);
    for (const e of r.errors.slice(0, 40)) console.error('  - ' + e);
    process.exit(1);
  }
  console.log('[i18n-completeness] ALL_I18N_COMPLETENESS_GREEN (non-en dicts 0 empty strings, 8 lobby H1 six-lang keys complete, 6-lang key parity green, no sibling-site namespaces)');
}

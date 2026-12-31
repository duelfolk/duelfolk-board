/**
 * 分享卡布局回归防护（2026-10-26 建，2026-10-29 随引擎收敛重写，2027-01-01 纸感改版重写引擎层）
 * ─────────────────────────────────────────────────────────────
 * 🔴 2026-10-29 三站统一：Canvas 绘制 + 弹窗 + CSS 全部移到
 *    fe-shared/shared/invite-card.mjs（同步为本仓 public/shared/invite-card.mjs），
 *    本仓 src/games/share-card.ts 只剩「拼参数 + 取译文」的薄封装。
 * 🔴 2027-01-01 邀请/成绩卡纸感改版（仍是 fe-shared 同一文件）：
 *    · 作业纸底（#F4F5F9 + 24px 淡靛网格）+ 白纸主卡 + 深色品牌带；
 *    · 品牌 / 标语 / CTA / 统计值全部「定字号 + fitSize/ellipsize + wrapBalanced 均衡折行」，
 *      品牌带右列按固定 150px 预留给二维码（有码 320 / 无码 476 两档文字列宽），任何语言不叠字；
 *    · 二维码按 SVG viewBox（模块数 + 2）× 整数 cell 整数像素落格，白盒四周补 3 模块 + SVG 自带
 *      1 模块 = 4 模块静区；fetch 同源 SVG → data: URL 载图（memoryduel 的 CSP 无 blob:）；
 *    · 弹窗删掉画布之外那条 76px 重复小二维码行（qrMain/qrSub 仅保留为历史入参字段）。
 *    因此断言分两层：
 *      · 引擎层（E = public/shared/invite-card.mjs）：新版式结构、二维码几何、降级路径、
 *        弹窗 CSS 盒模型 —— 三站共用，改这里三站生效。
 *      · 封装层（W = src/games/share-card.ts）：品牌参数、链接格式、
 *        i18n 键齐备、降级判定 —— 站点自身契约。
 * 布局断言沿用「源码断言」思路：CI 无 canvas，像素验证由 _tools/cards-verify / 本地 playwright 冒烟跑。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const E = fs.readFileSync(path.join(ROOT, 'public/shared/invite-card.mjs'), 'utf8');
const W = fs.readFileSync(path.join(ROOT, 'src/games/share-card.ts'), 'utf8');

/** 引擎「去注释代码」：注释里可以写历史说明，硬编码文案 / 废弃节点名只查真实代码 */
const ECODE = E
  .replace(/\/\*[\s\S]*?\*\//g, '')          // 块注释
  .split('\n')
  .map((l) => l.replace(/\/\/.*$/, ''))       // 行注释
  .join('\n');

/* ═══════════════ 引擎层：纸感底与品牌带（2027-01-01 改版） ═══════════════ */

test('纸感底：作业纸 #F4F5F9 + 24px 网格（每 120px 加粗）+ 白纸卡', () => {
  assert.ok(/const PAPER = '#F4F5F9'/.test(E), '纸底必须是 #F4F5F9');
  assert.ok(/const PAPER_GRID = '/.test(E) && /const PAPER_GRID_MAJOR = '/.test(E), '必须定义淡靛网格两档');
  assert.ok(/const CARD_BG = '#FFFFFF'/.test(E), '主纸卡/三格数据卡必须是白纸 #FFFFFF');
  assert.ok(/const INK = '#15132E'/.test(E), '正文墨色');
  assert.ok(/x\.fillStyle = PAPER;\s*\n\s*x\.fillRect\(0, 0, W, H\)/.test(E), '画布第一笔必须是铺满纸底');
  assert.ok(/i \+= 24/.test(E) && /i % 120 === 0 \? PAPER_GRID_MAJOR : PAPER_GRID/.test(E),
    '竖向网格 24px 步进、每 120px 用 major');
  assert.ok(/j \+= 24/.test(E) && /j % 120 === 0 \? PAPER_GRID_MAJOR : PAPER_GRID/.test(E),
    '横向网格 24px 步进、每 120px 用 major');
  // 弹窗 CSS 与画布同纸色：画布外框也是纸
  assert.ok(/\.fc-invite-card\{[^}]*background:#FFFFFF/.test(E), '弹窗卡片白纸底');
  assert.ok(/\.fc-invite-canvas-wrap\{[^}]*background:#F4F5F9/.test(E), '画布外框纸底 #F4F5F9');
});

test('底部必须是深色品牌带（BX/BY/BW/BH），不再是旧的 panelY/panelH 面板', () => {
  assert.ok(!/panelY\s*=/.test(E), '旧 panelY 写法已随改版移除');
  assert.ok(!/panelH\s*=/.test(E), '旧 panelH 写法已随改版移除');
  const m = E.match(/const BX = (\d+), BY = (\d+), BW = (\d+), BH = (\d+), BR = (\d+);/);
  assert.ok(m, '必须定义品牌带盒模型 const BX, BY, BW, BH, BR');
  const bx = Number(m![1]);
  const by = Number(m![2]);
  const bw = Number(m![3]);
  const bh = Number(m![4]);
  const br = Number(m![5]);
  assert.equal(bx, 34, '品牌带左缘与主纸卡同列（34）');
  assert.ok(by > 500, `品牌带起点应下移（底部不留大片空白），实际 ${by}`);
  assert.equal(bw, 532, '品牌带宽度 = 600 - 34×2');
  assert.ok(bh >= 180, `品牌带高度应 ≥180（容纳品牌 + 两行标语 + 药丸），实际 ${bh}`);
  assert.equal(br, 24, '品牌带圆角 24');
  assert.ok(/const bandG = x\.createLinearGradient\(BX, BY, BX \+ BW, BY \+ BH\)/.test(E),
    '品牌带必须用斜向渐变');
  assert.ok(/bandG\.addColorStop\(0, T\.bandTop\)/.test(E) && /bandG\.addColorStop\(1, T\.band\)/.test(E),
    '渐变从 bandTop 到 band（四套 tone 各有一组深色值）');
  assert.ok(/const THEME = \{[\s\S]*wood:[\s\S]*indigo:[\s\S]*forest:[\s\S]*sky:/.test(E),
    '四套 tone（wood/indigo/forest/sky）都必须在 THEME 里，缺了会被静默回落');
});

test('旧的「品牌行画在 545/572」写法已移除', () => {
  assert.ok(!/,\s*572\)/.test(E), '不得再有 y=572 的品牌副行');
  assert.ok(!/,\s*545\)/.test(E), '不得再有 y=545 的品牌主行');
});

test('引擎底部必须有出处（纸底上居中画 cfg.domain）', () => {
  assert.ok(/x\.fillText\(String\(cfg\.domain \|\| ''\), cx, 738\)/.test(E),
    '卡片底部 738 处必须画 cfg.domain（品牌带下方纸底上，自带出处不依赖弹窗链接框）');
});

/* ═══════════════ 引擎层：定字号 + 均衡折行 + 固定列宽（① 2027-01-01） ═══════════════ */

test('品牌带文字列按「有码预留 150px / 无码整宽」算死，不与二维码抢位', () => {
  assert.ok(/const QR_COL = 150;/.test(E), '二维码列固定预留 150px');
  assert.ok(/const textMax = showQr \? \(BX \+ BW - 20 - QR_COL\) - 14 - textX : \(BX \+ BW - padX\) - textX;/.test(E),
    '文字列宽必须分有码/无码两档（有码 = 右缘-20-150-14；无码 = 右缘-padX）');
});

test('品牌 / 标语 / CTA 定字号（26 / 16 / 17），超宽只缩字或省略，绝不顶掉版式', () => {
  assert.ok(/const BRAND_S = 26, SLOGAN_S = 16, CTA_S = 17;/.test(E), '三档定字号 26/16/17');
  assert.ok(/function fitSize\(x, text, weight, size, family, maxW, min\)/.test(E), '必须有 fitSize 逐档缩字');
  assert.ok(/function ellipsize\(x, text, weight, size, family, maxW\)/.test(E), '必须有 ellipsize 省略兜底');
  assert.ok(/function wrapBalanced\(x, text, weight, size, family, maxW\)/.test(E), '必须有 wrapBalanced 均衡折行');
  // 品牌：800 字重、BRAND_S 起、下限 16
  assert.ok(/bsBand = fitSize\(x, brandTxt, 800, BRAND_S, DISP, textMax, 16\)/.test(E), '品牌字 fitSize 下限 16');
  assert.ok(/brandBand = ellipsize\(x, brandTxt, 800, bsBand, DISP, textMax\)/.test(E), '品牌字超宽省略');
  // 标语：500 字重、SLOGAN_S、均衡折行（列宽 textMax）
  assert.ok(/const slogLines = slogan \? wrapBalanced\(x, slogan, 500, SLOGAN_S, BODY, textMax\) : \[\];/.test(E),
    '标语必须走 wrapBalanced（按 textMax 均衡折行）');
  // CTA：700 字重、CTA_S 起、下限 13、左右各留 24px 药丸内边距
  assert.ok(/ctaS = fitSize\(x, cta, 700, CTA_S, DISP, textMax - 48, 13\)/.test(E), 'CTA fitSize 下限 13');
  assert.ok(/ctaShow = ellipsize\(x, cta, 700, ctaS, DISP, textMax - 48\)/.test(E), 'CTA 超宽省略');
  assert.ok(/const pillW = ctaShow \? textWidth\(x, ctaShow, 700, ctaS, DISP\) \+ 48 : 0;/.test(E),
    '药丸宽度 = 实测字宽 + 48，绝不压字/截字');
});

test('品牌带竖向排版：整体垂直居中，CTA 药丸在标语下方另起一行', () => {
  assert.ok(/const lhBrand = Math\.round\(BRAND_S \* 1\.4\)/.test(E) && /const lhSlogan = Math\.round\(SLOGAN_S \* 1\.5\)/.test(E));
  assert.ok(/const gapBS = brandBand && slogLines\.length \? 6 : 0;/.test(E), '品牌与标语间距 6');
  assert.ok(/const gapSC = slogLines\.length && ctaShow \? 14 : 0;/.test(E), '标语与药丸间距 14');
  assert.ok(/const blockH = \(brandBand \? lhBrand : 0\) \+ gapBS \+ slogLines\.length \* lhSlogan \+ \(ctaShow \? gapSC \+ pillH : 0\);/.test(E),
    '块高必须按实际折行数累计');
  assert.ok(/let ty = BY \+ Math\.floor\(\(BH - blockH\) \/ 2\);/.test(E), '文字块在品牌带内垂直居中');
  assert.ok(/roundRect\(x, textX, ty, pillW, pillH, pillH \/ 2\);\s*\n\s*x\.fillStyle = hGrad\(x, textX, textX \+ pillW, T\.accent, T\.accent2\);/.test(E),
    'CTA 药丸从标语下方 ty 起画、渐变填充');
});

/* ═══════════════ 引擎层：二维码整数节距 + 4 模块静区 + 降级（②③ 2027-01-01） ═══════════════ */

test('二维码先加载再决定右半边：有码画整数格码，无码降级为行动胶囊，不留空', () => {
  assert.ok(/if \(cfg\.qrSrc\) qr = await loadQr\(cfg\.qrSrc\);/.test(E), '二维码必须先加载再决定布局');
  assert.ok(/const showQr = !!\(qr && qr\.img\);/.test(E), '必须用 showQr 决定右半边画什么');
  assert.ok(/if \(showQr\) \{/.test(E), '有码分支');
  assert.ok(/const cta = !showQr && cfg\.ctaText \? String\(cfg\.ctaText\) : '';/.test(E),
    '有码时不得再画 CTA（右列位置留给码）');
  assert.ok(/const lsize = 116, lbox = lsize \+ 14;/.test(E),
    '拿不到 viewBox 时退回旧版整图兜底（116px + 7px 白边），不得留白');
});

test('双态标语：有码 scanText / 无码 noQrText（boardduel 双键语义保留）', () => {
  assert.ok(/showQr \? cfg\.scanText : \(cfg\.noQrText \|\| cfg\.ctaText \|\| cfg\.scanText\)/.test(E),
    '品牌带标语必须随二维码有无切换（有码 scanText；无码 noQrText → ctaText → scanText）');
});

test('二维码按 SVG viewBox 取整数 cell，白盒四周 4 模块静区（整数像素落格）', () => {
  assert.ok(/function qrBox\(vb, maxBox\) \{/.test(E), '必须有 qrBox(vb, maxBox)');
  assert.ok(/for \(const cell of \[4, 3, 2, 1\]\) \{/.test(E), 'cell 只取降序整数 4/3/2/1，不做小数缩放');
  assert.ok(/const pad = 3 \* cell;/.test(E), '白盒四周各补 3 模块（+ SVG 自带 1 模块白边 = 4 模块静区）');
  assert.ok(/const box = vb \* cell \+ pad \* 2;/.test(E), '白盒边长 = viewBox × cell + 两侧 pad');
  assert.ok(/if \(box <= maxBox\) return \{ cell, pad, box \};/.test(E), '超宽时降一档 cell 重算');
  assert.ok(/x\.drawImage\(qr\.img, boxX \+ lay\.pad, boxY \+ lay\.pad, qr\.vb \* lay\.cell, qr\.vb \* lay\.cell\);/.test(E),
    '整幅 viewBox 必须按 lay.cell 整数像素铺（宽高 = vb × cell，含 SVG 自带白边）');
  assert.ok(/const boxX = BX \+ BW - 20 - lay\.box;/.test(E) && /const boxY = BY \+ Math\.floor\(\(BH - lay\.box\) \/ 2\);/.test(E),
    '白盒贴品牌带右缘（留 20px）并在带内垂直居中');
});

test('二维码取图：同源 fetch 解析 viewBox → data: URL 载图（CSP 无 blob:）', () => {
  assert.ok(/function parseViewBox\(text\) \{/.test(E), '必须解析 SVG viewBox 模块数');
  assert.ok(/viewBox\\s\*=\\s\*/.test(E), '按 viewBox 属性解析');
  assert.ok(/if \(!\(w > 20 && w <= 185\) \|\| Math\.abs\(w - h\) > 0\.01\) return 0;/.test(E),
    '只接受正方形、合理范围（20 < 边长 ≤ 185）的二维码画布');
  assert.ok(/Math\.abs\(w - r\) < 0\.01 \? r : 0;/.test(E), '只接受整数 viewBox');
  assert.ok(/async function loadQr\(src\) \{/.test(E), '必须有 loadQr');
  assert.ok(/await fetch\(src, \{ credentials: 'same-origin' \}\)/.test(E), '同源 fetch 取 SVG 文本');
  assert.ok(/data:image\/svg\+xml;charset=utf-8,' \+ encodeURIComponent\(txt\)/.test(E),
    '用 data: URL 载图（memoryduel 的 img-src 无 blob:）');
  assert.ok(/if \(!img\) \{ vb = 0; img = await loadImage\(src\); \}/.test(E),
    'fetch 被拦/非 SVG → 退回 <img> 直载（vb=0 走旧版兜底）');
  assert.ok(!/blob:/.test(ECODE), '引擎代码不得出现 blob:（memoryduel CSP 不放行）');
});

/* ═══════════════ 引擎层：弹窗（② 2027-01-01 删重复小二维码行） ═══════════════ */

test('弹窗 DOM 不再有重复小二维码行（画布右列已是主码）', () => {
  assert.ok(!ECODE.includes('fc-invite-qr'), '弹窗代码/CSS 不得再有二维码行/小码节点类名');
  assert.ok(!/qr-row|qrRow|fcInvQr/.test(ECODE), '不得残留旧二维码行节点');
  assert.ok(!/\bqrMain\b|\bqrSub\b/.test(ECODE), 'qrMain/qrSub 仅保留在注释里的历史字段说明，代码不得再渲染');
  assert.ok(/<div class="fc-invite-canvas-wrap"><canvas class="fc-invite-canvas" width="600" height="760"><\/canvas><\/div>/.test(E),
    '弹窗挂载结构只剩 head / canvas-wrap / url-row / actions');
});

/* ═══════════════ 引擎层：弹窗 CSS 自注入 + 盒模型 ═══════════════ */

test('弹窗 CSS 自注入（不再存在会「被谁 import 决定」的独立样式文件）', () => {
  assert.ok(/const CSS = `/.test(E), '引擎必须内嵌 CSS 字符串');
  assert.ok(/fc-invite-style/.test(E), '必须以 <style id="fc-invite-style"> 注入');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/styles/share-card.css')),
    '本仓旧 share-card.css 必须已删除（样式归属引擎）');
});

test('弹窗预览 600px，容器按盒模型倒推 ≥658px', () => {
  const canvasM = E.match(/\.fc-invite-canvas\{[^}]*max-width:(\d+)px/);
  assert.ok(canvasM, '必须给 .fc-invite-canvas 设 max-width');
  assert.ok(Number(canvasM[1]) >= 600,
    `预览宽度应 ≥600px（原 300px 看不清），实际 ${canvasM[1]}px`);

  const cardM = E.match(/\.fc-invite-card\{([^}]*)\}/);
  assert.ok(cardM, '必须给 .fc-invite-card 设 max-width');
  const cardMax = Number(cardM![1].match(/max-width:(\d+)px/)![1]);
  // 盒模型：画布 600 + wrap padding 10×2 + 卡片 padding 18×2 + border 1×2 = 658
  assert.ok(cardMax >= 658,
    `弹窗容器 max-width 应 ≥658px（600 画布 + wrap 20 + 卡片 36 + border 2），实际 ${cardMax}px`);

  assert.ok(/@media \(max-width:380px\)/.test(E), '必须保留窄屏降级');
  assert.ok(/\.fc-invite-canvas\{max-width:100%/.test(E), '窄屏必须重设 canvas 宽度');
});

/* ═══════════════ 封装层：站点契约 ═══════════════ */

test('品牌参数与链接格式（/b/<game>/<CODE> 短链 + /api/qr 端点）', () => {
  assert.ok(/domain: 'boardduel\.com'/.test(W), '必须传 boardduel.com 域名');
  assert.ok(/brand: 'BoardDuel'/.test(W), '必须传 BoardDuel 品牌');
  assert.ok(/fileBase: 'boardduel'/.test(W), '下载文件名前缀');
  assert.ok(/location\.origin \+ '\/b\/' \+ gameId \+ '\/' \+ code/.test(W),
    '邀请链接必须是 /b/<gameId>/<CODE> 短链格式');
  assert.ok(/\/api\/qr\?game=/.test(W), '二维码必须走 worker /api/qr');
});

test('导出 API 与旧版一致（8 个游戏 + invite-card.ts 消费方零改动）', () => {
  for (const fn of ['export async function openShareCard', 'export function closeShareCard',
    'export function shareInvite', 'export function shareResult']) {
    assert.ok(W.includes(fn), `必须保留导出 ${fn.replace(/export (async )?function /, '')}`);
  }
});

test('大数字走千分位格式化', () => {
  assert.ok(/function fmtNum/.test(W), '必须有 fmtNum 数值格式化函数');
  assert.ok(/toLocaleString/.test(W), '必须用 toLocaleString（各语言分隔符不同）');
  assert.ok(/fmtNum\(opts\.moves\)/.test(W), '步数必须走千分位');
  assert.ok(!/stats:\s*\[[\s\S]*String\(opts\.moves\)/.test(W), '不得再用裸 String() 显示步数');
});

test('i18nText 必须在返回 key 时判为降级（防裸 key 烧进 Canvas）', () => {
  assert.ok(/v\s*!==\s*key/.test(W), '必须显式判定「返回值 === key」为降级');
  assert.ok(/return fallback/.test(W), '降级时必须回退英文兜底文案');
});

test('引擎绘制区不得有硬编码英文文案（文案全部由封装层解析后传入）', () => {
  // 引擎只画 cfg.* —— 任何 UI 英文出现在引擎里 = 三站一起露英文。
  const hardcoded = [
    'Scan to play the same board',
    'Free to play — no sign-up',
    'Play a free game',
    'Invite a friend',
    'Room code',
    'BoardDuel',
    'boardduel.com',
  ];
  for (const s of hardcoded) {
    assert.ok(!ECODE.includes(s), `引擎里不得出现硬编码文案「${s}」（应由封装层传入）`);
  }
});

test('分享卡用到的 i18n 键必须在 6 语言字典里都存在（缺键=永久露英文）', () => {
  const LANGS = ['en', 'zh', 'de', 'es', 'fr', 'ja'];
  const dicts = new Map<string, Record<string, unknown>>();
  for (const l of LANGS) {
    const raw = fs.readFileSync(path.join(ROOT, `public/i18n/${l}.json`), 'utf8');
    dicts.set(l, JSON.parse(raw));
  }

  // 源码里用到的所有 bg.bg_share_* 键
  const used = new Set<string>();
  for (const m of W.matchAll(/'(bg\.bg_share_[a-z_]+)'/g)) used.add(m[1]);

  const REQUIRED = [
    'bg.bg_share_scan_board', 'bg.bg_share_free_nosignup', 'bg.bg_share_cta_play',
    'bg.bg_share_invite_title', 'bg.bg_share_room_code',
    'bg.bg_share_stat_board', 'bg.bg_share_stat_status', 'bg.bg_share_stat_waiting',
    'bg.bg_share_stat_price', 'bg.bg_share_stat_free',
    'bg.bg_share_result_win', 'bg.bg_share_result_good',
    'bg.bg_share_big_win', 'bg.bg_share_big_loss',
    'bg.bg_share_win_sub', 'bg.bg_share_loss_sub',
    'bg.bg_share_stat_moves', 'bg.bg_share_stat_time', 'bg.bg_share_stat_site',
    'bg.bg_share_copied', 'bg.bg_share_copy_failed', 'bg.bg_share_saved',
    'bg.bg_share_qr_main', 'bg.bg_share_qr_sub',
  ];
  for (const k of REQUIRED) used.add(k);

  const missing: string[] = [];
  for (const [lang, dict] of dicts) {
    for (const key of used) {
      const [group, sub] = key.split('.');
      const g = dict[group] as Record<string, unknown> | undefined;
      const v = g?.[sub];
      if (typeof v !== 'string' || !v.trim()) missing.push(`${lang}:${key}`);
    }
  }
  assert.deepEqual(missing, [],
    `这些键在字典里缺失，会导致分享卡露英文：\n${missing.join('\n')}`);
});

test('全站 dictVersion 一致（引擎迁移补键后必须 bump）', () => {
  const seen = new Set<string>();
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'dist', '.git', 'legacy'].includes(e.name) || e.name.startsWith('_build-verify')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const m = fs.readFileSync(p, 'utf8').match(/dictVersion\s*:\s*(\d+)/);
      if (m) seen.add(m[1]);
    }
  };
  walk(ROOT);
  assert.equal(seen.size, 1, `dictVersion 出现多个版本：${[...seen].join(', ')}`);
});

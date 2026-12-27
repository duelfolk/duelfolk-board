/**
 * BoardDuel · 国际象棋棋子唯一图形数据源（E2-03）
 * ------------------------------------------------------------
 * - 原创 Staunton 风格重绘（未搬运 Cburnett / CC BY-SA 等第三方素材，无额外许可负担）。
 * - 全部 6 兵种统一坐标系 viewBox="0 0 45 45"，避免逐兵种缩放漂移。
 * - 王有清晰十字架顶、后五尖皇冠带球、车方正三垛城顶（与王完全不同 path）、
 *   象尖帽斜切口、马侧面马首（眼/鼻孔/鬃线）、兵圆头窄身。
 * - 棋盘（pieceSvg）、升变弹窗（paintPromoIcons）均从此模块取图形，全仓仅此一份。
 */

export const PIECE_VIEWBOX = '0 0 45 45';

export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
export type PieceSide = 'w' | 'b';

export const PIECE_COLORS: Record<PieceSide, { body: string; edge: string; sw: number }> = {
  w: { body: '#F8FAFC', edge: '#1E243B', sw: 1.5 },
  b: { body: '#1F2540', edge: '#E2E8F0', sw: 1.2 },
};

/** 外轮廓实体（继承外层 fill / stroke） */
export const PIECE_SHAPES: Record<PieceType, string> = {
  K: [
    '<path d="M20.7 3.2h3.6v3.3h3.3v3.4h-3.3v3.4h-3.6v-3.4h-3.3V6.5h3.3z"/>',
    '<path d="M22.5 12.6C14.2 12.6 8.5 17.2 8.5 22.4c0 2.4 1.2 4.2 2.9 5.4h22.2c1.7-1.2 2.9-3 2.9-5.4 0-5.2-5.7-9.8-14-9.8z"/>',
    '<path d="M13.2 27.8h18.6l3.4 7.4H9.8z"/>',
    '<rect x="8.2" y="34.4" width="28.6" height="2.6" rx="0.6"/>',
    '<path d="M5.5 37h34c.6 0 1 .4 1 1v2.5H4.5V38c0-.6.4-1 1-1z"/>',
  ].join(''),
  Q: [
    '<path d="M6.5 12.5L12.2 16.5 14.7 8.5 19.5 15.8 22.5 6.8 25.5 15.8 30.3 8.5 32.8 16.5 38.5 12.5 35.4 27.5H9.6z"/>',
    '<circle cx="6.5" cy="11.2" r="1.8"/><circle cx="14.7" cy="7.3" r="1.8"/><circle cx="22.5" cy="5.5" r="1.95"/>',
    '<circle cx="30.3" cy="7.3" r="1.8"/><circle cx="38.5" cy="11.2" r="1.8"/>',
    '<path d="M11.8 27.5h21.4l2.6 7.2H9.2z"/>',
    '<path d="M5.5 34.7h34c.6 0 1 .4 1 1v4.8H4.5v-4.8c0-.6.4-1 1-1z"/>',
  ].join(''),
  R: [
    '<path d="M5 8.5h7.2v5.2h6.9V8.5h6.8v5.2h6.9V8.5H40v10.5H5z"/>',
    '<rect x="5.6" y="18.6" width="33.8" height="3.2" rx="0.6"/>',
    '<path d="M7.5 21.8h30l2.2 12.4H5.3z"/>',
    '<path d="M5.2 33.6h34.6c.6 0 1 .4 1 1v5.9H4.2v-5.9c0-.6.4-1 1-1z"/>',
  ].join(''),
  B: [
    '<circle cx="22.5" cy="6.8" r="2.8"/>',
    '<path d="M22.5 10.2C15.2 15.4 11.6 20.2 11.6 23.4c0 3.6 4.8 5.8 10.9 5.8s10.9-2.2 10.9-5.8c0-3.2-3.6-8-10.9-13.2z"/>',
    '<rect x="14.2" y="28.8" width="16.6" height="2.6" rx="0.6"/>',
    '<path d="M16.6 31.4h11.8l3.4 4.2H13.2z"/>',
    '<path d="M5.6 35.6h33.8c.6 0 1 .4 1 1v4H4.6v-4c0-.6.4-1 1-1z"/>',
  ].join(''),
  N: [
    '<path d="M15.2 35.4C14.8 29.6 13 26.2 10.6 22.6L13.6 20.2 18.2 21.8 19.6 13.6 23.2 6.8 26.6 12.4 29.2 10.2 31.4 14.4C37.6 18.8 39.2 27.2 36.2 35.4Z"/>',
    '<path d="M5.8 35.4h33.4c.6 0 1 .4 1 1v4.1H4.8v-4.1c0-.6.4-1 1-1z"/>',
  ].join(''),
  P: [
    '<circle cx="22.5" cy="13.2" r="6.4"/>',
    '<rect x="14.6" y="19.4" width="15.8" height="3.1" rx="0.8"/>',
    '<path d="M17.6 22.5h9.8l3.4 11.4H14.2z"/>',
    '<path d="M8.5 33.9h28c.6 0 1 .4 1 1v5.6H7.5v-5.6c0-.6.4-1 1-1z"/>',
  ].join(''),
};

/** 内部刻线/眼/鬃毛（以 edge 色勾画，fill=none，不参与外轮廓） */
const PIECE_LINES: Record<PieceType, string> = {
  K: '<path d="M11.4 24.8h22.2M6 38.2h33"/>',
  Q: '<path d="M9.4 24.2h26.2M6 37h33"/>',
  R: '<path d="M6 21.8h33M6.5 35.8h32"/>',
  B: '<path d="M19.3 18.1l6.4 6.6" stroke-width="2.3"/><path d="M14 30.1h17"/>',
  N: '<path d="M26.8 15.4c3.4 3.2 4.6 8.2 3.6 13.6"/><circle cx="21.8" cy="16.8" r="1.35" fill="currentColor" stroke="none"/><circle cx="13.3" cy="22.4" r="0.95" fill="currentColor" stroke="none"/>',
  P: '<path d="M9.5 36.2h26"/>',
};

function detailMarkup(kind: PieceType, edge: string): string {
  return `<g fill="none" stroke="${edge}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:${edge}">${PIECE_LINES[kind]}</g>`;
}

/** 棋盘内嵌 <g> 片段（不嵌套 svg，直接放进棋盘 45 坐标空间） */
export function pieceInnerSvg(kind: PieceType, side: PieceSide): string {
  const c = PIECE_COLORS[side];
  return `<g fill="${c.body}" stroke="${c.edge}" stroke-width="${c.sw}" stroke-linejoin="round" stroke-linecap="round">${PIECE_SHAPES[kind]}</g>`
    + detailMarkup(kind, c.edge);
}

/** 独立内联 <svg viewBox="0 0 45 45">（升变弹窗/测试导出共用） */
export function pieceInlineSvg(kind: PieceType, side: PieceSide, cls = ''): string {
  const clsAttr = cls ? ` class="${cls}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PIECE_VIEWBOX}"${clsAttr} aria-hidden="true" focusable="false">${pieceInnerSvg(kind, side)}</svg>`;
}

export function pieceCodeToKindSide(p: string): { kind: PieceType; side: PieceSide } | null {
  if (!p || p === '.') return null;
  const upper = p.toUpperCase() as PieceType;
  if (!Object.prototype.hasOwnProperty.call(PIECE_SHAPES, upper)) return null;
  return { kind: upper, side: p === upper ? 'w' : 'b' };
}

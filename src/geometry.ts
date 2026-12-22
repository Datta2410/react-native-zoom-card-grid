/**
 * Pure geometry for the zoom transition. Every function is a worklet so it can
 * run on the UI thread inside animated styles, and it is plain math so it can
 * be unit-tested in Node.
 *
 * Coordinate space: everything is relative to the ZoomCardGrid container.
 */

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CardFrame = Rect & {
  /** Uniform scale applied to the full-size card so it fits this frame. */
  scale: number;
  /** Height of the visible (clipped) part of the card, in unscaled card units. */
  clipHeight: number;
};

export type RowTransform = {
  scale: number;
  translateX: number;
  translateY: number;
};

export function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

export function lerp(from: number, to: number, t: number): number {
  'worklet';
  return from + (to - from) * t;
}

/**
 * Where the card is on screen for a given open progress and drag distance.
 *
 * - `progress` 0 = card sits exactly on the grid cell, 1 = card is fully open.
 * - `dragY` is how far the user has dragged the open card down (>= 0).
 *   Dragging shrinks the card around its centre and moves it with the finger.
 */
export function computeCardFrame(
  progress: number,
  dragY: number,
  cell: Rect,
  card: Rect,
  dragScaleAmount: number,
  dragDistance: number
): CardFrame {
  'worklet';
  const startScale = card.width > 0 ? cell.width / card.width : 1;
  const scale = lerp(startScale, 1, progress);
  const left = lerp(cell.x, card.x, progress);
  const top = lerp(cell.y, card.y, progress);
  const screenWidth = scale * card.width;
  const screenHeight = lerp(cell.height, card.height, progress);

  const dragProgress = dragDistance > 0 ? clamp(dragY / dragDistance, 0, 1) : 0;
  const dragScale = 1 - dragScaleAmount * dragProgress;

  const centerX = left + screenWidth / 2;
  const centerY = top + screenHeight / 2;
  const width = screenWidth * dragScale;
  const height = screenHeight * dragScale;

  return {
    x: centerX - width / 2,
    y: centerY - height / 2 + dragY,
    width,
    height,
    scale: scale * dragScale,
    clipHeight: scale > 0 ? screenHeight / scale : card.height,
  };
}

/**
 * Transform for a grid row (transform origin: top-left) so the given cell lands
 * exactly on the card frame. This is what makes the whole row zoom together
 * with the card: neighbours grow outwards around the tapped cell.
 *
 * @param cellInRow cell rect relative to its row
 * @param rowOrigin row's layout position in container coordinates
 */
export function computeRowTransform(
  cellInRow: Rect,
  rowOrigin: { x: number; y: number },
  frame: Rect
): RowTransform {
  'worklet';
  const scale = cellInRow.width > 0 ? frame.width / cellInRow.width : 1;
  return {
    scale,
    translateX: frame.x - rowOrigin.x - scale * cellInRow.x,
    translateY: frame.y - rowOrigin.y - scale * cellInRow.y,
  };
}

/**
 * How far rows below the zoomed row are pushed down: the distance the zoomed
 * row's bottom edge moved, capped so rows don't fly off screen once the card is
 * large enough to hide the row anyway.
 */
export function computeRowsBelowShift(
  rowTransform: RowTransform,
  rowHeight: number,
  maxRowZoom: number
): number {
  'worklet';
  const shift =
    rowTransform.translateY + rowTransform.scale * rowHeight - rowHeight;
  return clamp(shift, 0, Math.max(0, (maxRowZoom - 1) * rowHeight));
}

/**
 * Pager transform (transform origin: top-left) that moves the active card from
 * its laid-out rect to `frame`.
 */
export function computePagerTransform(
  card: Rect,
  frame: CardFrame
): RowTransform {
  'worklet';
  return {
    scale: frame.scale,
    translateX: frame.x - frame.scale * card.x,
    translateY: frame.y - frame.scale * card.y,
  };
}

/** Full-size card rect inside a container. */
export function computeCardRect(
  containerWidth: number,
  containerHeight: number,
  insets: { top: number; bottom: number },
  peek: number,
  gap: number
): Rect {
  'worklet';
  const sideInset = peek + gap;
  return {
    x: sideInset,
    y: insets.top,
    width: Math.max(0, containerWidth - sideInset * 2),
    height: Math.max(0, containerHeight - insets.top - insets.bottom),
  };
}

/**
 * Grid scroll offset that centres a row, or null when no scroll is needed.
 *
 * - `fullyVisible` (default): scroll unless the whole row is on screen. Used
 *   while a card is open, where the grid is hidden behind it.
 * - `anyVisible`: scroll only if no part of the row is on screen. Used when
 *   opening, so tapping a row cut off by the screen edge doesn't make the grid
 *   jump before the card opens.
 */
export function scrollOffsetToReveal(
  row: { y: number; height: number },
  scrollY: number,
  viewportHeight: number,
  maxScrollY: number,
  mode: 'fullyVisible' | 'anyVisible' = 'fullyVisible'
): number | null {
  const visibleTop = scrollY;
  const visibleBottom = scrollY + viewportHeight;
  const rowBottom = row.y + row.height;
  const visible =
    mode === 'anyVisible'
      ? rowBottom > visibleTop && row.y < visibleBottom
      : row.y >= visibleTop && rowBottom <= visibleBottom;
  if (visible) {
    return null;
  }
  const centered = row.y - (viewportHeight - row.height) / 2;
  return clamp(centered, 0, Math.max(0, maxScrollY));
}

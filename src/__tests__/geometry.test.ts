import {
  computeCardFrame,
  computeCardRect,
  computePagerTransform,
  computeRowTransform,
  computeRowsBelowShift,
  scrollOffsetToReveal,
  type Rect,
} from '../geometry';

const container = { width: 400, height: 800 };
const card = computeCardRect(
  container.width,
  container.height,
  { top: 50, bottom: 0 },
  8,
  8
);
// Middle cell of a 3-column row that starts at (12, 300) with 8pt gaps.
const rowOrigin = { x: 12, y: 300 };
const cellInRow: Rect = { x: 128, y: 0, width: 120, height: 160 };
const cellOnScreen: Rect = {
  x: rowOrigin.x + cellInRow.x,
  y: rowOrigin.y + cellInRow.y,
  width: cellInRow.width,
  height: cellInRow.height,
};

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('computeCardRect', () => {
  it('insets the card by peek + gap on each side', () => {
    expect(card).toEqual({ x: 16, y: 50, width: 368, height: 750 });
  });
});

describe('computeCardFrame', () => {
  it('sits exactly on the cell at progress 0', () => {
    const f = computeCardFrame(0, 0, cellOnScreen, card, 0.15, 300);
    close(f.x, cellOnScreen.x);
    close(f.y, cellOnScreen.y);
    close(f.width, cellOnScreen.width);
    close(f.height, cellOnScreen.height);
    close(f.scale, cellOnScreen.width / card.width);
    // Visible clip, scaled back to screen units, equals the cell height.
    close(f.clipHeight * f.scale, cellOnScreen.height);
  });

  it('fills the card rect at progress 1', () => {
    const f = computeCardFrame(1, 0, cellOnScreen, card, 0.15, 300);
    expect(f).toEqual({ ...card, scale: 1, clipHeight: card.height });
  });

  it('shrinks around the centre and follows the finger while dragging', () => {
    const f = computeCardFrame(1, 300, cellOnScreen, card, 0.15, 300);
    close(f.scale, 0.85);
    close(f.width, card.width * 0.85);
    close(f.x + f.width / 2, card.x + card.width / 2);
    close(f.y + f.height / 2, card.y + card.height / 2 + 300);
  });

  it('caps drag shrink at full drag distance', () => {
    const far = computeCardFrame(1, 900, cellOnScreen, card, 0.15, 300);
    close(far.scale, 0.85);
  });
});

describe('computeRowTransform', () => {
  it('is the identity when the card sits on the cell', () => {
    const f = computeCardFrame(0, 0, cellOnScreen, card, 0.15, 300);
    const t = computeRowTransform(cellInRow, rowOrigin, f);
    close(t.scale, 1);
    close(t.translateX, 0);
    close(t.translateY, 0);
  });

  it('keeps the tapped cell locked to the card mid-animation', () => {
    const f = computeCardFrame(0.4, 0, cellOnScreen, card, 0.15, 300);
    const t = computeRowTransform(cellInRow, rowOrigin, f);
    // Map the cell's top-left through the row transform (origin top-left).
    const mappedX = rowOrigin.x + t.translateX + t.scale * cellInRow.x;
    const mappedY = rowOrigin.y + t.translateY + t.scale * cellInRow.y;
    close(mappedX, f.x);
    close(mappedY, f.y);
    close(t.scale * cellInRow.width, f.width);
  });
});

describe('computeRowsBelowShift', () => {
  it('is zero at rest and capped by maxRowZoom', () => {
    expect(
      computeRowsBelowShift(
        { scale: 1, translateX: 0, translateY: 0 },
        160,
        1.8
      )
    ).toBe(0);
    const big = computeRowsBelowShift(
      { scale: 3, translateX: 0, translateY: 50 },
      160,
      1.8
    );
    close(big, 0.8 * 160);
  });
});

describe('computePagerTransform', () => {
  it('maps the laid-out card onto the frame', () => {
    const f = computeCardFrame(0.3, 0, cellOnScreen, card, 0.15, 300);
    const t = computePagerTransform(card, f);
    close(t.translateX + t.scale * card.x, f.x);
    close(t.translateY + t.scale * card.y, f.y);
  });
});

describe('scrollOffsetToReveal', () => {
  it('returns null when the row is visible', () => {
    expect(
      scrollOffsetToReveal({ y: 100, height: 200 }, 0, 800, 2000)
    ).toBeNull();
  });

  it('in "anyVisible" mode leaves a partly visible row alone', () => {
    // Bottom row cut off by the screen edge (a tapped cell): no scroll.
    expect(
      scrollOffsetToReveal({ y: 700, height: 200 }, 0, 800, 2000, 'anyVisible')
    ).toBeNull();
    // Completely below the viewport: still revealed.
    expect(
      scrollOffsetToReveal({ y: 900, height: 200 }, 0, 800, 2000, 'anyVisible')
    ).toBe(600);
  });

  it('centres an off-screen row, clamped to the scroll range', () => {
    expect(scrollOffsetToReveal({ y: 1500, height: 200 }, 0, 800, 2000)).toBe(
      1200
    );
    expect(scrollOffsetToReveal({ y: 1900, height: 200 }, 0, 800, 1300)).toBe(
      1300
    );
  });
});

# react-native-zoom-card-grid

A grid of cards that **zooms into a swipeable full-screen pager**, with
**drag-down-to-dismiss** that collapses the card back into its row.

- Tap a cell: the whole row zooms around it and the cell grows into a full-screen card.
- Swipe sideways: page through every item in list order, with the neighbouring cards peeking in at the edges.
- Drag down: the card shrinks and follows your finger. Release and it shrinks back into its cell, while the row settles from a zoomed state and the rows below slide back up.

Pure JS on top of Reanimated 4 and Gesture Handler 3, with no native code of its own.

## Installation

```sh
npm install react-native-zoom-card-grid
# peer dependencies
npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler
```

Wrap your app in `GestureHandlerRootView` (from `react-native-gesture-handler`).

## Usage

```tsx
import {
  ZoomCardGrid,
  ZoomCardScrollView,
  useZoomCard,
} from 'react-native-zoom-card-grid';

<ZoomCardGrid
  data={products}
  keyExtractor={(p) => p.id}
  numColumns={3}
  cardInsets={{ top: insets.top + 6 }}
  renderCell={({ item }) => <ProductCell product={item} />}
  renderCard={({ item }) => (
    <ZoomCardScrollView>
      <ProductDetails product={item} />
    </ZoomCardScrollView>
  )}
/>;
```

The grid should fill the screen (or the area the card should expand into),
because the open card covers the `ZoomCardGrid` container.

See [`example/src/App.tsx`](example/src/App.tsx) for a full product-grid demo:

```sh
yarn
yarn example ios   # or: yarn example android
```

### Card content

`renderCard` content is laid out once at full card size and **clipped** while
the card morphs, so it never re-lays out during the animation.

- **`ZoomCardScrollView`** – use for scrollable card content. Dragging only dismisses the card when this view is scrolled to the top.
- **`useZoomCard()`** – returns `{ index, progress, dragProgress, close }` for effects driven by the animation. For example, the example app's close button morphs from a chevron into a drag handle as you drag:

```tsx
function CloseButton() {
  const { dragProgress, close } = useZoomCard();
  const chevron = useAnimatedStyle(() => ({ opacity: 1 - dragProgress.value * 6 }));
  return (
    <Pressable onPress={close}>
      <Animated.Text style={chevron}>⌄</Animated.Text>
    </Pressable>
  );
}
```

### Imperative API

```tsx
const ref = useRef<ZoomCardGridRef>(null);
ref.current?.open(4);
ref.current?.close();
```

## Props

| Prop | Default | Description |
|---|---|---|
| `data`, `keyExtractor` | required | Items and stable keys. |
| `renderCell` | required | Grid tile (wrapped in a pressable that opens the card). |
| `renderCard` | required | Full-screen card content. |
| `numColumns` | `3` | Columns per row. |
| `columnGap` / `rowGap` | `8` / `12` | Grid spacing. |
| `cardInsets` | `{ top: 48, bottom: 0 }` | Space above/below the open card. |
| `peek` / `cardGap` | `8` / `8` | How much neighbouring cards peek in, and the gap between cards. |
| `cellBorderRadius` / `cardBorderRadius` | `12` / `24` | Start/end corner radius of the morph. |
| `cardBackgroundColor` | `#1c1c1e` | Card background. |
| `backdropColor` / `backdropOpacity` | `#000` / `0.6` | Dim behind the open card. |
| `dismissDistance` / `dismissVelocity` | `100` / `800` | Release past this drag (pt) or flick speed (pt/s) to close. |
| `dragScaleAmount` | `0.15` | How much the card shrinks at full drag. |
| `maxRowZoom` | `1.8` | Highest row zoom before the row fades behind the card. |
| `openSpring` / `closeSpring` | tuned | Reanimated spring configs. |
| `onOpen` / `onClose` / `onIndexChange` | | Lifecycle callbacks (item index). |
| `ListHeaderComponent` / `ListFooterComponent` | | Rendered above/below the grid. |
| `style` / `contentContainerStyle` | | Container and scroll content styles. |

## How it works

The card and the row it came from are moved by one shared animation value
(`progress`, from 0 = in the grid to 1 = open) plus the drag distance:

1. `computeCardFrame` works out the card's on-screen rectangle by interpolating
   between the cell and the full card (and shrinking it around its centre while
   dragging).
2. The pager is transformed so the active card fills that rectangle. Each card
   is clipped to the right height, so it looks like the cell growing.
3. The row containing the cell gets the transform that keeps that cell pinned
   to the card (`computeRowTransform`). This is what makes the whole row zoom.
   Rows below are pushed down by how far the zoomed row's bottom edge moved.
4. When you swipe to another card, the grid quietly scrolls so that card's cell
   is on screen, and closing goes back to that cell.

All of the geometry is pure, unit-tested math in `src/geometry.ts`.

## Limitations

- The grid is a `ScrollView`, not virtualized: all rows render up front. That's
  fine for hundreds of items, but not for thousands.
- Cells in a row are equal width (`numColumns` columns).

## License

MIT

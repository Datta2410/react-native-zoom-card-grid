import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
  type WithSpringConfig,
} from 'react-native-reanimated';
import {
  FlatList,
  GestureDetector,
  usePanGesture,
} from 'react-native-gesture-handler';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import {
  CardIndexContext,
  OverlayContext,
  type OverlayContextValue,
} from './context';
import {
  clamp,
  computeCardFrame,
  computeCardRect,
  computePagerTransform,
  computeRowTransform,
  computeRowsBelowShift,
  lerp,
  scrollOffsetToReveal,
  type CardFrame,
  type Rect,
  type RowTransform,
} from './geometry';
import type { ZoomCardGridProps } from './types';

const DEFAULT_OPEN_SPRING: WithSpringConfig = {
  duration: 320,
  dampingRatio: 0.86,
};
const DEFAULT_CLOSE_SPRING: WithSpringConfig = {
  duration: 260,
  dampingRatio: 0.95,
};
/** Drag distance (pt) over which the drag effects (shrink, un-dim) reach full strength. */
const DRAG_RANGE = 300;
/** Extra corner radius (pt) the card gains at full drag. */
const DRAG_EXTRA_RADIUS = 16;

type RowGeometry = { index: number; x: number; y: number; height: number };

const EMPTY_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 };
const NO_ROW: RowGeometry = { index: -1, x: 0, y: 0, height: 0 };

export function ZoomCardGrid<T>({
  data,
  keyExtractor,
  renderCell,
  renderCard,
  numColumns = 3,
  columnGap = 8,
  rowGap = 12,
  cardInsets,
  peek = 8,
  cardGap = 8,
  cellBorderRadius = 12,
  cardBorderRadius = 24,
  cardBackgroundColor = '#1c1c1e',
  backdropColor = '#000',
  backdropOpacity = 0.6,
  dismissDistance = 100,
  dismissVelocity = 800,
  dragScaleAmount = 0.15,
  maxRowZoom = 1.8,
  openSpring = DEFAULT_OPEN_SPRING,
  closeSpring = DEFAULT_CLOSE_SPRING,
  onOpen,
  onClose,
  onIndexChange,
  ListHeaderComponent,
  ListFooterComponent,
  style,
  contentContainerStyle,
  ref,
}: ZoomCardGridProps<T>): ReactElement {
  const insetTop = cardInsets?.top ?? 48;
  const insetBottom = cardInsets?.bottom ?? 0;

  // ---- layout bookkeeping (JS) ------------------------------------------
  const scrollRef = useAnimatedRef();
  const rowLayouts = useRef<
    Map<number, { x: number; y: number; height: number }>
  >(new Map());
  const cellLayouts = useRef<Map<number, Rect>>(new Map());
  const contentHeight = useRef(0);
  const [container, setContainer] = useState({ width: 0, height: 0 });
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const openIndexRef = useRef<number | null>(null);
  const pagerIndexRef = useRef(0);

  // ---- animation state (UI) ---------------------------------------------
  const progress = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const closing = useSharedValue(0);
  const neighborsHidden = useSharedValue(0);
  const innerScrollY = useSharedValue(0);
  const activeIndex = useSharedValue(-1);
  const scrollY = useSharedValue(0);
  const activeCell = useSharedValue<Rect>(EMPTY_RECT);
  const activeRow = useSharedValue<RowGeometry>(NO_ROW);
  const containerSize = useSharedValue({ width: 0, height: 0 });

  const cardRect = useDerivedValue(() =>
    computeCardRect(
      containerSize.value.width,
      containerSize.value.height,
      { top: insetTop, bottom: insetBottom },
      peek,
      cardGap
    )
  );

  const dragProgress = useDerivedValue(() =>
    clamp(dragY.value / DRAG_RANGE, 0, 1)
  );

  const frame = useDerivedValue<CardFrame>(() => {
    const row = activeRow.value;
    const cell = activeCell.value;
    const cellInContainer: Rect = {
      x: row.x + cell.x,
      y: row.y - scrollY.value + cell.y,
      width: cell.width,
      height: cell.height,
    };
    return computeCardFrame(
      progress.value,
      dragY.value,
      cellInContainer,
      cardRect.value,
      dragScaleAmount,
      DRAG_RANGE
    );
  });

  const rowTransform = useDerivedValue<RowTransform>(() => {
    const row = activeRow.value;
    return computeRowTransform(
      activeCell.value,
      { x: row.x, y: row.y - scrollY.value },
      frame.value
    );
  });

  const rowsBelowShift = useDerivedValue(() =>
    computeRowsBelowShift(
      rowTransform.value,
      activeRow.value.height,
      maxRowZoom
    )
  );

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  // ---- geometry helpers --------------------------------------------------
  const setActiveGeometry = useCallback(
    (index: number): boolean => {
      const rowIndex = Math.floor(index / numColumns);
      const row = rowLayouts.current.get(rowIndex);
      const cell = cellLayouts.current.get(index);
      if (!row || !cell) {
        return false;
      }
      activeRow.value = {
        index: rowIndex,
        x: row.x,
        y: row.y,
        height: row.height,
      };
      activeCell.value = cell;
      activeIndex.value = index;
      return true;
    },
    [activeCell, activeIndex, activeRow, numColumns]
  );

  const revealCell = useCallback(
    (
      index: number,
      mode: 'fullyVisible' | 'anyVisible' = 'fullyVisible',
      animated = false
    ) => {
      const row = rowLayouts.current.get(Math.floor(index / numColumns));
      if (!row) {
        return;
      }
      const target = scrollOffsetToReveal(
        row,
        scrollY.value,
        container.height,
        contentHeight.current - container.height,
        mode
      );
      if (target !== null) {
        if (!animated) {
          // Jump: update geometry now instead of waiting for the scroll event.
          scrollY.value = target;
        }
        scheduleOnUI(() => {
          'worklet';
          scrollTo(scrollRef, 0, target, animated);
        });
      }
    },
    [container.height, numColumns, scrollRef, scrollY]
  );

  // ---- open / close ------------------------------------------------------
  const open = useCallback(
    (index: number) => {
      if (openIndexRef.current !== null || container.width === 0) {
        return;
      }
      // A tapped cell is always at least partly on screen, so this only scrolls
      // for ref.open() on an off-screen cell. Never jump the grid on a tap.
      revealCell(index, 'anyVisible');
      if (!setActiveGeometry(index)) {
        return;
      }
      closing.value = 0;
      dragY.value = 0;
      neighborsHidden.value = 0;
      innerScrollY.value = 0;
      progress.value = 0;
      openIndexRef.current = index;
      pagerIndexRef.current = index;
      setOpenIndex(index);
      onOpen?.(index);
    },
    [
      closing,
      container.width,
      dragY,
      innerScrollY,
      neighborsHidden,
      onOpen,
      progress,
      revealCell,
      setActiveGeometry,
    ]
  );

  const finishClose = useCallback(() => {
    const index = activeIndex.value;
    activeRow.value = NO_ROW;
    activeIndex.value = -1;
    openIndexRef.current = null;
    setOpenIndex(null);
    onClose?.(index);
  }, [activeIndex, activeRow, onClose]);

  const closeOnUI = useCallback(() => {
    'worklet';
    if (closing.value === 1) {
      return;
    }
    closing.value = 1;
    neighborsHidden.value = withTiming(1, { duration: 120 });
    dragY.value = withSpring(0, closeSpring);
    progress.value = withSpring(0, closeSpring, (finished) => {
      if (finished) {
        scheduleOnRN(finishClose);
      }
    });
  }, [closeSpring, closing, dragY, finishClose, neighborsHidden, progress]);

  const close = useCallback(() => {
    if (openIndexRef.current === null) {
      return;
    }
    scheduleOnUI(closeOnUI);
  }, [closeOnUI]);

  useImperativeHandle(ref, () => ({ open, close }), [open, close]);

  // Once the card fully covers the grid, glide the row to the middle behind
  // it, so closing lands on a centred row without the user seeing a scroll.
  const onOpenSettled = useCallback(() => {
    if (openIndexRef.current === null || closing.value === 1) {
      return;
    }
    revealCell(pagerIndexRef.current, 'fullyVisible', true);
  }, [closing, revealCell]);

  // Start the open animation once the overlay has mounted and laid out.
  useEffect(() => {
    if (openIndex === null) {
      return undefined;
    }
    const id = requestAnimationFrame(() => {
      progress.value = withSpring(1, openSpring, (finished) => {
        if (finished) {
          scheduleOnRN(onOpenSettled);
        }
      });
    });
    return () => cancelAnimationFrame(id);
    // openSpring is read once per open on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIndex, progress]);

  // Android back button closes the card.
  useEffect(() => {
    if (openIndex === null) {
      return undefined;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [openIndex, close]);

  // ---- drag to dismiss ---------------------------------------------------
  const dismissGesture = usePanGesture({
    activeOffsetY: 10,
    failOffsetX: [-15, 15],
    onActivate: (event) => {
      'worklet';
      dragStart.value = event.translationY;
      neighborsHidden.value = withTiming(1, { duration: 120 });
    },
    onUpdate: (event) => {
      'worklet';
      if (closing.value === 1) {
        return;
      }
      if (innerScrollY.value > 0.5) {
        // Card content is scrolled: let it scroll and re-anchor the drag.
        dragStart.value = event.translationY;
        dragY.value = 0;
        return;
      }
      dragY.value = Math.max(0, event.translationY - dragStart.value);
    },
    onDeactivate: (event) => {
      'worklet';
      if (closing.value === 1) {
        return;
      }
      const flicked = event.velocityY > dismissVelocity && dragY.value > 8;
      if (dragY.value > dismissDistance || flicked) {
        closeOnUI();
      } else {
        dragY.value = withSpring(0, openSpring);
        neighborsHidden.value = withTiming(0, { duration: 150 });
      }
    },
  });

  const overlayContext = useMemo<OverlayContextValue>(
    () => ({
      progress,
      dragProgress,
      activeIndex,
      innerScrollY,
      dismissGesture,
      close,
    }),
    [progress, dragProgress, activeIndex, innerScrollY, dismissGesture, close]
  );

  // ---- pager -------------------------------------------------------------
  const pageWidth = Math.max(
    1,
    container.width - 2 * (peek + cardGap) + cardGap
  );
  const cardWidth = Math.max(0, container.width - 2 * (peek + cardGap));
  const cardHeight = Math.max(0, container.height - insetTop - insetBottom);

  const onPagerMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = clamp(
        Math.round(event.nativeEvent.contentOffset.x / pageWidth),
        0,
        data.length - 1
      );
      if (index === pagerIndexRef.current) {
        return;
      }
      pagerIndexRef.current = index;
      revealCell(index);
      setActiveGeometry(index);
      innerScrollY.value = 0;
      onIndexChange?.(index);
    },
    [
      data.length,
      innerScrollY,
      onIndexChange,
      pageWidth,
      revealCell,
      setActiveGeometry,
    ]
  );

  const pagerStyle = useAnimatedStyle(() => {
    const t = computePagerTransform(cardRect.value, frame.value);
    return {
      opacity: interpolate(
        progress.value,
        [0, 0.2],
        [0, 1],
        Extrapolation.CLAMP
      ),
      transform: [
        { translateX: t.translateX },
        { translateY: t.translateY },
        { scale: t.scale },
      ],
    };
  });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(
        progress.value,
        [0.15, 1],
        [0, backdropOpacity],
        Extrapolation.CLAMP
      ) *
      (1 - dragProgress.value),
  }));

  // ---- grid --------------------------------------------------------------
  const rows = useMemo(() => {
    const result: { item: T; index: number }[][] = [];
    data.forEach((item, index) => {
      const r = Math.floor(index / numColumns);
      (result[r] ??= []).push({ item, index });
    });
    return result;
  }, [data, numColumns]);

  const onContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      containerSize.value = { width, height };
      setContainer({ width, height });
    },
    [containerSize]
  );

  return (
    <View style={[styles.root, style]} onLayout={onContainerLayout}>
      <Animated.ScrollView
        // Reanimated 4.8 types Animated.ScrollView's ref as `never` under RN 0.89's
        // strict types; useAnimatedRef is the documented ref for it at runtime.
        ref={scrollRef as never}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={contentContainerStyle}
        onContentSizeChange={(_, h) => {
          contentHeight.current = h;
        }}
      >
        {ListHeaderComponent as ReactNode}
        {rows.map((rowItems, rowIndex) => (
          <GridRow
            key={rowItems.map((c) => keyExtractor(c.item, c.index)).join('|')}
            rowIndex={rowIndex}
            activeRow={activeRow}
            rowTransform={rowTransform}
            rowsBelowShift={rowsBelowShift}
            maxRowZoom={maxRowZoom}
            style={{ columnGap, marginTop: rowIndex === 0 ? 0 : rowGap }}
            onLayout={(e) => {
              const { x, y, height } = e.nativeEvent.layout;
              rowLayouts.current.set(rowIndex, { x, y, height });
            }}
          >
            {rowItems.map(({ item, index }) => (
              <Pressable
                key={keyExtractor(item, index)}
                style={styles.cell}
                accessibilityRole="button"
                onPress={() => open(index)}
                onLayout={(e) => {
                  cellLayouts.current.set(index, e.nativeEvent.layout);
                }}
              >
                {renderCell({ item, index })}
              </Pressable>
            ))}
            {Array.from({ length: numColumns - rowItems.length }, (_, i) => (
              <View key={`filler-${i}`} style={styles.cell} />
            ))}
          </GridRow>
        ))}
        {ListFooterComponent as ReactNode}
      </Animated.ScrollView>

      {openIndex !== null && container.width > 0 ? (
        <OverlayContext.Provider value={overlayContext}>
          <GestureDetector gesture={dismissGesture}>
            <View style={StyleSheet.absoluteFill}>
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: backdropColor },
                  backdropStyle,
                ]}
              />
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  styles.topLeftOrigin,
                  pagerStyle,
                ]}
              >
                <FlatList
                  data={data as T[]}
                  horizontal
                  keyExtractor={keyExtractor}
                  initialScrollIndex={openIndex}
                  getItemLayout={(_, index) => ({
                    length: pageWidth,
                    offset: pageWidth * index,
                    index,
                  })}
                  snapToInterval={pageWidth}
                  decelerationRate="fast"
                  disableIntervalMomentum
                  showsHorizontalScrollIndicator={false}
                  windowSize={3}
                  initialNumToRender={3}
                  maxToRenderPerBatch={2}
                  contentContainerStyle={{
                    paddingHorizontal: peek + cardGap / 2,
                  }}
                  onMomentumScrollEnd={onPagerMomentumEnd}
                  renderItem={({ item, index }) => (
                    <View
                      style={{
                        width: pageWidth,
                        paddingHorizontal: cardGap / 2,
                        paddingTop: insetTop,
                      }}
                    >
                      <CardShell
                        index={index}
                        width={cardWidth}
                        height={cardHeight}
                        backgroundColor={cardBackgroundColor}
                        cellBorderRadius={cellBorderRadius}
                        cardBorderRadius={cardBorderRadius}
                        progress={progress}
                        dragProgress={dragProgress}
                        frame={frame}
                        activeIndex={activeIndex}
                        neighborsHidden={neighborsHidden}
                      >
                        {renderCard({ item, index })}
                      </CardShell>
                    </View>
                  )}
                />
              </Animated.View>
            </View>
          </GestureDetector>
        </OverlayContext.Provider>
      ) : null}
    </View>
  );
}

type GridRowProps = {
  rowIndex: number;
  activeRow: SharedValue<RowGeometry>;
  rowTransform: SharedValue<RowTransform>;
  rowsBelowShift: SharedValue<number>;
  maxRowZoom: number;
  style: { columnGap: number; marginTop: number };
  onLayout: (e: LayoutChangeEvent) => void;
  children: ReactNode;
};

function GridRow({
  rowIndex,
  activeRow,
  rowTransform,
  rowsBelowShift,
  maxRowZoom,
  style,
  onLayout,
  children,
}: GridRowProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const active = activeRow.value.index;
    if (active === rowIndex) {
      const t = rowTransform.value;
      return {
        zIndex: 10,
        // The row zooms with the card, then fades once it's hidden behind it.
        opacity: interpolate(
          t.scale,
          [maxRowZoom * 0.85, maxRowZoom],
          [1, 0],
          Extrapolation.CLAMP
        ),
        transform: [
          { translateX: t.translateX },
          { translateY: t.translateY },
          { scale: t.scale },
        ],
      };
    }
    return {
      zIndex: 0,
      opacity: 1,
      transform: [
        { translateX: 0 },
        {
          translateY:
            active >= 0 && rowIndex > active ? rowsBelowShift.value : 0,
        },
        { scale: 1 },
      ],
    };
  });

  return (
    <Animated.View
      style={[styles.row, styles.topLeftOrigin, style, animatedStyle]}
      onLayout={onLayout}
    >
      {children}
    </Animated.View>
  );
}

type CardShellProps = {
  index: number;
  width: number;
  height: number;
  backgroundColor: string;
  cellBorderRadius: number;
  cardBorderRadius: number;
  progress: SharedValue<number>;
  dragProgress: SharedValue<number>;
  frame: SharedValue<CardFrame>;
  activeIndex: SharedValue<number>;
  neighborsHidden: SharedValue<number>;
  children: ReactNode;
};

function CardShell({
  index,
  width,
  height,
  backgroundColor,
  cellBorderRadius,
  cardBorderRadius,
  progress,
  dragProgress,
  frame,
  activeIndex,
  neighborsHidden,
  children,
}: CardShellProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const f = frame.value;
    const screenRadius =
      lerp(cellBorderRadius, cardBorderRadius, progress.value) +
      DRAG_EXTRA_RADIUS * dragProgress.value;
    return {
      height: Math.min(f.clipHeight, height),
      borderRadius: f.scale > 0 ? screenRadius / f.scale : cardBorderRadius,
      opacity: activeIndex.value === index ? 1 : 1 - neighborsHidden.value,
    };
  });

  return (
    <CardIndexContext.Provider value={index}>
      <Animated.View
        style={[styles.cardShell, { width, backgroundColor }, animatedStyle]}
      >
        <View style={{ width, height }}>{children}</View>
      </Animated.View>
    </CardIndexContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
  },
  cardShell: {
    overflow: 'hidden',
  },
  topLeftOrigin: {
    transformOrigin: 'left top',
  },
});

import type { ReactElement, ReactNode, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue, WithSpringConfig } from 'react-native-reanimated';

export type CellRenderInfo<T> = {
  item: T;
  index: number;
};

export type CardRenderInfo<T> = {
  item: T;
  index: number;
};

export type ZoomCardGridRef = {
  /** Open the card for `index` (the cell must have been laid out). */
  open: (index: number) => void;
  /** Close the open card back into its cell. */
  close: () => void;
};

export type ZoomCardGridProps<T> = {
  data: readonly T[];
  keyExtractor: (item: T, index: number) => string;
  /** Grid tile. Rendered inside a pressable that opens the card. */
  renderCell: (info: CellRenderInfo<T>) => ReactElement | null;
  /**
   * Full-screen card content. It is laid out at full card size and clipped
   * while the card morphs, so it never re-lays out during the animation.
   * Use `ZoomCardScrollView` for scrollable content and `useZoomCard()` for
   * progress-driven effects (e.g. a chevron that turns into a drag handle).
   */
  renderCard: (info: CardRenderInfo<T>) => ReactElement | null;

  /** Columns per row. Default 3. */
  numColumns?: number;
  /** Horizontal space between cells. Default 8. */
  columnGap?: number;
  /** Vertical space between rows. Default 12. */
  rowGap?: number;

  /** Space above / below the open card. Default { top: 48, bottom: 0 }. */
  cardInsets?: { top?: number; bottom?: number };
  /** How much of the neighbouring cards peeks in at the screen edges. Default 8. */
  peek?: number;
  /** Space between cards in the pager. Default 8. */
  cardGap?: number;
  /** Corner radius of grid cells (used as the start radius of the morph). Default 12. */
  cellBorderRadius?: number;
  /** Corner radius of the open card. Default 24. */
  cardBorderRadius?: number;
  /** Background of the card container. Default '#1c1c1e'. */
  cardBackgroundColor?: string;
  /** Dim colour behind the open card. Default '#000'. */
  backdropColor?: string;
  /** Dim opacity behind the open card. Default 0.6. */
  backdropOpacity?: number;

  /** Drag distance (pt) after which releasing closes the card. Default 100. */
  dismissDistance?: number;
  /** Downward flick velocity (pt/s) that closes the card. Default 800. */
  dismissVelocity?: number;
  /** How much the card shrinks at full drag (0.15 = to 85%). Default 0.15. */
  dragScaleAmount?: number;
  /** Highest zoom the row reaches before fading behind the card. Default 1.8. */
  maxRowZoom?: number;
  /** Spring used to open. */
  openSpring?: WithSpringConfig;
  /** Spring used to close. */
  closeSpring?: WithSpringConfig;

  onOpen?: (index: number) => void;
  onClose?: (index: number) => void;
  /** Fires when the user swipes to another card. */
  onIndexChange?: (index: number) => void;

  ListHeaderComponent?: ReactNode;
  ListFooterComponent?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  ref?: Ref<ZoomCardGridRef>;
};

export type ZoomCardState = {
  /** Index of the card this content belongs to. */
  index: number;
  /** 0 = card is in the grid, 1 = card is fully open. */
  progress: SharedValue<number>;
  /** 0..1 how far the card has been dragged down towards dismissal. */
  dragProgress: SharedValue<number>;
  /** Close the card back into its cell. */
  close: () => void;
};

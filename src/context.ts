import { createContext, useContext } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { PanGesture } from 'react-native-gesture-handler';
import type { ZoomCardState } from './types';

export type OverlayContextValue = {
  progress: SharedValue<number>;
  dragProgress: SharedValue<number>;
  activeIndex: SharedValue<number>;
  /** Scroll offset of the active card's ZoomCardScrollView. */
  innerScrollY: SharedValue<number>;
  dismissGesture: PanGesture;
  close: () => void;
};

export const OverlayContext = createContext<OverlayContextValue | null>(null);
export const CardIndexContext = createContext<number>(-1);

export function useOverlayContext(hookName: string): OverlayContextValue {
  const value = useContext(OverlayContext);
  if (!value) {
    throw new Error(
      `${hookName} must be used inside a card rendered by ZoomCardGrid's renderCard.`
    );
  }
  return value;
}

/** Animation state for the card being rendered. Use inside `renderCard`. */
export function useZoomCard(): ZoomCardState {
  const { progress, dragProgress, close } = useOverlayContext('useZoomCard');
  const index = useContext(CardIndexContext);
  return { index, progress, dragProgress, close };
}

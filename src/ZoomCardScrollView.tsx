import { useCallback, useContext } from 'react';
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewProps,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { CardIndexContext, useOverlayContext } from './context';

/**
 * Scrollable card content that cooperates with drag-to-dismiss: the card only
 * follows the finger down when this view is scrolled to the top.
 */
export function ZoomCardScrollView({ onScroll, ...props }: ScrollViewProps) {
  const { dismissGesture, innerScrollY, activeIndex } =
    useOverlayContext('ZoomCardScrollView');
  const index = useContext(CardIndexContext);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (activeIndex.value === index) {
        innerScrollY.value = event.nativeEvent.contentOffset.y;
      }
      onScroll?.(event);
    },
    [activeIndex, index, innerScrollY, onScroll]
  );

  return (
    <ScrollView
      bounces={false}
      overScrollMode="never"
      scrollEventThrottle={16}
      {...props}
      onScroll={handleScroll}
      simultaneousWith={dismissGesture}
    />
  );
}

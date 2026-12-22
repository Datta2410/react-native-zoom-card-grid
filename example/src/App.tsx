import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated';
import {
  ZoomCardGrid,
  ZoomCardScrollView,
  useZoomCard,
  type ZoomCardGridRef,
} from 'react-native-zoom-card-grid';
import { PRODUCTS, type Product } from './products';

const COLORS = {
  bg: '#0f0f11',
  card: '#1c1c1e',
  surface: '#26262a',
  text: '#f5f5f7',
  muted: '#9a9aa2',
  green: '#1f8a3b',
  greenText: '#3ddc72',
};

export default function App() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Screen />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Screen() {
  const insets = useSafeAreaInsets();
  const gridRef = useRef<ZoomCardGridRef>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const addToCart = (id: string) =>
    setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));

  return (
    <View style={[styles.flex, { backgroundColor: COLORS.bg }]}>
      <ZoomCardGrid<Product>
        ref={gridRef}
        data={PRODUCTS}
        keyExtractor={(p) => p.id}
        numColumns={3}
        cardInsets={{ top: insets.top + 6, bottom: 0 }}
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 12,
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Newly launched</Text>
            <Text style={styles.headerSubtitle}>
              Tap a product. Swipe sideways to browse, drag down to close.
            </Text>
          </View>
        }
        renderCell={({ item }) => (
          <ProductCell
            product={item}
            count={cart[item.id] ?? 0}
            onAdd={() => addToCart(item.id)}
          />
        )}
        renderCard={({ item }) => (
          <ProductCard
            product={item}
            count={cart[item.id] ?? 0}
            onAdd={() => addToCart(item.id)}
            bottomInset={insets.bottom}
          />
        )}
      />
    </View>
  );
}

// ---- grid cell -------------------------------------------------------------

function ProductCell({
  product,
  count,
  onAdd,
}: {
  product: Product;
  count: number;
  onAdd: () => void;
}) {
  return (
    <View>
      <View style={[styles.cellImage, { backgroundColor: product.tint }]}>
        {product.tag ? <Text style={styles.cellTag}>{product.tag}</Text> : null}
        <Text style={styles.cellEmoji}>{product.emoji}</Text>
      </View>
      <View style={styles.cellUnitRow}>
        <Text style={styles.cellUnit}>{product.unit}</Text>
        <Pressable onPress={onAdd} style={styles.addButton} hitSlop={6}>
          <Text style={styles.addButtonText}>
            {count > 0 ? `${count}` : 'ADD'}
          </Text>
        </Pressable>
      </View>
      <Price product={product} size={15} />
      <Text style={styles.cellName} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={styles.cellMeta}>⏱ {product.eta} mins</Text>
    </View>
  );
}

// ---- open card -------------------------------------------------------------

function ProductCard({
  product,
  count,
  onAdd,
  bottomInset,
}: {
  product: Product;
  count: number;
  onAdd: () => void;
  bottomInset: number;
}) {
  const [option, setOption] = useState(
    product.options?.[1] ?? product.options?.[0]
  );

  return (
    <View style={styles.flex}>
      <ZoomCardScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={[styles.cardImage, { backgroundColor: product.tint }]}>
          <Text style={styles.cardEmoji}>{product.emoji}</Text>
          <View style={styles.dots}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[styles.dot, i === 0 && styles.dotActive]} />
            ))}
          </View>
        </View>

        <View style={styles.attributes}>
          {product.attributes.map(([label, value]) => (
            <View key={label} style={styles.attribute}>
              <Text style={styles.attributeLabel}>{label}</Text>
              <Text style={styles.attributeValue}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.cardMeta}>
            {product.tag ? `${product.tag} · ` : ''}⏱ {product.eta} mins · ★{' '}
            {product.rating} ({product.reviews})
          </Text>
          <Text style={styles.cardTitle}>{product.name}</Text>
          <Text style={styles.cardUnit}>{product.unit}</Text>
          <Price product={product} size={22} />

          {product.options ? (
            <>
              <Text style={styles.sectionTitle}>Select option</Text>
              <View style={styles.options}>
                {product.options.map((o) => (
                  <Pressable
                    key={o}
                    onPress={() => setOption(o)}
                    style={[styles.option, o === option && styles.optionActive]}
                  >
                    <Text style={styles.optionText}>{o}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {[
            'Explore all products from this brand',
            '72 hours replacement',
            'Similar products',
            'People also bought',
          ].map((row) => (
            <View key={row} style={styles.infoRow}>
              <Text style={styles.infoText}>{row}</Text>
              <Text style={styles.infoChevron}>›</Text>
            </View>
          ))}
        </View>
      </ZoomCardScrollView>

      <CardHeader />

      <View style={[styles.cartBar, { paddingBottom: bottomInset + 12 }]}>
        <View>
          <Text style={styles.cartBarUnit}>{product.unit}</Text>
          <Price product={product} size={16} />
        </View>
        <Pressable style={styles.cartButton} onPress={onAdd}>
          <Text style={styles.cartButtonText}>
            {count > 0 ? `In cart (${count}) · Add more` : 'Add to cart'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Close button that morphs from a chevron into a drag handle as you drag. */
function CardHeader() {
  const { dragProgress, close } = useZoomCard();
  const chevronStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      dragProgress.value,
      [0, 0.15],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));
  const dashStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      dragProgress.value,
      [0, 0.15],
      [0, 1],
      Extrapolation.CLAMP
    ),
  }));

  return (
    <View style={styles.cardHeader} pointerEvents="box-none">
      <Pressable
        onPress={close}
        style={styles.roundButton}
        accessibilityLabel="Close"
      >
        <Animated.Text style={[styles.roundButtonText, chevronStyle]}>
          ⌄
        </Animated.Text>
        <Animated.View style={[styles.dash, dashStyle]} />
      </Pressable>
      <View style={styles.headerActions}>
        {['♡', '⌕', '⇪'].map((icon) => (
          <View key={icon} style={styles.roundButton}>
            <Text style={styles.roundButtonIcon}>{icon}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Price({ product, size }: { product: Product; size: number }) {
  const off = product.mrp > product.price;
  return (
    <View style={styles.priceRow}>
      <Text style={[styles.price, { fontSize: size }]}>₹{product.price}</Text>
      {off ? <Text style={styles.mrp}>₹{product.mrp}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingVertical: 16 },
  headerTitle: { color: COLORS.text, fontSize: 26, fontWeight: '800' },
  headerSubtitle: { color: COLORS.muted, marginTop: 4 },

  cellImage: {
    aspectRatio: 0.9,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellEmoji: { fontSize: 52 },
  cellTag: {
    position: 'absolute',
    top: 6,
    left: 6,
    fontSize: 9,
    fontWeight: '700',
    color: '#333',
    backgroundColor: '#ffffffcc',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  cellUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  cellUnit: { color: COLORS.muted, fontSize: 11 },
  addButton: {
    borderWidth: 1,
    borderColor: COLORS.green,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  addButtonText: { color: COLORS.greenText, fontWeight: '700', fontSize: 11 },
  cellName: { color: COLORS.text, fontSize: 12, marginTop: 2 },
  cellMeta: { color: COLORS.muted, fontSize: 10, marginTop: 4 },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 4,
  },
  price: { color: COLORS.text, fontWeight: '800' },
  mrp: {
    color: COLORS.muted,
    textDecorationLine: 'line-through',
    fontSize: 11,
  },

  cardImage: { height: 340, alignItems: 'center', justifyContent: 'center' },
  cardEmoji: { fontSize: 150 },
  dots: { position: 'absolute', bottom: 12, flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#0002' },
  dotActive: { backgroundColor: '#0008' },
  cardHeader: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  headerActions: { flexDirection: 'row', gap: 8 },
  roundButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#00000066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundButtonText: { color: '#fff', fontSize: 20, marginTop: -6 },
  roundButtonIcon: { color: '#fff', fontSize: 15 },
  dash: {
    position: 'absolute',
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#fff',
  },

  attributes: { flexDirection: 'row', gap: 6, padding: 12 },
  attribute: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 8,
  },
  attributeLabel: { color: COLORS.muted, fontSize: 10 },
  attributeValue: { color: COLORS.text, fontSize: 12, marginTop: 2 },

  cardBody: { paddingHorizontal: 16 },
  cardMeta: { color: COLORS.muted, fontSize: 12 },
  cardTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 6,
  },
  cardUnit: { color: COLORS.muted, marginTop: 4 },
  sectionTitle: { color: COLORS.text, fontWeight: '700', marginTop: 20 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  option: {
    borderWidth: 1,
    borderColor: COLORS.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  optionActive: { borderColor: COLORS.greenText, backgroundColor: '#1f8a3b22' },
  optionText: { color: COLORS.text, fontSize: 13 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
  },
  infoText: { color: COLORS.text },
  infoChevron: { color: COLORS.muted, fontSize: 20 },

  cartBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: COLORS.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#333',
  },
  cartBarUnit: { color: COLORS.muted, fontSize: 12 },
  cartButton: {
    backgroundColor: COLORS.green,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  cartButtonText: { color: '#fff', fontWeight: '700' },
});

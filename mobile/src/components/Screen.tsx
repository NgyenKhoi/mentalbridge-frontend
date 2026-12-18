import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react'
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type FlatListProps,
  type ListRenderItem,
} from 'react-native'

import {
  emitMamScroll,
  mamScrollWatched,
  subscribeMamScrollWatch,
} from '@/mam/mam-scroll'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { setSafetyButtonLift } from '@/crisis-support/safety-button-lift'
import { MAM_DOCK_SPACE, MamDockSpace } from '@/mam/mam-dock-space'
import { useMamPageAction } from '@/mam/mam-yield'
import { TourScrollContext } from '@/onboarding/tour-target'
import { colors, spacing } from '@/theme/tokens'

export const ScreenBottomInsetContext = createContext(true)
const SAFETY_BUTTON_CLEARANCE = 96

/** A virtualized body: `children` become the list header, each row sits in the same reading column. */
export type ScreenList<T> = Pick<
  FlatListProps<T>,
  | 'data'
  | 'keyExtractor'
  | 'onViewableItemsChanged'
  | 'viewabilityConfig'
  | 'windowSize'
  | 'initialNumToRender'
  | 'maxToRenderPerBatch'
  | 'removeClippedSubviews'
> & { renderItem: ListRenderItem<T>; listFooter?: ReactNode }

export function Screen<T = never>({
  children,
  scrollRef,
  contentRef,
  layout = 'form',
  footer,
  bottomActions,
  header,
  backgroundColor,
  clearSafetyButton,
  onRefresh,
  refreshing = false,
  listRef,
  list,
}: Readonly<{
  children: ReactNode
  list?: ScreenList<T>
  footer?: ReactNode
  bottomActions?: ReactNode
  header?: ReactNode
  backgroundColor?: string
  scrollRef?: Ref<ScrollView>
  contentRef?: Ref<View>
  layout?: 'form' | 'dashboard' | 'bleed'
  clearSafetyButton?: boolean
  /** Pull to refresh; the spinner shows only while this pull's promise runs, not during background polls. */
  onRefresh?: () => Promise<unknown> | undefined
  /** Same spinner for a reload the screen starts itself (tap on the active tab). */
  refreshing?: boolean
  /** The virtualized list, for scroll-to-top. */
  listRef?: Ref<FlatList<T>>
}>) {
  const insets = useSafeAreaInsets()
  const includeBottomInset = useContext(ScreenBottomInsetContext)
  const dockSpace = useContext(MamDockSpace)
  const localScroll = useRef<ScrollView>(null)
  useImperativeHandle(scrollRef, () => localScroll.current!, [])
  const scrollOffset = useRef(0)
  // Scroll events cross the bridge 60 times a second: only while Mầm is perched on a card does anyone need them.
  const watched = useSyncExternalStore(
    subscribeMamScrollWatch,
    mamScrollWatched,
    () => false,
  )
  const rememberOffset = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      scrollOffset.current = event.nativeEvent.contentOffset.y
    },
    [],
  )
  const reveal = useCallback((node: View) => {
    const scroll = localScroll.current
    if (!scroll) return
    node.measureInWindow((_x, y, _width, height) => {
      scroll
        .getNativeScrollRef()
        ?.measureInWindow((_sx, top, _sw, viewportHeight) => {
          if (viewportHeight <= 0 || height <= 0) return
          if (y < top + 20 || y + height > top + viewportHeight - 20) {
            // Without an onScroll to follow it (no Mầm perched), the offset is only what we scrolled to ourselves.
            scrollOffset.current = Math.max(
              0,
              scrollOffset.current +
                y -
                top -
                Math.max(20, (viewportHeight - height) / 2),
            )
            scroll.scrollTo({ y: scrollOffset.current, animated: false })
          }
        })
    })
  }, [])
  const hasFooter = Boolean(footer)
  // A sticky footer is page action space: Mầm yields to it.
  const footerRef = useRef<View>(null)
  useMamPageAction(footerRef)
  const [liftOwner] = useState(() => ({}))
  const [pulling, setPulling] = useState(false)
  const pull = useCallback(() => {
    const pending = onRefresh?.()
    if (!pending) return
    setPulling(true)
    void pending.finally(() => setPulling(false))
  }, [onRefresh])
  useEffect(() => {
    if (hasFooter) return () => setSafetyButtonLift(liftOwner, null)
  }, [hasFooter, liftOwner])
  const column = [
    styles.readingColumn,
    layout === 'dashboard' && styles.dashboardColumn,
    layout === 'bleed' && styles.bleedColumn,
  ]
  const scrollProps = {
    onScroll: watched
      ? (event: Parameters<typeof rememberOffset>[0]) => {
          rememberOffset(event)
          emitMamScroll()
        }
      : undefined,
    onScrollEndDrag: rememberOffset,
    onMomentumScrollEnd: rememberOffset,
    scrollEventThrottle: 16,
    style: styles.scroll,
    contentContainerStyle: [
      styles.content,
      layout === 'dashboard' && styles.dashboardContent,
      layout === 'bleed' && styles.bleedContent,
      clearSafetyButton && styles.clearSafetyButton,
      dockSpace && styles.dockSpace,
    ],
    keyboardShouldPersistTaps: 'handled' as const,
    refreshControl: onRefresh ? (
      <RefreshControl
        refreshing={pulling || refreshing}
        onRefresh={pull}
        tintColor={colors.teal}
        colors={[colors.teal]}
        title="Đang làm mới…"
      />
    ) : undefined,
  }
  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top,
          paddingRight: insets.right,
          paddingBottom: includeBottomInset ? insets.bottom : 0,
          paddingLeft: insets.left,
        },
        backgroundColor && { backgroundColor },
      ]}
    >
      {header}
      <TourScrollContext.Provider value={reveal}>
        {list ? (
          <FlatList
            ref={listRef}
            {...list}
            {...scrollProps}
            renderItem={(info) => (
              <View style={column}>{list.renderItem(info)}</View>
            )}
            ListHeaderComponent={
              <View ref={contentRef} style={column}>
                {children}
              </View>
            }
            ListFooterComponent={
              list.listFooter ? (
                <View style={column}>{list.listFooter}</View>
              ) : null
            }
          />
        ) : (
          <ScrollView ref={localScroll} {...scrollProps}>
            <View ref={contentRef} style={column}>
              {children}
            </View>
          </ScrollView>
        )}
      </TourScrollContext.Provider>
      {footer ? (
        <View
          ref={footerRef}
          onLayout={(event) =>
            setSafetyButtonLift(liftOwner, event.nativeEvent.layout.height)
          }
        >
          {footer}
        </View>
      ) : null}
      {bottomActions}
    </View>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1, minHeight: 0 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
  },
  readingColumn: { alignSelf: 'center', width: '100%', maxWidth: 560 },
  dashboardContent: {
    justifyContent: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: SAFETY_BUTTON_CLEARANCE,
  },
  bleedContent: {
    justifyContent: 'flex-start',
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: SAFETY_BUTTON_CLEARANCE,
  },
  bleedColumn: { maxWidth: 760 },
  clearSafetyButton: { paddingBottom: SAFETY_BUTTON_CLEARANCE },
  // The dock's room under the last row (web MamDockSpace); never less than the safety button's.
  dockSpace: {
    paddingBottom: Math.max(MAM_DOCK_SPACE, SAFETY_BUTTON_CLEARANCE),
  },
  dashboardColumn: { maxWidth: 560 },
})

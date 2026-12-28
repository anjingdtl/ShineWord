/**
 * NarrativeFeed — the reading surface of the play screen (plan §18.3).
 *
 * Scroll behaviour:
 *   · a newly committed turn scrolls to the end **only if the reader is already
 *     near the bottom** — reading older passages is never interrupted;
 *   · a busy submit never clears the list (the controller keeps history);
 *   · `resumed` turns carry a light marker inside their card.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { FlatList, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { typeStyle } from '../../components/typography';
import { BackgroundPattern } from '../../theme/ornaments/BackgroundPattern';
import { useTheme } from '../../theme/ThemeContext';
import { TurnCard } from './TurnCard';
import {
  LAYOUT_HEIGHT_JITTER_DP,
  LAYOUT_RESIZE_COOLDOWN_MS,
  resolveNarrativeReviewState,
} from './playScrollState';
import type { TurnView } from '../../../runtime';

export function NarrativeFeed(props: {
  turns: TurnView[];
  freshTurnId?: string | null;
  skipReveal?: boolean;
  onReview?:(review:boolean)=>void;
  jump?: number;
  goal: string;
  /** True while a turn is being settled; shown without clearing the list. */
  busy: boolean;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** When true (editing / keyboard up / busy), pin the bottom of the footer into view. */
  pinEnd?: boolean;
  /** Re-runs scroll-to-end after Android IME resize finishes when keyboard toggles. */
  keyboardVisible?: boolean;
  /** Render as plain flow content inside an outer ScrollView (2.0x large text or unified scroll). */
  flow?: boolean;
  /** Reports layout of the newest TurnCard in flow mode so an outer ScrollView can land on it once. */
  onLatestTurnLayout?: (turnId: string, y: number, height: number) => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const listRef = useRef<FlatList<TurnView>>(null);
  const nearBottom = useRef(true);
  const reviewingRef = useRef(false);
  const readerScrolling = useRef(false);
  const layoutHeightRef = useRef(0);
  const layoutGuardUntilRef = useRef(0);
  const lastFollowedTurnIdRef = useRef<string | null>(null);
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleTurns = props.turns.filter(turn => turn.text.trim() || turn.choice || turn.result);
  const visibleCount = visibleTurns.length;
  const latestTurnId = visibleTurns.at(-1)?.turnId ?? null;
  const pinEnd = !!props.pinEnd;
  const keyboardVisible = !!props.keyboardVisible;

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    if (!readerScrolling.current) return;
    const nextReviewing = resolveNarrativeReviewState({
      currentReviewing: reviewingRef.current,
      contentOffsetY: contentOffset.y,
      contentHeight: contentSize.height,
      viewportHeight: layoutMeasurement.height,
      nowMs: Date.now(),
      layoutGuardUntilMs: layoutGuardUntilRef.current,
    });
    nearBottom.current = !nextReviewing;
    if (nextReviewing !== reviewingRef.current) {
      reviewingRef.current = nextReviewing;
      layoutGuardUntilRef.current = Date.now() + LAYOUT_RESIZE_COOLDOWN_MS;
      props.onReview?.(nextReviewing);
    }
  }, [props.onReview]);

  const followPinnedEnd = useCallback(() => {
    if (!pinEnd) return;
    if (followTimer.current) clearTimeout(followTimer.current);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    followTimer.current = setTimeout(() => {
      if (readerScrolling.current || !nearBottom.current) return;
      listRef.current?.scrollToEnd({ animated: false });
      if (keyboardVisible) {
        // Android's IME resize + EditText auto-focus can land after the first
        // layout pass and stop right at the input field, leaving play-submit
        // just below the viewport. A second pass pins both into view.
        settleTimer.current = setTimeout(() => {
          if (nearBottom.current && !readerScrolling.current) {
            listRef.current?.scrollToEnd({ animated: false });
          }
        }, 220);
      }
    }, 100);
  }, [pinEnd, keyboardVisible]);

  const onListLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    if (layoutHeightRef.current > 0 && Math.abs(nextHeight - layoutHeightRef.current) > LAYOUT_HEIGHT_JITTER_DP) {
      layoutGuardUntilRef.current = Date.now() + LAYOUT_RESIZE_COOLDOWN_MS;
    }
    layoutHeightRef.current = nextHeight;
    if (pinEnd) followPinnedEnd();
  }, [pinEnd, followPinnedEnd]);

  useEffect(() => {
    if (!props.jump) return;
    nearBottom.current = true;
    reviewingRef.current = false;
    layoutGuardUntilRef.current = Date.now() + LAYOUT_RESIZE_COOLDOWN_MS;
    listRef.current?.scrollToEnd({ animated: false });
  }, [props.jump]);

  // Only auto-position onto a turn when a genuinely new turn arrives — never
  // on arbitrary layout resizes (which previously teleported readers back up).
  useEffect(() => {
    if (!latestTurnId || latestTurnId === lastFollowedTurnIdRef.current) return;
    lastFollowedTurnIdRef.current = latestTurnId;
    if (pinEnd || !nearBottom.current || readerScrolling.current || visibleCount === 0) return;
    if (followTimer.current) clearTimeout(followTimer.current);
    followTimer.current = setTimeout(() => {
      if (!readerScrolling.current && nearBottom.current && visibleCount > 0) {
        listRef.current?.scrollToIndex({ index: visibleCount - 1, animated: false, viewPosition: 0 });
      }
    }, 100);
  }, [latestTurnId, visibleCount, pinEnd]);

  useEffect(() => {
    if (pinEnd) followPinnedEnd();
  }, [pinEnd, keyboardVisible, followPinnedEnd]);

  useEffect(() => () => {
    if (followTimer.current) clearTimeout(followTimer.current);
    if (settleTimer.current) clearTimeout(settleTimer.current);
  }, []);

  const endReaderScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScroll(event);
    readerScrolling.current = false;
  }, [onScroll]);

  if (props.flow) {
    return (
      <View style={{ gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm }}>
        {props.header ? <View style={{ gap: theme.space.md }}>{props.header}</View> : null}
        {visibleTurns.length === 0 ? (
          <EmptyState
            title="故事还没开始"
            description={
              props.goal
                ? `主目标：${props.goal}\n写下你的第一个行动，开始这段旅程。`
                : '写下你的第一个行动，开始这段旅程。'
            }
          />
        ) : (
          visibleTurns.map((item, index) => {
            const isLatest = index === visibleTurns.length - 1;
            if (!isLatest || !props.onLatestTurnLayout) {
              return (
                <TurnCard key={item.turnId} turn={item} fresh={item.turnId === props.freshTurnId} skip={props.skipReveal} />
              );
            }
            return (
              <View
                key={item.turnId}
                onLayout={(event) => {
                  props.onLatestTurnLayout?.(item.turnId, event.nativeEvent.layout.y, event.nativeEvent.layout.height);
                }}
              >
                <TurnCard turn={item} fresh={item.turnId === props.freshTurnId} skip={props.skipReveal} />
              </View>
            );
          })
        )}
        {props.footer ? <View style={{ gap: theme.space.md }}>{props.footer}</View> : null}
        {props.busy ? (
          <Text style={[typeStyle(theme, theme.type.note), { color: theme.text.secondary, textAlign: 'center' }]}>
            {theme.stage.waiting}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {/* The active skin's texture (竹简竖线 / 网点纸 / 六边形网格) sits behind
          the story; skins without one render nothing (plan §26). */}
      <BackgroundPattern style={styles.pattern} />
      <FlatList
        ref={listRef}
        style={styles.list}
        data={visibleTurns}
        keyExtractor={item => item.turnId}
        onScroll={onScroll}
        onScrollBeginDrag={() => { readerScrolling.current = true; }}
        onScrollEndDrag={endReaderScroll}
        onMomentumScrollBegin={() => { readerScrolling.current = true; }}
        onMomentumScrollEnd={endReaderScroll}
        onContentSizeChange={pinEnd ? followPinnedEnd : undefined}
        onLayout={onListLayout}
        onScrollToIndexFailed={info => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          setTimeout(() => {
            if (nearBottom.current && !readerScrolling.current && info.index < visibleCount) {
              listRef.current?.scrollToIndex({ index: info.index, animated: false, viewPosition: 0 });
            }
          }, 50);
        }}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: theme.space.lg, paddingBottom: theme.space.xl, gap: theme.space.md }}
        ListHeaderComponent={props.header ? <View style={{ gap: theme.space.md }}>{props.header}</View> : null}
        ListEmptyComponent={
          <EmptyState
            title="故事还没开始"
            description={
              props.goal
                ? `主目标：${props.goal}\n写下你的第一个行动，开始这段旅程。`
                : '写下你的第一个行动，开始这段旅程。'
            }
          />
        }
        renderItem={({ item }) => (
          <TurnCard turn={item} fresh={item.turnId === props.freshTurnId} skip={props.skipReveal} />
        )}
        ListFooterComponent={
          <View style={{ gap: theme.space.md }}>
          {props.footer}
          {props.busy ? (
            <View style={{ paddingVertical: theme.space.sm }}>
              <Text
                style={[
                  typeStyle(theme, theme.type.note),
                  { color: theme.text.secondary, textAlign: 'center' },
                ]}>
                {theme.stage.waiting}
              </Text>
            </View>
          ) : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, minHeight: 0 },
  pattern: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});

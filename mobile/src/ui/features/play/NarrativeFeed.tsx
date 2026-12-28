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
import { FlatList, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { typeStyle } from '../../components/typography';
import { BackgroundPattern } from '../../theme/ornaments/BackgroundPattern';
import { useTheme } from '../../theme/ThemeContext';
import { TurnCard } from './TurnCard';
import type { TurnView } from '../../../runtime';

/** Distance from the bottom (dp) that still counts as "reading the latest". */
const NEAR_BOTTOM = 48;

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
  /** Render as plain flow content inside an outer ScrollView (2.0x large text). */
  flow?: boolean;
}): React.JSX.Element {
  const { theme } = useTheme();
  const listRef = useRef<FlatList<TurnView>>(null);
  const nearBottom = useRef(true);
  const readerScrolling = useRef(false);
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleTurns = props.turns.filter(turn => turn.text.trim() || turn.choice || turn.result);
  const visibleCount = visibleTurns.length;
  const pinEnd = !!props.pinEnd;
  const keyboardVisible = !!props.keyboardVisible;

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distance = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    if (readerScrolling.current) {
      nearBottom.current = distance <= NEAR_BOTTOM;
      props.onReview?.(!nearBottom.current);
    }
  }, [props.onReview]);

  const followLatest = useCallback(() => {
    // Content-size/layout callbacks run after native measurement. Keyboard
    // resizing and newly inserted rows do not change the reader's intent.
    if (followTimer.current) clearTimeout(followTimer.current);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    followTimer.current = setTimeout(() => {
      if (readerScrolling.current||!nearBottom.current) return;
      if (pinEnd) {
        listRef.current?.scrollToEnd({ animated: false });
        if (keyboardVisible) {
          // Android's IME resize + EditText auto-focus can land after the first
          // layout pass and stop right at the input field, leaving play-submit
          // just below the viewport. A second pass pins both into view.
          settleTimer.current = setTimeout(() => {
            if (nearBottom.current && !readerScrolling.current) listRef.current?.scrollToEnd({ animated: false });
          }, 220);
        }
        return;
      }
      if (!nearBottom.current || visibleCount === 0) return;
      // Show the newly settled turn from its top so choice, dice and story stay
      // fully readable above the action list instead of scrolling past them.
      listRef.current?.scrollToIndex({ index: visibleCount - 1, animated: false, viewPosition: 0 });
    }, 100);
  }, [pinEnd, keyboardVisible, visibleCount]);

  useEffect(()=>{
    if(!props.jump)return;
    nearBottom.current=true;
    listRef.current?.scrollToEnd({animated:false});
  },[props.jump]);
  useEffect(() => { followLatest(); }, [visibleCount, pinEnd, keyboardVisible, followLatest]);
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
          visibleTurns.map(item => (
            <TurnCard key={item.turnId} turn={item} fresh={item.turnId === props.freshTurnId} skip={props.skipReveal} />
          ))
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
        onContentSizeChange={followLatest}
        onLayout={followLatest}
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

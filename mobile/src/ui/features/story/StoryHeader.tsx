/**
 * StoryHeader — the in-game top bar.
 *
 * Left: back + where the player is. Right: 手记 (journal) and 更多 (more).
 * Everything a story screen used to park at the bottom of the reading column
 * lives behind these two entries instead, so the thumb zone belongs to the
 * story and its choices (mobile-ux §03).
 */
import React from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BookOpen, ChevronLeft, MoreHorizontal } from 'lucide-react-native';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';
import { headerTitleContainerStyle } from '../../layout/headerLayout';
import { playHeaderMode } from '../../layout/playHeaderLayout';

/** Short place names never get cut off, so they never cost a second row. */
const LONG_TITLE = 8;

/** Strip dangling or duplicate middle-dot separators in header titles. */
export function formatHeaderLocation(location: string): string {
  const parts = location
    .split(/\s*[·•]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts.join(' · ') : location.trim();
}

function IconAction(props: {
  label: string;
  testID: string;
  onPress: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      testID={props.testID}
      style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}>
      {props.children}
      <Text
        numberOfLines={1}
        style={[
          typeStyle(t, t.type.note),
          { color: t.text.secondary, alignSelf: 'stretch', textAlign: 'center' },
        ]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

export function StoryHeader(props: {
  location: string;
  onBack: () => void;
  onJournal: () => void;
  onMore: () => void;
  backTestID?: string;
  journalTestID?: string;
  moreTestID?: string;
  /** Sub-pages reuse the bar but only offer the back arrow. */
  floating?: boolean;
  hideActions?: boolean;
  /** Collapse the second stacked title row while the soft keyboard needs the height. */
  compact?: boolean;
  /** A small line under the location, e.g. the world clock. */
  meta?: React.ReactNode;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const location = formatHeaderLocation(props.location);
  const stacked = playHeaderMode({ width, height, fontScale: PixelRatio.getFontScale() }) === 'stacked'
    && location.length > LONG_TITLE;
  const title = (
    <View style={stacked ? headerTitleContainerStyle(true) : styles.title}>
      <Text
        numberOfLines={stacked || props.floating ? undefined : 1}
        style={[typeStyle(t, t.type.heading), { color: t.text.primary }]}>
        {location}
      </Text>
      {props.meta}
    </View>
  );
  return (
    <View
      style={[
        styles.bar,
        {
          paddingHorizontal: t.space.lg,
          paddingTop: props.floating
            ? fontScale >= 1.6
              ? t.space.lg
              : fontScale >= 1.3
                ? t.space.md
                : t.space.sm
            : t.space.sm,
          paddingBottom: t.space.xs,
          backgroundColor: props.floating ? t.stage.scrimTop : t.bg.base,
        },
      ]}>
      <View style={styles.row}>
        <Pressable
          onPress={props.onBack}
          accessibilityRole="button"
          accessibilityLabel={`返回。${location}`}
          testID={props.backTestID ?? 'story-back'}
          style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}>
          <ChevronLeft size={22} color={t.text.primary} strokeWidth={1.8} />
          {stacked ? null : title}
        </Pressable>
        <View style={styles.right}>
          {props.hideActions ? null : (
            <>
              <IconAction
                label="手记"
                testID={props.journalTestID ?? 'story-journal'}
                onPress={props.onJournal}>
                <BookOpen size={20} color={t.text.primary} strokeWidth={1.6} />
              </IconAction>
              <IconAction
                label="更多"
                testID={props.moreTestID ?? 'story-more'}
                onPress={props.onMore}>
                <MoreHorizontal size={20} color={t.text.primary} strokeWidth={1.6} />
              </IconAction>
            </>
          )}
        </View>
      </View>
      {stacked && !props.compact ? title : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, minWidth: 48, flexShrink: 1, paddingRight: 8 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  action: { alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48, minWidth: 54, paddingHorizontal: 6, paddingVertical: 4 },
});

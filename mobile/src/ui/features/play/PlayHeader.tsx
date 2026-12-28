/**
 * PlayHeader — the online play screen's top bar.
 *
 * Same shape as the offline story bar: where you are on the left, 手记 and 更多
 * on the right. The world clock is the one extra thing an online campaign has,
 * and it rides along as a small line under the title instead of competing with
 * it (mobile-ux §03「局内 · 页头」).
 */
import React from 'react';
import { Text } from 'react-native';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme/ThemeContext';
import type { ThemeId } from '../../theme/tokens';
import { StoryHeader } from '../story/StoryHeader';

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const KE_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八'];

/** Renders the world clock in the active skin's idiom. */
export function formatWorldClock(themeId: ThemeId, clockSeconds: number): string {
  const safe = Number.isFinite(clockSeconds) ? Math.max(0, Math.floor(clockSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const pad = (value: number): string => String(value).padStart(2, '0');
  switch (themeId) {
    case 'ink': {
      // 时辰 = two-hour periods starting at 23:00; 刻 = 15 minutes (8 per 时辰).
      const period = Math.floor(((hours + 1) % 24) / 2);
      const ke = Math.floor((((hours + 1) % 2) * 60 + minutes) / 15);
      return `${SHICHEN[period]}时${KE_NUMERALS[ke]}刻`;
    }
    case 'fantasy':
      return `第 ${Math.floor(hours / 24) + 1} 日 · ${pad(hours % 24)}:${pad(minutes)}`;
    case 'manga':
      return `D${Math.floor(hours / 24) + 1} ${pad(hours % 24)}:${pad(minutes)}`;
    case 'scifi':
      return `T+${String(Math.floor(hours / 24)).padStart(3, '0')}:${pad(hours % 24)}:${pad(minutes)}`;
    default:
      return `${pad(hours % 24)}:${pad(minutes)}`;
  }
}

export function PlayHeader(props: {
  title: string;
  clockSeconds: number | null;
  onBack: () => void;
  onJournal: () => void;
  onMore: () => void;
  busy?: boolean;
  compact?: boolean;
  /** When false, renders on solid base background as a fixed bar above the scroll view. */
  floating?: boolean;
}): React.JSX.Element {
  const { theme } = useTheme();
  const clock = props.clockSeconds === null ? null : formatWorldClock(theme.id, props.clockSeconds);
  const parts = props.title
    .split(/\s*·\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const primaryTitle = parts[0] ?? '故事';
  const subtitleParts = [
    ...(parts.length > 1 ? parts.slice(1) : []),
    ...(props.busy ? ['正在结算…'] : clock ? [clock] : []),
  ];
  const meta = subtitleParts.join(' · ') || null;
  return (
    <StoryHeader floating={props.floating ?? true}
      location={primaryTitle}
      onBack={props.onBack}
      onJournal={props.onJournal}
      onMore={props.onMore}
      journalTestID="play-journal"
      moreTestID="play-menu"
      compact={props.compact}
      meta={meta ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typeStyle(theme, theme.type.note), { color: theme.text.secondary, fontFamily: theme.font.numeric }]}>
          {meta}
        </Text>
      ) : null}
    />
  );
}

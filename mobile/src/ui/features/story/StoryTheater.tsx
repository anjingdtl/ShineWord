import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Card } from '../../components/Card';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme';
import { AVATAR_PRESETS } from '../avatar/avatarRegistry';

export function Portrait({ name, size = 42, slot }: { name: string; size?: number; slot?: number }) {
  const { theme: t } = useTheme();
  const pool = AVATAR_PRESETS.filter((p) => p.theme === t.id);
  const index =
    slot ??
    (/阿苇/.test(name)
      ? 5
      : /小满/.test(name)
        ? 6
        : /柜员|票柜/.test(name)
          ? 2
          : /账房/.test(name)
            ? 0
            : /渡工/.test(name)
              ? 1
              : Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % 10);
  const painted =
    t.id !== 'ink' || slot != null
      ? undefined
      : /阿苇/.test(name)
        ? require('../../../assets/stage/portrait-awei.webp')
        : /小满/.test(name)
          ? require('../../../assets/stage/portrait-xiaoman.webp')
          : /柜员|票柜/.test(name)
            ? require('../../../assets/stage/portrait-clerk.webp')
            : /账房/.test(name)
              ? require('../../../assets/stage/portrait-hero.webp')
              : undefined;
  const safeIndex = pool.length ? ((index % pool.length) + pool.length) % pool.length : 0;
  return (
    <Image
      accessible={false}
      source={painted ?? pool[safeIndex]?.source}
      style={{
        width: size,
        height: size,
        borderWidth: t.effects.cardShadow ? 3 : 2,
        borderRadius: t.effects.clipCorner ? 10 : size / 2,
        borderColor: t.stage.outline,
      }}
    />
  );
}
export function Speech({ speaker, text }: { speaker: string; text: string }) {
  const { theme: t } = useTheme();
  return (
    <View style={t.effects.cardShadow ? { marginBottom: 10 } : undefined}>
      <Card padding={10}>
        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            borderLeftWidth: t.dice.shape === 'carved_cube' ? 3 : 0,
            paddingLeft: 5,
            borderColor: t.accent.primary,
          }}
        >
          <Portrait name={speaker} />
          <View style={{ flex: 1 }}>
            <Text style={[typeStyle(t, t.type.note), { color: t.accentText }]}>{speaker}</Text>
            <Text style={[typeStyle(t, t.type.speech), { color: t.onRaised.primary }]}>{text}</Text>
          </View>
        </View>
      </Card>
      {t.effects.cardShadow ? (
        <View
          style={{
            width: 16,
            height: 16,
            transform: [{ rotate: '45deg' }],
            marginTop: -11,
            marginLeft: 32,
            backgroundColor: t.bg.raised,
            borderBottomWidth: 3,
            borderRightWidth: 3,
            borderColor: t.border.color,
          }}
        />
      ) : null}
    </View>
  );
}
export function Echo({ text }: { text: string }) {
  const { theme: t } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-end', backgroundColor: t.bg.overlay, padding: 9, borderRadius: t.radius.lg }}>
      <Text style={[typeStyle(t, t.type.choice), { color: t.onRaised.primary }]}>我 · {text}</Text>
    </View>
  );
}
export function StoryTheater({
  children,
  skip,
  flow,
}: {
  flow?: boolean;
  children: React.ReactNode;
  skip?: () => void;
}) {
  const { theme: t } = useTheme();
  return (
    <Pressable
      testID="story-theater"
      accessible={false}
      disabled={!skip}
      onPress={skip ? () => skip() : undefined}
      style={flow ? (skip ? { paddingBottom: 60 } : undefined) : { flex: 1, minHeight: 0 }}
    >
      {children}
      {skip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="跳过演出，也可轻点剧本空白处立即跳过"
          testID="skip-beat"
          onPress={skip}
          style={{
            position: 'absolute',
            right: 12,
            bottom: 8,
            minHeight: 48,
            minWidth: 48,
            paddingHorizontal: 14,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: t.stage.hudBackdrop,
            borderRadius: t.radius.pill,
            borderWidth: 1,
            borderColor: t.accentOnBase,
          }}
        >
          <Text
            style={[
              typeStyle(t, t.type.note),
              { color: t.text.primary },
            ]}
          >
            轻点快进 »
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

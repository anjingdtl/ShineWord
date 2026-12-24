import React, { useEffect, useState } from 'react';
import { ScrollView, View, Text } from 'react-native';
import { ScreenShell } from '../components/ScreenShell';
import { Header } from '../components/Header';
import { Button } from '../components/Button';
import { ThemeScope, useTheme, THEMES, THEME_ORDER } from '../theme';
import { typeStyle } from '../components/typography';
import { DiceResult } from '../features/story/DiceResult';
import { ChoiceRow } from '../features/story/ChoiceList';
import { SceneArt } from '../features/story/SceneArt';
import { StageParticles } from '../features/story/StageParticles';
import { getDatabaseRuntime } from '../../database';
import type { TurnRollView } from '../../runtime';

export function ThemeGalleryScreen({ onClose }: { onClose: () => void }) {
  const { themeId } = useTheme();
  const [selected, select] = useState(themeId);
  return (
    <ThemeScope themeId={selected}>
      <Gallery onClose={onClose} select={select} />
    </ThemeScope>
  );
}

function Gallery({
  select,
  onClose,
}: {
  select: (id: (typeof THEME_ORDER)[number]) => void;
  onClose: () => void;
}) {
  const { theme: t, setThemeId } = useTheme();
  const [dice, setDice] = useState<TurnRollView>();
  const [play, setPlay] = useState(0);
  useEffect(() => {
    let live = true;
    void getDatabaseRuntime()
      .then(async ({ db, turns }) => {
        const row = await db.queryOne<{ branch_id: string; turn_id: string }>(
          "SELECT r.branch_id,r.turn_id FROM roll_records r JOIN turns t ON r.turn_id=t.turn_id AND r.branch_id=t.branch_id WHERE t.status='Committed' AND r.roll_index=0 ORDER BY t.committed_at DESC LIMIT 1",
          [],
        );
        if (!row) return;
        const roll = await turns.getRollRecord(row.branch_id, row.turn_id, 0);
        if (live && roll) setDice(roll);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return (
    <ScreenShell bottom>
      <Header title="主题画廊" onBack={onClose} />
      <ScrollView contentContainerStyle={{ gap: 12, padding: 14 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {THEME_ORDER.map((id) => (
            <Button
              key={id}
              testID={'theme-chip-' + id}
              label={THEMES[id].name}
              variant={t.id === id ? 'primary' : 'secondary'}
              onPress={() => {
                select(id);
                setPlay(0);
              }}
            />
          ))}
        </View>
        <View>
          <SceneArt scene="neutral" height={150} />
          <StageParticles height={150} />
        </View>
        <Text style={[typeStyle(t, t.type.chapter), { color: t.text.primary }]}>{t.label}</Text>
        <ChoiceRow
          testID="gallery-choice"
          title="查验票根底账"
          marker="预览"
          cost={dice ? '轻点回看最近一次已结算的骰点，不会重掷。' : '首次检定结算后，可在这里回看骰盘。'}
          mode="preview"
          onPress={() => setPlay((p) => p + 1)}
        />
        {dice ? (
          <DiceResult key={t.id + play} dice={dice} animate={play > 0} />
        ) : (
          <View style={{ padding: 16, backgroundColor: t.bg.raised }}>
            <Text style={{ color: t.onRaised.primary }}>
              骰盘待命 · {Object.values(t.dice.stampLabels).join(' / ')}
            </Text>
          </View>
        )}
        <Button
          block
          wrapLabel
          testID="apply-theme"
          label={'使用「' + t.name + '」作为全局主题'}
          onPress={() => {
            setThemeId(t.id);
            onClose();
          }}
        />
      </ScrollView>
    </ScreenShell>
  );
}

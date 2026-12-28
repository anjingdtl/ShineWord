/**
 * InventoryPanel — 物品 / 凭据与组合试探（plan §7、V2 §7 半屏手账）。
 *
 * Browsing or multi-selecting item cards NEVER writes anything. Transferring
 * an item asks for explicit confirmation. "带回眼前看办法" only hands a preview
 * request back to the play screen's decision dock — it never submits a turn.
 */
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Package } from 'lucide-react-native';
import { Button } from '../../../components/Button';
import { EmptyState } from '../../../components/EmptyState';
import { SectionHeader } from '../../../components/SectionHeader';
import { typeStyle } from '../../../components/typography';
import { useTheme } from '../../../theme/ThemeContext';
import { onlineItemIdeas, type OnlineItemBringBack } from '../../../../../../src/application/campaign/onlineItemIdeas';
import type { PlayController } from '../hooks/usePlayController';

const SOURCE_LABEL: Record<string, string> = {
  starting_loadout: '开局装备',
  recruitment: '招募携带',
  quest_reward: '任务奖励',
  encounter_loot: '遭遇战利品',
  transfer: '队友转交',
};

export function InventoryPanel(props: {
  controller: PlayController;
  onBringBack?: (payload: OnlineItemBringBack) => void;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { projection, busy, partyCall, campaignId, branchId } = props.controller;
  const [picked, setPicked] = useState<string[]>([]);

  const stepsPool = useMemo(() => {
    const merged = [...(props.controller.guidance?.steps ?? []), ...(props.controller.decision?.steps ?? [])];
    const seen = new Set<string>();
    return merged.filter(step => {
      if (seen.has(step.candidateRef)) return false;
      seen.add(step.candidateRef);
      return true;
    });
  }, [props.controller.guidance?.steps, props.controller.decision?.steps]);

  if (!projection || projection.inventory.length === 0) {
    return (
      <EmptyState
        title="没有可见的物品"
        description="物品会随开局装备、招募、任务奖励与遭遇战利品出现。"
      />
    );
  }

  const roster = [
    ...(projection.player ? [projection.player] : []),
    ...projection.party,
  ];
  const idea = onlineItemIdeas({
    items: projection.inventory,
    selectedItemIds: picked,
    steps: stepsPool,
    goal: projection.goal,
  });
  const note = [typeStyle(t, t.type.note), { color: t.text.secondary }];

  return (
    <View style={{ gap: t.space.md }}>
      <View style={{ gap: t.space.sm }}>
        <SectionHeader title="物品与组合" subtitle={`${projection.inventory.length} 件（点选只作试探，不会行动）`} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
          {projection.inventory.map((item) => {
            const active = picked.includes(item.itemId);
            const sourceText = item.source
              ? `${SOURCE_LABEL[item.source.kind] ?? item.source.kind}`
              : '未记录来源';
            return (
              <Pressable
                key={item.itemId}
                testID={`item-${item.itemId}`}
                accessibilityRole="checkbox"
                accessibilityLabel={`${item.name}，持有 ${item.ownerName}`}
                accessibilityState={{ checked: active }}
                disabled={busy}
                onPress={() => setPicked(prev => (active ? prev.filter(id => id !== item.itemId) : [...prev, item.itemId]))}
                style={{
                  width: fontScale >= 1.6 ? '100%' : '48%',
                  minHeight: 88,
                  padding: 10,
                  gap: 4,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? t.accent.primary : t.stage.outline,
                  borderRadius: t.radius.md,
                  backgroundColor: t.bg.raised,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Package size={20} color={t.accentText} />
                  <Text style={[typeStyle(t, t.type.choice), { color: t.onRaised.primary, flexShrink: 1 }]}>
                    {active ? '✓ ' : ''}{item.name}
                  </Text>
                </View>
                <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.secondary }]}>
                  持有：{item.ownerName} · {sourceText}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {picked.length > 0 ? (
        <View style={{ gap: t.space.sm }}>
          <Text style={[typeStyle(t, t.type.note), { color: t.accentOnBase }]} accessibilityLiveRegion="polite">
            {idea.note}
          </Text>
          {idea.moves.map(step => (
            <Button
              key={step.candidateRef}
              block
              wrapLabel
              variant="secondary"
              testID={`try-${step.methodId ?? step.candidateRef}`}
              label={`${step.title} · 带回眼前看办法`}
              disabled={busy}
              onPress={() => props.onBringBack?.({
                step,
                intentText: step.firstStepIntent,
                contextText: idea.contextText,
                itemIds: [...picked],
              })}
            />
          ))}
          {props.onBringBack ? (
            <Button
              block
              wrapLabel
              variant="secondary"
              testID="online-bringback-intent"
              label="带回为自写打算预览"
              disabled={busy}
              onPress={() => props.onBringBack?.({
                intentText: idea.intentText,
                contextText: idea.contextText,
                itemIds: [...picked],
              })}
            />
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: t.space.sm }}>
        <Text style={note}>转交给队伍成员（会改变物品归属，需二次确认）</Text>
        {projection.inventory.map(item => (
          <View key={`transfer-row-${item.itemId}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm, marginBottom: t.space.xs }}>
            {roster
              .filter(member => member.actorId !== item.ownerActorId)
              .map(member => (
                <Button
                  key={`${item.itemId}-${member.actorId}`}
                  label={`交给 ${member.name}（${item.name}）`}
                  variant="secondary"
                  wrapLabel
                  disabled={busy}
                  onPress={() => Alert.alert(
                    '确认转交物品？',
                    `将「${item.name}」交给 ${member.name}？这会立即改变物品归属。`,
                    [
                      { text: '取消', style: 'cancel' },
                      {
                        text: '确认交给',
                        onPress: () => {
                          void partyCall(s => s.transferItem({
                            campaignId,
                            branchId,
                            itemId: item.itemId,
                            fromActorId: item.ownerActorId,
                            toActorId: member.actorId,
                          }));
                        },
                      },
                    ],
                  )}
                  testID={`transfer-${item.itemId}-${member.actorId}`}
                />
              ))}
          </View>
        ))}
      </View>
    </View>
  );
}

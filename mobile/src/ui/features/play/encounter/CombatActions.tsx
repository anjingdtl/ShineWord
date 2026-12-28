/**
 * CombatActions — encounter tactical affordances (plan §6.2 / §23.3).
 * Selected-zone movement & dash confirmations sit ABOVE the 2×2 grid so the
 * player sees the consequence of tapping a tile without hunting below the fold.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { typeStyle } from '../../../components/typography';
import { useTheme } from '../../../theme/ThemeContext';
import type { PlayController } from '../hooks/usePlayController';

export function CombatActions(props: {
  controller: PlayController;
  zoneId?: string;
  onCancel: () => void;
  onAttack: (id: string) => void;
}): React.JSX.Element | null {
  const { theme } = useTheme();
  const { campaignId, branchId, encounter, busy, combat, encounterCall } = props.controller;
  if (!encounter || encounter.status !== 'active') return null;

  const attack = combat.target;
  const tile = props.zoneId;
  const rescue = combat.disabledAlly;
  const note = [typeStyle(theme, theme.type.note), { color: theme.text.secondary }];

  if (!encounter.currentActorIsPlayer) {
    return (
      <View accessibilityLiveRegion="polite">
        <Text style={note}>同伴与对手按规则自动行动。</Text>
      </View>
    );
  }

  const tileMoves = tile ? combat.movementOptions.filter((x) => x.zone.zoneId === tile) : [];
  const tileDashes = tile ? combat.dashZones.filter((zone) => zone.zoneId === tile) : [];

  return (
    <View style={{ gap: theme.space.sm }}>
      {tile ? (
        <View
          testID="move-confirm-panel"
          style={{
            gap: theme.space.xs,
            padding: theme.space.sm,
            borderWidth: 1,
            borderColor: theme.accent.primary,
            borderRadius: theme.radius.md,
            backgroundColor: theme.bg.raised,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm }}>
            <Text style={[typeStyle(theme, theme.type.note), { color: theme.onRaised.primary, fontWeight: '700', flex: 1 }]}>
              前往 {tile}
            </Text>
            <Button
              label="取消"
              variant="secondary"
              testID="combat-cancel-zone"
              onPress={props.onCancel}
            />
          </View>
          {tileMoves.map(({ actor, zone }) => (
            <Button
              wrapLabel
              key={`move-${actor.actorId}-${zone.zoneId}`}
              testID={`combat-move-${actor.actorId}-${zone.zoneId}`}
              label={`${actor.name} 移动 →${zone.zoneId}（耗移动行动）`}
              variant="secondary"
              onPress={() =>
                encounterCall((s) =>
                  s.encounterMove({
                    campaignId,
                    branchId,
                    encounterId: encounter.encounterId,
                    actorId: actor.actorId,
                    toZoneId: zone.zoneId,
                    requestId: combat.requestId('move', `${actor.actorId}:${zone.zoneId}`, actor.actorId),
                  }),
                )
              }
              disabled={busy}
            />
          ))}
          {tileDashes.map((zone) => (
            <Button
              wrapLabel
              key={`dash-${zone.zoneId}`}
              testID={`combat-dash-${zone.zoneId}`}
              label={`疾行 →${zone.zoneId}（耗主要行动）`}
              variant="secondary"
              onPress={() =>
                encounterCall((s) =>
                  s.encounterDash({
                    campaignId,
                    branchId,
                    encounterId: encounter.encounterId,
                    toZoneId: zone.zoneId,
                    requestId: combat.requestId('dash', zone.zoneId),
                  }),
                )
              }
              disabled={busy}
            />
          ))}
          {tileMoves.length === 0 && tileDashes.length === 0 ? (
            <Text style={note}>本轮没有到此地块的标准移动或疾行。</Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: theme.space.sm }}>
        {(() => {
          const cells: React.ReactNode[] = [];
          if (attack) {
            cells.push(
              <Button
                key="attack"
                label={`攻击 ${attack.name}`}
                onPress={() => props.onAttack(attack.actorId)}
                disabled={busy}
                wrapLabel
                block
                style={{ flex: 1, minHeight: 48 }}
                testID="combat-attack"
              />,
            );
          }
          if (rescue) {
            cells.push(
              <Button
                key="rescue"
                label={`援救 ${rescue.name}`}
                variant="secondary"
                onPress={() =>
                  encounterCall((s) =>
                    s.encounterRescue({
                      campaignId,
                      branchId,
                      encounterId: encounter.encounterId,
                      targetId: rescue.actorId,
                      requestId: combat.requestId('rescue', rescue.actorId),
                    }),
                  )
                }
                disabled={busy}
                wrapLabel
                block
                style={{ flex: 1, minHeight: 48 }}
                testID="combat-rescue"
              />,
            );
          } else {
            cells.push(
              <Button key="rescue-empty" style={{ flex: 1, minHeight: 48 }} wrapLabel block disabled variant="secondary" label="暂无待援" />,
            );
          }
          cells.push(
            <Button
              key="pass"
              label="戒备"
              variant="secondary"
              onPress={() =>
                encounterCall((s) =>
                  s.encounterPassTurn({
                    campaignId,
                    branchId,
                    encounterId: encounter.encounterId,
                    requestId: combat.requestId('pass'),
                  }),
                )
              }
              disabled={busy}
              wrapLabel
              block
              style={{ flex: 1, minHeight: 48 }}
              testID="combat-pass"
            />,
            <Button
              key="retreat"
              label="撤离冲突"
              variant="secondary"
              onPress={() =>
                encounterCall((s) =>
                  s.encounterRetreat({
                    campaignId,
                    branchId,
                    encounterId: encounter.encounterId,
                    requestId: combat.requestId('retreat'),
                  }),
                )
              }
              disabled={busy}
              wrapLabel
              block
              style={{ flex: 1, minHeight: 48 }}
              testID="combat-retreat"
            />,
          );
          const rows = [];
          for (let i = 0; i < cells.length; i += 2) {
            rows.push(
              <View key={`row-${i}`} testID={`combat-grid-row-${i / 2}`} style={{ flexDirection: 'row', alignItems: 'stretch', gap: theme.space.sm }}>
                {cells[i]}
                {cells[i + 1] ?? <View style={{ flex: 1 }} />}
              </View>,
            );
          }
          return rows;
        })()}
      </View>

      {combat.joinable.length > 0 ? (
        <View style={{ gap: theme.space.xs }}>
          <Text style={note}>下一轮加入</Text>
          <View style={[styles.wrap, { gap: theme.space.sm }]}>
            {combat.joinable.map((companion) => (
              <Button
                key={`join-${companion.actorId}`}
                label={`${companion.name} 加入战斗`}
                variant="secondary"
                wrapLabel
                onPress={() =>
                  encounterCall((s) =>
                    s.encounterQueueJoin({
                      campaignId,
                      branchId,
                      encounterId: encounter.encounterId,
                      actorId: companion.actorId,
                      requestId: combat.requestId('join', companion.actorId, companion.actorId),
                    }),
                  )
                }
                disabled={busy}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { flexGrow: 1, flexBasis: '46%', minWidth: 120, minHeight: 48 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});

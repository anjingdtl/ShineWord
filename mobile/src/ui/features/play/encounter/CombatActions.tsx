/**
 * CombatActions — the encounter actions of the current turn (plan §23.3).
 *
 * Every button calls an existing Session method through the controller
 * (`encounterAttack` / `encounterRescue` / `encounterPassTurn` / `encounterMove`
 * / `encounterDash` / `encounterQueueJoin` / `encounterRetreat` /
 * `encounterNpcTurn`). No rule is re-implemented here: the component only
 * decides which affordances to show, using the derivations the controller
 * exposes (`combat.*`) and the real action-economy flags on the view.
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

  if (!encounter.currentActorIsPlayer) {
    return (
      <View accessibilityLiveRegion="polite">
        <Text style={[typeStyle(theme, theme.type.caption), { color: theme.text.secondary }]}>
          同伴与对手按规则自动行动。
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: theme.space.md }}>
      {tile ? <Button label={'取消前往 ' + tile} variant="secondary" wrapLabel onPress={props.onCancel} /> : null}
      <View style={{ gap: 4 }}>
        <View style={[styles.wrap, { gap: theme.space.sm }]}>
          {encounter.currentActorIsPlayer ? (
            <>
              {attack ? (
                <Button
                  label={`攻击 ${attack.name}`}
                  onPress={() => props.onAttack(attack.actorId)}
                  disabled={busy}
                  wrapLabel
                  style={styles.cell}
                  testID="combat-attack"
                />
              ) : null}
              {rescue ? (
                <Button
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
                  style={styles.cell}
                  testID="combat-rescue"
                />
              ) : (
                <Button style={styles.cell} wrapLabel disabled variant="secondary" label="暂无待援救同伴" />
              )}
              <Button
                label="戒备（跳过）"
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
                style={styles.cell}
                testID="combat-pass"
              />
              {combat.dashZones
                .filter((zone) => zone.zoneId === tile)
                .map((zone) => (
                  <Button
                    wrapLabel
                    key={`dash-${zone.zoneId}`}
                    testID={`combat-dash-${zone.zoneId}`}
                    label={`疾行→${zone.zoneId}（消耗主要行动）`}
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
            </>
          ) : null}
          <Button
            label="撤离这场冲突"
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
            style={styles.cell}
            testID="combat-retreat"
          />
        </View>
      </View>

      {tile && combat.movementOptions.some((x) => x.zone.zoneId === tile) ? (
        <View style={{ gap: theme.space.xs }}>
          <Text style={[typeStyle(theme, theme.type.micro), { color: theme.text.secondary }]}>本轮标准移动</Text>
          <View style={[styles.wrap, { gap: theme.space.sm }]}>
            {combat.movementOptions
              .filter((x) => x.zone.zoneId === tile)
              .map(({ actor, zone }) => (
                <Button
                  wrapLabel
                  key={`move-${actor.actorId}-${zone.zoneId}`}
                  testID={`combat-move-${actor.actorId}-${zone.zoneId}`}
                  label={`${actor.name} 消耗移动行动 →${zone.zoneId}`}
                  variant="chip"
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
          </View>
        </View>
      ) : null}

      {combat.joinable.length > 0 ? (
        <View style={{ gap: theme.space.xs }}>
          <Text style={[typeStyle(theme, theme.type.micro), { color: theme.text.secondary }]}>下一轮加入</Text>
          <View style={[styles.wrap, { gap: theme.space.sm }]}>
            {combat.joinable.map((companion) => (
              <Button
                key={`join-${companion.actorId}`}
                label={`${companion.name} 加入战斗`}
                variant="chip"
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
  cell: { width: '48%', minHeight: 48 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});

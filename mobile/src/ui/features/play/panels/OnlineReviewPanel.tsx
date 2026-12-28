/**
 * OnlineReviewPanel — 联网手记「回看」因果轴与分支另开（V2 §7）。
 *
 * Browsing nodes never submits anything. Forking calls the session's rewind
 * boundary to create a NEW branch at an earlier committed state version while
 * preserving the original branch, endings and persisted RollRecords.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../../theme';
import { typeStyle } from '../../../components/typography';
import { TimelineReview } from '../../story/TimelineReview';
import { getDatabaseRuntime } from '../../../../database';
import type { Scenes } from '../../story/types';
import type { PlayController } from '../hooks/usePlayController';

export function OnlineReviewPanel(props: {
  controller: PlayController;
  onForkVersion?: (stateVersionBeforeChoice: number) => void;
}) {
  const { theme: t } = useTheme();
  const { controller } = props;
  const { turns, campaignId, branchId } = controller;
  const externalForks = (controller as unknown as { forkBranches?: number[] }).forkBranches;
  const [forks, setForks] = useState<number[]>(Array.isArray(externalForks) ? externalForks : []);

  useEffect(() => {
    if (Array.isArray(externalForks)) {
      setForks(externalForks);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const { db } = await getDatabaseRuntime();
        const rows = await db.queryAll<{ fork: number }>(
          `SELECT coalesce(max(p.committed_state_version), 0) AS fork
           FROM branches b
           LEFT JOIN turns c ON c.branch_id = b.branch_id AND c.status = 'Committed'
           LEFT JOIN turns p ON p.branch_id = b.parent_branch_id AND p.turn_id = c.turn_id
             AND p.committed_state_version = c.committed_state_version AND p.status = 'Committed'
           WHERE b.campaign_id = ? AND b.parent_branch_id = ? GROUP BY b.branch_id`,
          [campaignId, branchId],
        );
        if (alive) setForks(rows.map(r => r.fork));
      } catch {
        if (alive) setForks([]);
      }
    })();
    return () => { alive = false; };
  }, [campaignId, branchId, externalForks]);

  const rows: Scenes = turns
    .filter(turn => turn.text.trim() || turn.choice || turn.result)
    .map(turn => ({
      turnId: turn.turnId,
      version: turn.stateVersion,
      label: turn.choice || `第 ${turn.stateVersion} 次抉择`,
      text: turn.text || turn.result || '',
      changes: turn.result && turn.text ? [turn.result] : [],
      ...(turn.roll
        ? {
            dice: {
              diceCount: turn.roll.diceCount,
              dieSides: turn.roll.dieSides,
              rolls: [...turn.roll.rolls],
              highest: turn.roll.highest,
              difficulty: turn.roll.difficulty,
              margin: turn.roll.margin,
              grade: turn.roll.grade,
            } as Scenes[number]['dice'],
          }
        : {}),
    }));

  return (
    <View style={{ gap: t.space.md }}>
      <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>
        翻看与点选不会推进回合。另开分支会创建新路线，原分支、旧结局与所有已落库骰点完整保留。
      </Text>
      {rows.length === 0 ? (
        <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>还没有已提交的决定。</Text>
      ) : (
        <TimelineReview
          rows={rows}
          branches={forks}
          onFork={props.onForkVersion}
        />
      )}
    </View>
  );
}

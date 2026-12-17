/**
 * AllProgressScreen — 所有进度.
 *
 * The adventure tab shows only the run the player would resume. Everything
 * else — older lines, forks, importing a save file — lives here, described the
 * way a player would describe it: who they were, where they branched, and
 * where that line stands now. Database identifiers stay in 诊断详情.
 */
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createReadOnlySession, importCampaignSave } from '../../runtime';
import { pickNovelFile } from '../../fileBridge';
import { decodeUtf8 } from '../../textDecode';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { SectionHeader } from '../components/SectionHeader';
import { StatusBanner } from '../components/StatusBanner';
import { typeStyle } from '../components/typography';
import { mainBranchIdOf, type CampaignBranchView, type CampaignListItemView } from '../features/campaigns/types';
import { useTheme } from '../theme/ThemeContext';
import type { RootStackParamList } from '../navigation/types';

function formatSaveImportError(detail: string): string {
  if (/Missing dependency:\s*world\b.*not present/i.test(detail)) {
    return '这份存档依赖的世界包尚未导入本机。请先到「书库 → 导入世界包（不需要模型）」导入对应世界包，再回来选择存档文件。';
  }
  return detail;
}

interface LineView {
  branch: CampaignBranchView;
  isMain: boolean;
  /** Null for an online campaign whose projection is not read here. */
  summary: { role: string; stage: string; objective: string; ended: boolean } | null;
}

export function AllProgressScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [groups, setGroups] = useState<{ campaign: CampaignListItemView; lines: LineView[] }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const session = await createReadOnlySession();
      const campaigns = await session.listCampaigns();
      const next: { campaign: CampaignListItemView; lines: LineView[] }[] = [];
      for (const campaign of campaigns) {
        const branches = await session.listBranches(campaign.campaignId);
        const mainId = mainBranchIdOf(campaign.campaignId);
        const lines: LineView[] = [];
        for (const branch of branches) {
          let summary: LineView['summary'] = null;
          if (await session.isAuthoredBranch(branch.branchId)) {
            const decision = await session.listDecision({ campaignId: campaign.campaignId, branchId: branch.branchId });
            if (decision?.story) {
              summary = {
                role: decision.story.role,
                stage: decision.story.stage,
                objective: decision.story.end ? decision.story.end.title : decision.story.objective,
                ended: !!decision.story.end,
              };
            }
          }
          lines.push({ branch, isMain: branch.branchId === mainId || branches[0] === branch, summary });
        }
        next.push({ campaign, lines });
      }
      setGroups(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setError(null);
    void refresh();
  }, [refresh]));

  async function importSave() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const picked = await pickNovelFile();
      if (!picked) return;
      const restored = await importCampaignSave(decodeUtf8(picked.bytes));
      setNotice('存档已导入为新的战役。打开它就能继续。');
      await refresh();
      navigation.navigate('Play', { campaignId: restored.campaignId, branchId: `${restored.campaignId}-main` });
    } catch (e) {
      setError(formatSaveImportError(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }

  const note = [typeStyle(theme, theme.type.note), { color: theme.onRaised.secondary }];
  const control = { disabled: busy, wrapLabel: true, style: { minHeight: 48 } } as const;

  return (
    <ScreenShell bottom>
      <Header title="所有进度" onBack={() => navigation.goBack()} backLabel="‹ 返回" />
      <ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
        {notice ? <StatusBanner tone="success" message={notice} /> : null}
        {error ? (
          <StatusBanner
            tone="error"
            title="操作未完成"
            message={error}
            action={(
              <Button
                variant="secondary"
                label="知道了"
                testID="all-progress-dismiss-error"
                style={{ minHeight: 48 }}
                onPress={() => setError(null)}
              />
            )}
          />
        ) : null}

        {groups.map(({ campaign, lines }) => (
          <Card key={campaign.campaignId}>
            <SectionHeader title={campaign.title} tone="raised" subtitle={`${lines.length} 条路线`} />
            <View style={{ gap: theme.space.md, marginTop: theme.space.sm }}>
              {lines.map(line => (
                <View key={line.branch.branchId} style={{ gap: theme.space.xs }}>
                  <Text style={[typeStyle(theme, theme.type.choice), { color: theme.onRaised.primary }]}>
                    {line.summary
                      // The fork point is not proven here, so a branch is never named after
                      // its current stage: that produced 「在密核补票另选 · 密核补票」.
                      ? `${line.summary.role} · ${line.isMain ? '主线' : '另一条路线'} · ${line.summary.objective}`
                      : line.isMain ? '主线' : '另一条路线'}
                  </Text>
                  <Text style={note}>
                    {line.summary?.ended ? '已落幕' : `已推进 ${line.branch.stateVersion} 步`}
                    {` · ${line.branch.createdAt.slice(0, 10)}`}
                  </Text>
                  {diagnostics ? <Text style={note}>{`分支编号：${line.branch.branchId}`}</Text> : null}
                  <Button
                    {...control}
                    variant={line.isMain ? 'primary' : 'secondary'}
                    label={line.summary?.ended ? '回看结局' : '继续这条路线'}
                    testID={`branch-continue-${line.branch.branchId}`}
                    onPress={() => navigation.navigate('Play', { campaignId: campaign.campaignId, branchId: line.branch.branchId })}
                  />
                </View>
              ))}
            </View>
          </Card>
        ))}

        {!groups.length && !error ? (
          <Text style={note}>还没有保存过任何进度。</Text>
        ) : null}

        <Card>
          <SectionHeader title="从存档文件继续" tone="raised" />
          <Text style={[note, { marginTop: theme.space.xs }]}>
            导入「.shineword-save.json」会校验完整性并创建为一个新的战役；不支持的旧版存档会明确提示。
          </Text>
          <Button
            {...control}
            block
            variant="secondary"
            testID="campaign-import-save"
            label={busy ? '导入中…' : '选择存档文件'}
            onPress={() => void importSave()}
          />
        </Card>

        <Button
          {...control}
          block
          variant="secondary"
          testID="all-progress-diagnostics"
          selected={diagnostics}
          label={diagnostics ? '收起诊断详情' : '诊断详情'}
          onPress={() => setDiagnostics(value => !value)}
        />
      </ScrollView>
    </ScreenShell>
  );
}

/**
 * 书库 Tab — which book do you want to play?
 *
 * The page asks one question and explains its one condition up front: importing
 * a novel needs an online model, and that is said next to the entry instead of
 * after a failed tap. Choosing a file does not start anything; the page shows
 * what would be sent, to whom, and what it may cost, and only 「开始准备」
 * runs the import (mobile-ux §05「导入与模型连接」).
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { importPortableWorldPackageFile } from '../../runtime';
import { pickNovelFile, pickTextRef } from '../../fileBridge';
import { importNovelUnified } from '../../sourceImport';
import { deleteProjectNow, findActiveProjectRuns, stopAndDeleteProject } from '../../projectDeletion';
import { refreshProjectBuildStatusFast, filterProjects, type ProjectStatusProjection, getWorldTitle } from '../../projectLibrary';
import { createLibraryRefreshController, refreshLibraryFull } from '../../projectLibraryRefresh';
import { listOpenBuildTasks } from '../../buildTasks';
import versionJson from '../../version.json';
import { recoverBuildTasks, startOrResumeBuild } from '../../buildWatchdog';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { StatusBanner } from '../components/StatusBanner';
import { TextField } from '../components/TextField';
import { typeStyle } from '../components/typography';
import { ProjectActionsMenu } from '../features/library/ProjectActionsMenu';
import { ProjectCard } from '../features/library/ProjectCard';
import {
  DeleteProjectDialog,
  type DeleteProjectPhase,
} from '../features/library/DeleteProjectDialog';
import { useTheme } from '../theme/ThemeContext';
import { useAppSession } from '../state/AppSessionContext';
import type { AppTabNavigation } from '../navigation/types';

export function LibraryScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const { profile, profileError } = useAppSession();
  const navigation = useNavigation<AppTabNavigation>();
  const [projects, setProjects] = useState<ProjectStatusProjection[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  /** The player asked to import but no model is connected yet. */
  const [gateOpen, setGateOpen] = useState(false);
  /** A file has been chosen; nothing has been sent anywhere yet. */
  const [pending, setPending] = useState<{ uri: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectStatusProjection | null>(null);
  /** The ellipsis opens the action sheet; deleting still needs its own confirmation. */
  const [menuTarget, setMenuTarget] = useState<ProjectStatusProjection | null>(null);
  const [deletePhase, setDeletePhase] = useState<DeleteProjectPhase>('confirm');
  const [deleteBuilding, setDeleteBuilding] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const projectsRef = useRef(projects);
  const refreshController = useMemo(() => createLibraryRefreshController({
    full: () => profile ? refreshLibraryFull(profile) : Promise.resolve([]),
    fast: refreshProjectBuildStatusFast,
    getProjects: () => projectsRef.current,
    apply: next => { projectsRef.current = next; setProjects(next); setProjectsLoaded(true); setError(null); },
    onError: e => { setError(e instanceof Error ? e.message : String(e)); setProjectsLoaded(true); },
  }), [profile]);
  const refresh = refreshController.refreshFull;

  useFocusEffect(useCallback(() => {
    void refreshController.focus();
    (async () => {
      try { await recoverBuildTasks(await listOpenBuildTasks(), profile); }
      catch { /* the hub offers manual resume */ }
    })();
    return () => refreshController.blur();
  }, [refreshController, profile]));

  const visible = useMemo(() => filterProjects(projects, query), [projects, query]);
  const control = { disabled: busy, wrapLabel: true, style: { minHeight: 48 } } as const;
  const note = [typeStyle(theme, theme.type.cost), { color: theme.text.secondary }];

  const openProject = useCallback((project: ProjectStatusProjection) => {
    navigation.navigate('ProjectHub', {
      worldId: project.worldId,
      title: project.title,
      campaignId: project.campaign?.campaignId,
      branchId: project.campaign?.branchId,
    });
  }, [navigation]);

  const primaryAction = useCallback((project: ProjectStatusProjection) => {
    if (project.campaign) {
      navigation.navigate('Play', {
        campaignId: project.campaign.campaignId,
        branchId: project.campaign.branchId,
      });
      return;
    }
    navigation.navigate('Opening', { worldId: project.worldId, title: project.title });
  }, [navigation]);

  /** Step 1: choose a book. Nothing is read, imported or sent here. */
  async function chooseNovel() {
    if (busy) return;
    setError(null);
    setNotice(null);
    if (!profile) {
      setGateOpen(true);
      return;
    }
    try {
      const picked = await pickTextRef();
      // A cancelled picker has no side effect and is not an error.
      if (!picked) return;
      setPending({ uri: picked.uri, name: picked.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  /** Step 2: the player has seen what this will do and asked for it. */
  async function startPrepare() {
    if (busy || !pending || !profile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setImportMessage(null);
    try {
      const imported = await importNovelUnified(
        pending.uri,
        pending.name,
        profile,
        'progressive',
        p => {
          if (p.phase === 'importing') setImportMessage(p.message ?? null);
        },
      );
      void (async () => {
        for (const runId of imported.runIds) {
          await startOrResumeBuild(runId, profile);
        }
        await refresh();
      })().catch(e => setError(e instanceof Error ? e.message : String(e)));
      // Same-source re-import intentionally reuses the EXISTING world for
      // identical bytes: the project the user lands in is the world that owns
      // the source, NOT a new project named after the picked file.
      const landedTitle = await getWorldTitle(imported.worldId)
        .then(title => title ?? pending.name.replace(/\.txt$/i, ''))
        .catch(() => pending.name.replace(/\.txt$/i, ''));
      setNotice(imported.reusedSource
        ? `已找到这本书「${landedTitle}」，接着准备（本次 ${imported.chapterCount} 章）。`
        : `已开始准备「${landedTitle}」：${imported.chapterCount} 章。可以在项目里查看进度。`);
      setImportMessage(null);
      setPending(null);
      await refresh();
      navigation.navigate('ProjectHub', { worldId: imported.worldId, title: landedTitle });
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      setImportMessage(null);
      // Capability-source governance failures read as opaque English from the
      // domain layer; point the user at the exact profile fields to fix.
      setError(
        /contextWindow is unknown|contextWindow must be a positive integer|maxOutputTokens must be a positive integer|model budget leaves (less than|no room)/.test(detail)
          ? '当前模型的能力声明不足（上下文窗口 / 最大输出 Token），无法开始准备。请到「我的 → 模型连接」选择模型预设，或展开高级设置调大这两项后保存，再重新选书。'
          : detail.slice(0, 300),
      );
    } finally {
      setBusy(false);
    }
  }

  async function importWorldPackage() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const picked = await pickNovelFile();
      if (!picked) return;
      const imported = await importPortableWorldPackageFile(picked.bytes);
      setNotice(`已导入世界包「${imported.title}」r${imported.revision}。包内不含小说原文，已校验并创建独立项目。`);
      await refresh();
      navigation.navigate('ProjectHub', { worldId: imported.worldId, title: imported.title });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function requestDelete(project: ProjectStatusProjection) {
    setDeleteTarget(project);
    setDeletePhase('confirm');
    setDeleteError(null);
    try {
      const active = await findActiveProjectRuns(project.worldId);
      setDeleteBuilding(active.length > 0);
    } catch {
      setDeleteBuilding(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeletePhase(deleteBuilding ? 'stopping' : 'deleting');
    try {
      if (deleteBuilding) {
        await stopAndDeleteProject(deleteTarget.worldId);
      } else {
        await deleteProjectNow(deleteTarget.worldId);
      }
      setDeleteTarget(null);
      setDeleteBuilding(false);
      await refresh();
    } catch (e) {
      setDeletePhase('error');
      setDeleteError(e instanceof Error ? e.message : String(e));
      try {
        const active = await findActiveProjectRuns(deleteTarget.worldId);
        setDeleteBuilding(active.length > 0);
      } catch { /* keep the current mode */ }
    }
  }

  const hasProjects = projects.length > 0;
  // Keep empty-state import entries visible even when an error banner is shown:
  // otherwise a failed read or import leaves the player with no button to act on.
  const empty = projectsLoaded && !hasProjects && !busy;

  return (
    <ScreenShell>
      <Header title="书库" subtitle="藏书架 · 选一本书，走进故事" />
      <ScrollView
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} />}
        style={styles.scroll}
        contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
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
                testID="library-dismiss-error"
                style={{ minHeight: 48 }}
                onPress={() => setError(null)}
              />
            )}
          />
        ) : null}
        {importMessage ? <StatusBanner tone="info" message={importMessage} /> : null}
        {!projectsLoaded && !hasProjects ? <StatusBanner tone="info" message="正在读取项目…" /> : null}

        {pending ? (
          <Card>
            <View style={{ gap: theme.space.sm }}>
              <Text style={[typeStyle(theme, theme.type.choice), { color: theme.onRaised.primary }]}>
                {pending.name}
              </Text>
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                {`将发送到：${profile?.name ?? '已保存的模型'}（${profile?.model ?? ''}）`}
              </Text>
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                用途：把小说整理成可以进入的世界。准备期间会按批向你选的服务发送所需内容，可能计费。
              </Text>
              <Button {...control} block testID="library-start-prepare" label={busy ? '正在准备…' : '开始准备'} onPress={() => void startPrepare()} />
              <Button {...control} block variant="secondary" testID="library-change-file" label="换一本书" onPress={() => setPending(null)} />
              <Text style={[typeStyle(theme, theme.type.note), { color: theme.onRaised.secondary }]}>
                现在还没有发送任何内容。取消不会影响已有项目。
              </Text>
            </View>
          </Card>
        ) : null}

        {!pending && gateOpen && !profile ? (
          <Card>
            <View style={{ gap: theme.space.sm }}>
              <Text style={[typeStyle(theme, theme.type.choice), { color: theme.onRaised.primary }]}>
                {profileError ? '保存的模型配置读不出来，重新设置一次就好。' : '还没连接模型。设置好后，回来选一本书。'}
              </Text>
              {profileError ? (
                <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                  {`原因：${profileError}`}
                </Text>
              ) : null}
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                导入小说需要联网模型：准备故事时会向你选的服务发送所需内容，可能计费。
              </Text>
              <Button
                {...control}
                block
                testID="library-setup-model"
                label="设置模型"
                onPress={() => navigation.navigate('SettingsSection', { section: 'model', origin: 'library' })}
              />
              <Button
                {...control}
                block
                variant="secondary"
                testID="library-play-offline"
                label="先玩离线故事"
                onPress={() => { setGateOpen(false); navigation.navigate('Campaigns'); }}
              />
            </View>
          </Card>
        ) : null}

        {!pending && gateOpen && profile ? (
          <Card>
            <View style={{ gap: theme.space.sm }}>
              <Text style={[typeStyle(theme, theme.type.choice), { color: theme.onRaised.primary }]}>
                已保存配置，可以选择 TXT 了。
              </Text>
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                保存只代表配置已记录，不代表连通性已验证。选书后仍会先告诉你将发送什么。
              </Text>
              <Button {...control} block testID="library-pick-after-setup" label="选择 TXT" onPress={() => { setGateOpen(false); void chooseNovel(); }} />
            </View>
          </Card>
        ) : null}

        {hasProjects && !pending ? (
          <>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder="搜索项目"
              tone="base"
              accessibilityLabel="搜索项目"
            />
            <Button {...control} block variant="secondary" testID="library-import-novel" label="导入小说 TXT" onPress={() => void chooseNovel()} />
            <Text style={note}>需要联网模型；准备故事时会向你选的服务发送所需内容，可能计费。</Text>
            <Button {...control} block variant="secondary" testID="library-import-package" label="导入世界包（不需要模型）" onPress={() => void importWorldPackage()} />
          </>
        ) : null}

        {empty && !pending && !gateOpen ? (
          profile ? (
            <View style={{ gap: theme.space.md }}>
              <EmptyState
                title="还没有项目"
                description="导入一本小说，开始创建可以进入的世界。"
                action={<Button {...control} testID="library-import-novel" label="导入小说 TXT" onPress={() => void chooseNovel()} />}
              />
              <Text style={note}>需要联网模型；准备故事时会向你选的服务发送所需内容，可能计费。</Text>
              <Button {...control} block variant="secondary" testID="library-import-package" label="导入世界包（不需要模型）" onPress={() => void importWorldPackage()} />
            </View>
          ) : (
            <View style={{ gap: theme.space.md }}>
              <EmptyState
                title={profileError ? '保存的模型配置读不出来' : '连接模型后查看已有书目'}
                description={profileError
                  ? '配置读不出来时无法读取书目，这不等于你一本书也没有。'
                  : '没有模型配置时无法读取书目，这不等于你一本书也没有。'}
              />
              <Button
                {...control}
                block
                testID="library-setup-model"
                label="设置模型"
                onPress={() => navigation.navigate('SettingsSection', { section: 'model', origin: 'library' })}
              />
              <Button {...control} block variant="secondary" testID="library-import-package" label="导入世界包（不需要模型）" onPress={() => void importWorldPackage()} />
              <Button {...control} block variant="secondary" testID="library-play-offline" label="先玩离线故事" onPress={() => navigation.navigate('Campaigns')} />
            </View>
          )
        ) : (
          visible.map(project => (
            <ProjectCard
              key={project.worldId}
              project={project}
              onOpenProject={() => openProject(project)}
              onPrimary={() => primaryAction(project)}
              onMenu={() => setMenuTarget(project)}
            />
          ))
        )}
        {hasProjects && visible.length === 0 ? (
          <Text style={[typeStyle(theme, theme.type.caption), { color: theme.text.muted, textAlign: 'center' }]}>
            没有匹配的项目
          </Text>
        ) : null}

        <View style={styles.credit}>
          <Text style={[typeStyle(theme, theme.type.caption), { color: theme.text.muted, textAlign: 'center' }]}>
            作者：ShineHe
          </Text>
          <Text style={[typeStyle(theme, theme.type.caption), { color: theme.text.muted, textAlign: 'center' }]}>
            Shine-TRPG {versionJson.versionName}
          </Text>
        </View>
      </ScrollView>

      <ProjectActionsMenu
        visible={menuTarget !== null}
        title={menuTarget?.title ?? ''}
        onDelete={() => {
          const target = menuTarget;
          setMenuTarget(null);
          if (target) void requestDelete(target);
        }}
        onCancel={() => setMenuTarget(null)}
      />

      <DeleteProjectDialog
        visible={deleteTarget !== null}
        title={deleteTarget?.title ?? ''}
        building={deleteBuilding}
        phase={deletePhase}
        errorMessage={deleteError}
        onCancel={() => {
          if (deletePhase === 'stopping' || deletePhase === 'deleting') return;
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  credit: { alignItems: 'center', gap: 2, paddingTop: 12 },
});

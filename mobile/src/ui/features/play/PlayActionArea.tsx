/**
 * PlayActionArea — the one place an online turn offers something to do.
 *
 * One shared preview slot (`openKey`) covers BOTH guidance steps and contextual
 * choices. While any preview is open, touching any other row only moves the
 * preview; touching the open title only collapses it. Nothing is submitted or
 * started from a row title while comparing previews (plan §4.3).
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, Text, View } from 'react-native';
import type { GuidanceStepView } from '../../../../../src/application/guidance/types';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme/ThemeContext';
import { ChoiceRow, InlinePreview, type PreviewLine } from '../story/ChoiceList';
import { computeFitScrollY } from '../story/ThumbActionDock';
import type { ActionChoice } from './types';

const MAX_LENGTH = 500;

export function filterEncounterOperationalChoices(
  choices: readonly ActionChoice[],
  hasTactics: boolean,
): ActionChoice[] {
  return choices.filter((choice) => {
    if (choice.kind === 'inspect' && choice.target !== 'combatants' && choice.target !== 'scene_encounters') {
      return false;
    }
    if (!hasTactics) return true;
    if (choice.kind === 'attack' || choice.kind === 'rescue' || choice.kind === 'retreat') return false;
    if (choice.kind === 'inspect' && choice.target === 'combatants') return false;
    return true;
  });
}

export function PlayActionArea(props: {
  steps: readonly GuidanceStepView[];
  allSteps: readonly GuidanceStepView[];
  choices: readonly ActionChoice[];
  stale: boolean;
  disabled: boolean;
  busy: boolean;
  encounterActive: boolean;
  /** Current branch state version; previews bind to the version they opened at. */
  stateVersion?: number;
  dock?: React.RefObject<ScrollView | null>;
  tactics?: React.ReactNode;
  onPreview?: (open: boolean) => void;
  keyboardVisible: boolean;
  /** Render inside an outer vertical ScrollView without nested ScrollViews. */
  flow?: boolean;
  /** In flow mode, notifies parent when an expanded preview row finishes layout so it can be nudged into view. */
  onExpandedRowLayout?: (key: string, y: number, height: number) => void;
  intent: string;
  clarifyIntent?: string | null;
  onChangeIntent: (value: string) => void;
  onSubmitIntent: () => void;
  onSubmitStep: (step: GuidanceStepView) => void;
  onChoose: (choice: ActionChoice) => void;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const [openKey, setOpenKey] = useState<string>();
  const [all, showAll] = useState(false);
  const [blockedOpen, showBlocked] = useState(false);
  const [editingLocal, setEditingLocal] = useState(false);
  const editing = props.editing ?? editingLocal;
  const armedAt = React.useRef(0);
  const openedVersion = React.useRef<number | undefined>(undefined);

  const setEditing = (next: boolean): void => {
    setEditingLocal(next);
    props.onEditingChange?.(next);
  };

  const stepsSignature =
    props.steps.map(step => `${step.candidateRef}:${step.availability}`).join('|')
    + '#' + props.allSteps.map(step => step.candidateRef).join(',');

  useEffect(() => {
    props.onPreview?.(!!openKey);
  }, [openKey]);

  useEffect(() => {
    setOpenKey(undefined);
  }, [stepsSignature, props.stateVersion, props.stale]);

  useEffect(() => {
    if (props.disabled || props.busy) setOpenKey(undefined);
  }, [props.disabled, props.busy]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (openKey) {
        setOpenKey(undefined);
        return true;
      }
      if (editing) {
        Keyboard.dismiss();
        setEditing(false);
        return true;
      }
      return false;
    });
    return () => back.remove();
  }, [editing, openKey]);

  const operational = props.choices.filter(
    (choice) =>
      choice.kind !== 'inspect' || choice.target === 'combatants' || choice.target === 'scene_encounters',
  );
  const recommended = props.steps.filter((step) => step.availability === 'available');
  const others = props.allSteps.filter(
    (step) =>
      step.availability === 'available' && !recommended.some((row) => row.candidateRef === step.candidateRef),
  );
  const blocked = props.allSteps.filter((step) => step.availability !== 'available');
  const control = { disabled: props.disabled || props.busy, wrapLabel: true, style: { minHeight: 48 } } as const;
  const note = [typeStyle(theme, theme.type.note), { color: theme.text.secondary }];

  const choiceMarker = (choice: ActionChoice): string | undefined =>
    choice.kind === 'start_encounter'
      ? '开始冲突'
      : choice.kind === 'inspect'
        ? choice.target === 'combatants'
          ? '选目标'
          : '选场景'
        : '先看办法';

  const openPreviewKey = (key: string): void => {
    armedAt.current = Date.now();
    openedVersion.current = props.stateVersion;
    setOpenKey(key);
  };

  const stepConfirmAllowed = (): boolean =>
    Date.now() - armedAt.current >= 260
    && !props.disabled && !props.busy && !props.stale
    && (props.stateVersion === undefined || openedVersion.current === props.stateVersion);

  const stepRow = (step: GuidanceStepView) => {
    const key = `s:${step.candidateRef}`;
    const expanded = openKey === key;
    return (
      <View
        key={step.candidateRef}
        onLayout={({ nativeEvent: { layout } }) => {
          if (openKey !== key) return;
          if (props.flow) {
            props.onExpandedRowLayout?.(key, layout.y, layout.height);
          } else if (viewport.current) {
            const target = computeFitScrollY(layout.y, layout.height, viewport.current, scrollY.current);
            if (target != null) {
              props.dock?.current?.scrollTo({ y: target, animated: false });
            }
          }
        }}
      >
        <ChoiceRow
          testID={`guidance-step-${step.candidateRef}`}
          title={step.title}
          cost={
            step.availability === 'available'
              ? step.tradeoffs || step.firstStepIntent
              : step.blockers?.join('；') || '还需准备'
          }
          mode={step.availability === 'available' ? (props.stale ? 'blocked' : 'preview') : 'blocked'}
          marker={props.stale ? '局面已变化' : '看代价'}
          expanded={expanded}
          disabled={props.disabled || props.busy}
          onPress={() => {
            if (props.disabled || props.busy) return;
            if (openKey === key) setOpenKey(undefined);
            else openPreviewKey(key);
          }}
        >
          <InlinePreview
            lines={
              [
                { text: `将做的事：${step.firstStepIntent}`, tone: 'accent' },
                ...(step.tradeoffs ? [{ text: `代价：${step.tradeoffs}` }] : []),
                ...(step.rationale ? [{ text: `为什么：${step.rationale}` }] : []),
                ...(props.clarifyIntent ? [{ text: `你的原话：${props.clarifyIntent}` }] : []),
              ] as PreviewLine[]
            }
            note={props.clarifyIntent ? '只按这一步执行；收起不会提交。' : undefined}
            confirmLabel={props.clarifyIntent ? '确认按此执行' : '提交这一步'}
            confirmTestID={`guidance-submit-${step.candidateRef}`}
            collapseTestID="guidance-collapse"
            busy={props.disabled || props.busy}
            onCollapse={() => setOpenKey(undefined)}
            onConfirm={() => {
              const ok = stepConfirmAllowed();
              setOpenKey(undefined);
              if (ok) props.onSubmitStep(step);
            }}
          />
        </ChoiceRow>
      </View>
    );
  };

  const choiceRow = (choice: ActionChoice, inEncounter = false) => {
    const key = `c:${choice.id}`;
    const expanded = openKey === key;
    // With nothing open: contextual non-conflict entries may run directly, while
    // entering a conflict always previews first. With ANY preview open, every
    // choice row is in preview-switching mode (§4.3).
    const previewMode = !!openKey || choice.kind === 'start_encounter';
    const row = (
      <ChoiceRow
        key={choice.id}
        testID={`story-choice-${choice.id}`}
        title={choice.label}
        cost={choice.kind === 'start_encounter'
          ? '进入冲突后，这一回合改按冲突规则进行。'
          : choice.kind === 'inspect'
            ? '只打开只读信息，不会推进回合。'
            : ''}
        mode={previewMode ? 'preview' : 'direct'}
        marker={previewMode ? choiceMarker(choice) : (inEncounter ? undefined : choiceMarker(choice))}
        expanded={expanded}
        disabled={props.disabled || props.busy}
        onPress={() => {
          if (props.disabled || props.busy) return;
          if (openKey) {
            if (openKey === key) setOpenKey(undefined);
            else openPreviewKey(key);
            return;
          }
          if (choice.kind === 'start_encounter') {
            openPreviewKey(key);
            return;
          }
          props.onChoose(choice);
        }}
      >
        {expanded ? (
          <InlinePreview
            lines={
              [
                { text: `将做的事：${choice.label}`, tone: 'accent' },
                ...(choice.kind === 'start_encounter'
                  ? [{ text: '进入后按冲突规则结算，可能落骰或改变气血。' }]
                  : choice.kind === 'inspect'
                    ? [{ text: '只查看已有资料，不产生回合提交。' }]
                    : inEncounter
                      ? [{ text: '按当前冲突规则执行。' }]
                      : [{ text: '将提交一次联网行动，可能产生模型费用。' }]),
              ] as PreviewLine[]
            }
            confirmLabel={
              choice.kind === 'start_encounter'
                ? '开始冲突'
                : choice.kind === 'inspect'
                  ? '打开查看'
                  : '确认执行'
            }
            confirmTestID={`choice-confirm-${choice.id}`}
            collapseTestID="choice-collapse"
            busy={props.disabled || props.busy}
            onCollapse={() => setOpenKey(undefined)}
            onConfirm={() => {
              const versionOk = props.stateVersion === undefined || openedVersion.current === props.stateVersion;
              const ok = Date.now() - armedAt.current >= 260
                && versionOk && !props.disabled && !props.busy
                && (choice.kind === 'inspect' || !props.stale);
              setOpenKey(undefined);
              if (ok) props.onChoose(choice);
            }}
          />
        ) : null}
      </ChoiceRow>
    );
    if (!props.flow) return row;
    return (
      <View
        key={choice.id}
        onLayout={({ nativeEvent: { layout } }) => {
          if (openKey === key) {
            props.onExpandedRowLayout?.(key, layout.y, layout.height);
          }
        }}
      >
        {row}
      </View>
    );
  };

  const viewport = React.useRef(0);
  const scrollY = React.useRef(0);

  if (props.encounterActive) {
    const encounterMoves = filterEncounterOperationalChoices(operational, Boolean(props.tactics));
    const body = (
      <>
        {!props.keyboardVisible ? (
          <>
            {props.tactics}
            {encounterMoves.length > 0 ? (
              <>
                <Text style={[typeStyle(theme, theme.type.note), { color: theme.accentOnBase }]}>这一轮你能做的</Text>
                {encounterMoves.map(choice => choiceRow(choice, true))}
              </>
            ) : !props.tactics && !openKey ? (
              <Text style={note}>现在没有可以直接点的操作，写下你的行动。</Text>
            ) : null}
          </>
        ) : null}
        <TextField
          value={props.intent}
          onChangeText={props.onChangeIntent}
          multiline
          minLines={props.keyboardVisible ? 1 : 1}
          maxLength={MAX_LENGTH}
          disabled={props.disabled || props.busy}
          placeholder="写下创意战术…"
          tone="base"
          testID="play-composer"
        />
        <Button
          {...control}
          block
          testID="play-submit"
          label={props.busy ? '进行中…' : '提交行动'}
          onPress={() => {
            setOpenKey(undefined);
            props.onSubmitIntent();
          }}
        />
      </>
    );
    if (props.flow) {
      return <View testID="play-dock" style={{ gap: theme.space.sm, padding: 10 }}>{body}</View>;
    }
    return (
      <ScrollView
        testID="play-dock"
        ref={props.dock}
        keyboardShouldPersistTaps="handled"
        style={{ flexShrink: 1, minHeight: 0 }}
        contentContainerStyle={{ gap: theme.space.sm, padding: 10, paddingBottom: theme.space.md }}
        onContentSizeChange={() => {
          if (props.keyboardVisible) props.dock?.current?.scrollToEnd({ animated: false });
        }}
      >
        {body}
      </ScrollView>
    );
  }

  if (editing) {
    const editorBody = (
      <>
        <Text style={note}>联网推演 · 提交后裁定（调用已选模型，可能产生模型费用）</Text>
        <TextField
          value={props.intent}
          onChangeText={props.onChangeIntent}
          multiline
          minLines={props.keyboardVisible ? 1 : 2}
          maxLength={MAX_LENGTH}
          disabled={props.disabled || props.busy}
          placeholder="你打算怎么做？"
          tone="base"
          hint={
            props.intent.length > MAX_LENGTH - 80 ? `还可输入 ${MAX_LENGTH - props.intent.length} 字` : undefined
          }
          testID="play-composer"
        />
        <View style={{ flexDirection: 'row', gap: theme.space.md }}>
          <Button
            {...control}
            variant="secondary"
            testID="play-composer-cancel"
            label="先不写了"
            onPress={() => {
              Keyboard.dismiss();
              setEditing(false);
            }}
          />
          <Button
            {...control}
            testID="play-submit"
            label={props.busy ? '进行中…' : '提交行动'}
            onPress={() => {
              Keyboard.dismiss();
              setEditing(false);
              props.onSubmitIntent();
            }}
            style={[control.style, { flex: 1 }]}
          />
        </View>
      </>
    );
    if (props.flow) {
      return <View testID="play-dock" style={{ gap: theme.space.sm, padding: 10 }}>{editorBody}</View>;
    }
    return (
      <ScrollView
        testID="play-dock"
        ref={props.dock}
        keyboardShouldPersistTaps="handled"
        style={{ flexShrink: 1, minHeight: 0 }}
        contentContainerStyle={{ gap: theme.space.sm, padding: 10, paddingBottom: theme.space.md }}
        onContentSizeChange={() => {
          if (props.keyboardVisible) props.dock?.current?.scrollToEnd({ animated: false });
        }}
      >
        {editorBody}
      </ScrollView>
    );
  }

  return (
    <View style={{ gap: theme.space.sm, flexShrink: 1, minHeight: 0, padding: 10 }}>
      {props.flow ? (
        <View testID="play-dock" style={{ gap: theme.space.sm }}>
          {props.stale ? <Text style={note}>局面已经变化，下面只是当时的建议，只读。</Text> : null}
          {recommended.map(stepRow)}
          {all ? others.map(stepRow) : null}
          {operational.map(choice => choiceRow(choice))}
          {!recommended.length && !operational.length ? (
            <Text style={note}>眼下没有可以直接点的行动。写下你想做的事，或打开手记看看。</Text>
          ) : null}
          {blocked.length ? (
            <>
              <Button
                {...control}
                block
                variant="secondary"
                selected={blockedOpen}
                testID="guidance-blocked"
                label={blockedOpen ? '收起还缺什么' : `还缺什么 · ${blocked.length}`}
                onPress={() => showBlocked(!blockedOpen)}
              />
              {blockedOpen ? blocked.map(stepRow) : null}
            </>
          ) : null}
        </View>
      ) : (
        <ScrollView
          testID="play-dock"
          ref={props.dock}
          style={{ flexShrink: 1, minHeight: 0 }}
          contentContainerStyle={{ gap: theme.space.sm, paddingBottom: theme.space.xs }}
          onLayout={(e) => {
            viewport.current = e.nativeEvent.layout.height;
          }}
          onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
        >
          {props.stale ? <Text style={note}>局面已经变化，下面只是当时的建议，只读。</Text> : null}
          {recommended.map(stepRow)}
          {all ? others.map(stepRow) : null}
          {operational.map(choice => choiceRow(choice))}
          {!recommended.length && !operational.length ? (
            <Text style={note}>眼下没有可以直接点的行动。写下你想做的事，或打开手记看看。</Text>
          ) : null}

          {blocked.length ? (
            <>
              <Button
                {...control}
                block
                variant="secondary"
                selected={blockedOpen}
                testID="guidance-blocked"
                label={blockedOpen ? '收起还缺什么' : `还缺什么 · ${blocked.length}`}
                onPress={() => showBlocked(!blockedOpen)}
              />
              {blockedOpen ? blocked.map(stepRow) : null}
            </>
          ) : null}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', gap: theme.space.md }}>
        {others.length ? (
          <Button
            {...control}
            variant="secondary"
            selected={all}
            testID="guidance-all"
            label={all ? '收起其他办法' : `更多办法 · ${others.length}`}
            onPress={() => showAll(!all)}
            style={[control.style, { flex: 1 }]}
          />
        ) : null}
        <Button
          {...control}
          variant="secondary"
          testID="play-write"
          label={props.intent ? '改改我的想法' : '自己写'}
          onPress={() => {
            setOpenKey(undefined);
            setEditing(true);
          }}
          style={[control.style, { flex: 1 }]}
        />
      </View>
    </View>
  );
}

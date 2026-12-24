/**
 * PlayActionArea — the one place an online turn offers something to do.
 *
 * Three kinds of entry are deliberately different shapes, because they are not
 * the same promise (mobile-ux §05「长篇游玩与冲突」):
 *   · an action that advances the turn — a diamond, one tap or one inline preview;
 *   · a way to start a conflict — labelled as such, never mixed into story advice;
 *   · anything read-only — not here at all; it lives in 手记.
 *
 * While a conflict is running the area switches source: only this round's legal
 * operations are shown, so story advice can never compete with combat choices.
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, Text, View } from 'react-native';
import type { GuidanceStepView } from '../../../../../src/application/guidance/types';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme/ThemeContext';
import { ChoiceRow, InlinePreview, type PreviewLine } from '../story/ChoiceList';
import type { ActionChoice } from './types';

const MAX_LENGTH = 500;

export function PlayActionArea(props: {
  /** Recommended steps for this decision point. */
  steps: readonly GuidanceStepView[];
  /** Every step the projection exposes, including ones not recommended. */
  allSteps: readonly GuidanceStepView[];
  /** Contextual entries; read-only ones are filtered out here. */
  choices: readonly ActionChoice[];
  stale: boolean;
  disabled: boolean;
  busy: boolean;
  encounterActive: boolean;
  dock?: React.RefObject<ScrollView | null>;
  tactics?: React.ReactNode;
  onPreview?: (open: boolean) => void;
  /** True while the soft keyboard is up: the legal-move list yields to the field. */
  keyboardVisible: boolean;
  intent: string;
  clarifyIntent?: string | null;
  onChangeIntent: (value: string) => void;
  onSubmitIntent: () => void;
  onSubmitStep: (step: GuidanceStepView) => void;
  onChoose: (choice: ActionChoice) => void;
  /** Optional hook so PlayScreen can pin the editor into view while writing. */
  onEditingChange?: (editing: boolean) => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const [open, setOpen] = useState<string>();
  const armed = React.useRef(0);
  useEffect(() => {
    props.onPreview?.(!!open);
  }, [open]);
  const [all, showAll] = useState(false);
  const [blockedOpen, showBlocked] = useState(false);
  const [editing, setEditingState] = useState(false);
  const setEditing = (next: boolean): void => {
    setEditingState(next);
    props.onEditingChange?.(next);
  };
  useEffect(() => {
    setOpen(undefined);
    showAll(false);
    showBlocked(false);
  }, [props.steps]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) {
        setOpen(undefined);
        return true;
      }
      if (editing) {
        setEditing(false);
        return true;
      }
      return false;
    });
    return () => back.remove();
  }, [editing, open]);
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
        : undefined;

  const viewport = React.useRef(0);
  const stepRow = (step: GuidanceStepView) => (
    <View
      key={step.candidateRef}
      onLayout={({ nativeEvent: { layout } }) => {
        if (open === step.candidateRef && viewport.current)
          props.dock?.current?.scrollTo({
            y: Math.max(0, layout.y + layout.height - viewport.current + 16),
            animated: false,
          });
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
        expanded={open === step.candidateRef}
        disabled={props.disabled || props.busy}
        onPress={() => {
          armed.current = Date.now();
          setOpen(open === step.candidateRef ? undefined : step.candidateRef);
        }}
      >
        <InlinePreview
          lines={
            [
              { text: `将做的事：${step.firstStepIntent}`, tone: 'accent' },
              ...(step.rationale ? [{ text: `为什么：${step.rationale}` }] : []),
              ...(props.clarifyIntent ? [{ text: `你的原话：${props.clarifyIntent}` }] : []),
            ] as PreviewLine[]
          }
          note="收起不会提交任何行动。"
          confirmLabel={props.clarifyIntent ? '确认按此执行' : '提交这一步'}
          confirmTestID={`guidance-submit-${step.candidateRef}`}
          collapseTestID="guidance-collapse"
          busy={props.disabled || props.busy}
          onCollapse={() => setOpen(undefined)}
          onConfirm={() => {
            if (Date.now() - armed.current < 260) return;
            setOpen(undefined);
            props.onSubmitStep(step);
          }}
        />
      </ChoiceRow>
    </View>
  );

  if (props.encounterActive) {
    return (
      <ScrollView
        testID="play-dock"
        ref={props.dock}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: theme.space.sm, padding: 10 }}
        onContentSizeChange={() => {
          if (props.keyboardVisible) props.dock?.current?.scrollToEnd({ animated: false });
        }}
      >
        {/* While the keyboard is up the list of legal moves steps aside so the
            field and its submit button stay above the keyboard on short screens. */}
        {!props.keyboardVisible ? (
          <>
            {props.tactics}
            <Text style={[typeStyle(theme, theme.type.note), { color: theme.accentOnBase }]}>这一轮你能做的</Text>
            {operational
              .filter((choice) => !props.tactics || choice.kind === 'act' || choice.kind === 'inspect')
              .map((choice) => (
                <ChoiceRow
                  key={choice.id}
                  testID={`story-choice-${choice.id}`}
                  title={choice.label}
                  cost=""
                  mode="direct"
                  disabled={props.disabled || props.busy}
                  onPress={() => props.onChoose(choice)}
                />
              ))}
            {!operational.length ? <Text style={note}>现在没有可以直接点的操作，写下你的行动。</Text> : null}
          </>
        ) : null}
        <TextField
          value={props.intent}
          onChangeText={props.onChangeIntent}
          multiline
          minLines={1}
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
          onPress={props.onSubmitIntent}
        />
      </ScrollView>
    );
  }

  if (editing) {
    // While writing, the editor is the whole action area: the suggestions step
    // aside and the composer sits immediately above the action row so pinning
    // the bottom of the scroll view keeps BOTH the field and submit button
    // above the keyboard even on 360x640 @2.0 (U04 / R2-3).
    return (
      <ScrollView
        testID="play-dock"
        ref={props.dock}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: theme.space.sm, padding: 10 }}
        onContentSizeChange={() => {
          if (props.keyboardVisible) props.dock?.current?.scrollToEnd({ animated: false });
        }}
      >
        <Text style={note}>联网故事，提交可能产生模型费用。提交后才会裁定结果。</Text>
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
      </ScrollView>
    );
  }

  return (
    <View style={{ gap: theme.space.sm, flexShrink: 1, padding: 10 }}>
      <ScrollView
        testID="play-dock"
        ref={props.dock}
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ gap: theme.space.sm }}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.height;
        }}
      >
        {props.stale ? <Text style={note}>局面已经变化，下面只是当时的建议，只读。</Text> : null}
        {recommended.map(stepRow)}
        {all ? others.map(stepRow) : null}
        {operational.map((choice) => (
          <ChoiceRow
            key={choice.id}
            testID={`story-choice-${choice.id}`}
            title={choice.label}
            cost={choice.kind === 'start_encounter' ? '进入冲突后，这一回合改按冲突规则进行。' : ''}
            mode="direct"
            marker={choiceMarker(choice)}
            disabled={props.disabled || props.busy}
            onPress={() => props.onChoose(choice)}
          />
        ))}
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
            setOpen(undefined);
            setEditing(true);
          }}
          style={[control.style, { flex: 1 }]}
        />
      </View>
    </View>
  );
}

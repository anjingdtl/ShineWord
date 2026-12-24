import {TimelineReview} from './TimelineReview';
import {Ticket,Stamp,ScrollText} from 'lucide-react-native';
/**
 * JournalView — 手记, the one place that holds everything the story screen
 * pushed out of the reading column: who you are, what you carry, what you are
 * trying to do, what you have already done, and who you could go to.
 *
 * Reading here never advances the story. The only thing that leaves this page
 * is a move the player picked, and even then the story screen re-opens it as
 * an inline preview — nothing is ever committed from inside the journal
 * (mobile-ux §03, §04「自己写、看现场、用凭据」).
 */
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { adventureObjects, evidenceIdeas } from '../../../../../src/application/campaign/adventureIdeas';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';
import { Button } from '../../components/Button';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StoryHeader } from './StoryHeader';
import type { Page, Scenes, Step } from './types';

export type JournalTab = 'people' | 'evidence' | 'goal' | 'review' | 'quay';

const TABS: { value: JournalTab; label: string }[] = [
  { value: 'people', label: '人物' },
  { value: 'evidence', label: '凭据' },
  { value: 'goal', label: '目标' },
  { value: 'review', label: '回看' },
  { value: 'quay', label: '渡口' },
];

export function JournalView(props: {
  page: Page;
  tab: JournalTab;
  onTab: (tab: JournalTab) => void;
  onClose: () => void;
  /** One tap drops the single-decision focus and shows the whole committed record. */
  onShowAll: () => void;
  onPickMove: (step: Step, context: string) => void;
  onFork: (version: number) => void;
  canFork: boolean;
  busy: boolean;
  scenes?: Scenes;
  branches?: number[];
  /** A history read is in flight; the review tab shows nothing older than it. */
  loading?: boolean;
  focusVersion?: number;
  onLoadHistory: () => void;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { story, steps } = props.page;
  const [picked, setPicked] = useState<string[]>([]);
  const [where, setWhere] = useState('');
  const objects = useMemo(() => adventureObjects(steps), [steps]);
  const target = objects.find(object => object.name === where);
  const evidence = useMemo(() => evidenceIdeas(story, steps, picked), [story, steps, picked]);
  const note = [typeStyle(t, t.type.note), { color: t.text.secondary }];
  const prose = [typeStyle(t, t.type.story), { color: t.text.primary }];
  const label = [typeStyle(t, t.type.note), { color: t.accentOnBase }];
  const control = { disabled: props.busy, wrapLabel: true, style: { minHeight: 48 } };

  const body = (() => {
    if (props.tab === 'people') {
      return (
        <View style={{ gap: t.space.md }}>
          <Text style={label}>{story.role}</Text>
          {story.identity ? (
            <>
              <Text style={prose}>{story.identity.talent}</Text>
              <Text style={note}>人物属性 · {story.identity.attributes}</Text>
            </>
          ) : (
            <Text style={prose}>这一局没有可查看的人物卡。</Text>
          )}
        </View>
      );
    }
    if (props.tab === 'evidence') {
      if (!story.clues.length) return <Text style={prose}>还没有拿到凭据。继续眼前的对话吧。</Text>;
      return (
        <View style={{ gap: t.space.md }}>
          <Text style={note}>点选凭据，看看能拿它去哪里。可以一起选。看一眼不会花掉机会。</Text>
          <View style={styles.wrap}>
            {story.clues.map((item, index) => {
              const key = item.key;
              if (!key) return <Text key={index} style={prose}>{item.title}：{item.description}</Text>;
              const active = picked.includes(key);
              return (
                <Pressable key={key} testID={`item-${key}`} disabled={props.busy}
                  accessibilityRole="checkbox" accessibilityState={{checked:active}}
                  style={{width:fontScale>=1.6?'100%':'48%',minHeight:72,padding:10,gap:6,
                    borderWidth:active?3:1,borderColor:active?t.accent.primary:t.stage.outline,
                    borderRadius:t.radius.md,backgroundColor:t.bg.raised}}
                  onPress={() => setPicked(active ? picked.filter(k => k !== key) : [...picked, key])}>
                  {React.createElement(/印/.test(item.title)?Stamp:/票|号/.test(item.title)?Ticket:ScrollText,{size:24,color:t.accentText})}
                  <Text style={[typeStyle(t,t.type.choice),{color:t.onRaised.primary}]}>{active?'✓ ':''}{item.title}</Text>
                  <Text style={[typeStyle(t,t.type.note),{color:t.onRaised.secondary}]}>{item.description}</Text>
                </Pressable>
              );
            })}
          </View>

          {picked.length ? (
            <>
              <Text style={note} accessibilityLiveRegion="polite">{evidence.note}</Text>
              {evidence.moves.map(step => (
                <Button
                  {...control}
                  block
                  key={step.candidateRef}
                  testID={`try-${step.methodId}`}
                  variant="secondary"
                  label={`${step.title} · 带回眼前看办法`}
                  onPress={() => props.onPickMove(step, picked.map(k => story.clues.find(c => c.key === k)?.title).filter(Boolean).join(' ＋ '))}
                />
              ))}
            </>
          ) : null}
        </View>
      );
    }
    if (props.tab === 'goal') {
      return (
        <View style={{ gap: t.space.md }}>
          <Text style={label}>{story.end ? '已经落幕' : story.stage}</Text>
          <Text style={prose}>{story.end ? story.end.description : story.objective}</Text>
          {story.remaining != null && !story.end ? (
            <Text style={note}>封簿前还可办 {story.remaining} 件</Text>
          ) : null}
          {story.promise ? <Text style={note}>{story.promise}</Text> : null}
          <Text style={note}>这一局共 {story.total} 次决定，已完成 {props.page.version} 次。</Text>
        </View>
      );
    }
    if (props.tab === 'quay') {
      if (!objects.length) return <Text style={prose}>眼下没有可以直接去找的人或地方。</Text>;
      return (
        <View style={{ gap: t.space.md }}>
          <Text style={note}>眼下，你想找谁、去哪里？选一个地方看能办什么，不会立刻行动。</Text>
          <View style={styles.wrap}>
            {objects.map((object, index) => (
              <Button
                {...control}
                variant="secondary"
                key={object.name}
                testID={`place-${index}`}
                selected={object.name === where}
                label={object.name}
                onPress={() => setWhere(object.name)}
              />
            ))}
          </View>
          {target ? (
            <>
              <Text style={note}>选一个办法看代价，不会立刻行动。</Text>
              {target.moves.map(step => (
                <Button
                  {...control}
                  block
                  key={step.candidateRef}
                  testID={`try-${step.methodId}`}
                  variant="secondary"
                  label={`${step.title} · 看代价`}
                  onPress={() => props.onPickMove(step, where)}
                />
              ))}
            </>
          ) : null}
        </View>
      );
    }
    // 回看
    if (props.loading) {
      return <Text style={note} accessibilityLiveRegion="polite">正在翻开记录…</Text>;
    }
    if (!props.scenes) {
      return (
        <View style={{ gap: t.space.md }}>
          <Text style={note}>翻开已经走过的路。只看不会改变故事。</Text>
          <Button {...control} label="翻开记录" testID="journal-load-history" onPress={props.onLoadHistory} />
        </View>
      );
    }
    const rows = props.focusVersion != null
      ? props.scenes.filter(scene => scene.version === props.focusVersion)
      : props.scenes;
    return (
      <View style={{ gap: t.space.md }}>
        <Text style={note}>另开分支会保留原故事，不会改写已经掷出的骰点。</Text>
        {!!props.focusVersion && (
          <Button {...control} variant="secondary" label="看完整记录" testID="quay-entire" onPress={props.onShowAll} />
        )}
        <TimelineReview rows={rows} focus={props.focusVersion} branches={props.branches} onFork={props.canFork?props.onFork:undefined}/>
        {!rows.length && <Text style={note}>没有找到这一段已完成的经历。</Text>}
      </View>
    );
  })();

  return (
    <View style={[styles.page, { backgroundColor: t.bg.base }]}>
      <StoryHeader
        location="手记"
        onBack={props.onClose}
        onJournal={props.onClose}
        onMore={props.onClose}
        backTestID="quay-back"
        hideActions
      />
      <View style={{ paddingHorizontal: t.space.lg, paddingBottom: t.space.sm }}>
        <SegmentedControl
          options={TABS}
          value={props.tab}
          onChange={props.onTab}
          scrollable
          wrap={false}
          testID="journal-tabs"
        />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: t.space.lg, paddingTop: t.space.sm, gap: t.space.md }}
        keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

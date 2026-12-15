import React, { useState } from 'react';
import { Keyboard, Text, View } from 'react-native';
import { adventureObjects, evidenceIdeas, phraseIdeas } from '../../../../../src/application/campaign/adventureIdeas';
import type { CommittedScene } from '../../../../../src/application/campaign/decisionProjection';
import type { readAdventure } from '../../../adventure';
import { typeStyle } from '../../components/typography';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { useTheme } from '../../theme';
import { Ticket } from './Ticket';

export type Page = Awaited<ReturnType<typeof readAdventure>>;
export type Step = Page['steps'][number];
export type Tool = 'bag' | 'objects' | 'write';
export type Focus = { mode: Tool; key?: string };

export function AdventureDesk({page,focus,draft,setDraft,review,busy}:{
  page: Page; focus: Focus; draft: string; setDraft: (value:string)=>void;
  review: (step:Step, context:string)=>void; busy:boolean;
}) {
  const {theme:t}=useTheme();
  const {story,steps}=page;
  const [selected,select]=useState<string[]>([]);
  const [where,setWhere]=useState('');
  const objects=adventureObjects(steps);
  const target=objects.find(object=>object.name===where);
  const subtitle=[typeStyle(t,t.type.small),{color:t.accentOnBase}];
  const prose=[typeStyle(t,t.type.body),{color:t.text.primary}];
  const control={disabled:busy,wrapLabel:true,style:{minHeight:48}};
  const row={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:t.space.sm};
  const picks=selected.map(key=>story.clues.find(c=>c.key===key)).filter(c=>!!c);
  const context=focus.mode==='write' ? draft.trim() : focus.mode==='bag' ? picks.map(c=>c.title).join(' ＋ ') : where;
  const ideas=focus.mode==='bag' ? evidenceIdeas(story,steps,selected) : focus.mode==='write'
    ? phraseIdeas(story,steps,draft) : {moves:target?.moves ?? [], note:'选一个办法看代价，不会立刻行动。'};
  return <>
    {focus.mode==='write' && <>
      {/* Set the editable hit area itself, not just the padded frame. */}
      <TextField tone="base" testID="quay-words" label="你想怎么做？" accessibilityLabel="你想怎么做"
        inputStyle={{minHeight:48}}
        value={draft} onChangeText={setDraft} placeholder="用自己的话告诉阿苇…" autoCorrect={false}
        maxLength={240} returnKeyType="done" disabled={busy} onSubmitEditing={()=>Keyboard.dismiss()} />
      {!context && <Text style={subtitle}>只在本机找办法。打字和按回车都不会花掉机会。</Text>}
    </>}
    {focus.mode==='bag' && <>
      {story.identity && <Text style={prose}>{story.role} · {story.identity.talent}</Text>}
      {!story.clues.length && <Text style={prose}>还没有拿到凭据。继续眼前的对话吧。</Text>}
      {!!story.clues.length && <Text style={subtitle}>点选凭据，看看能拿它去哪里。可以一起选。</Text>}
      <View style={row}>
        {story.clues.map((item,index)=> {
          const key=item.key;
          if(!key) return <Text key={index} style={prose}>{item.title}：{item.description}</Text>;
          const active=selected.includes(key);
          return <Button {...control} variant="secondary" key={key} testID={`item-${key}`} selected={active}
            label={(active?'✓ ':'')+item.title} onPress={()=>select(active?selected.filter(k=>k!==key):[...selected,key])}/>;
        })}
      </View>
      {picks.map(c=><Text key={c.key} style={prose}>{c.description}</Text>)}
    </>}
    {focus.mode==='objects' && <>
      <Text style={prose}>眼下，你想找谁、去哪里？</Text>
      <View style={row}>
        {objects.map((obj,i)=><Button {...control} variant="secondary" testID={`place-${i}`} key={obj.name}
          selected={obj.name===where} label={obj.name} onPress={()=>setWhere(obj.name)}/>)}
      </View>
    </>}
    {!!context && <>
      <Text style={subtitle} accessibilityLiveRegion="polite">{ideas.note}</Text>
      {ideas.moves.map(step=>{
        const place=focus.mode==='bag' ? adventureObjects([step])[0]?.name : undefined;
        return <Ticket key={step.candidateRef} testID={`try-${step.methodId}`} disabled={busy}
          title={place?`${place} · ${step.title}`:step.title} detail={step.tradeoffs}
          onPress={()=>{Keyboard.dismiss();review(step,context);}}/>;
      })}
    </>}
    {focus.mode==='bag' && story.identity && <Text style={subtitle}>人物属性 · {story.identity.attributes}</Text>}
  </>;
}

export function DiceLine({dice, details}:{dice: NonNullable<CommittedScene['dice']>; details?: boolean}) {
  const {theme:t}=useTheme();
  const verdict={severe_failure:'严重失败',failure:'失败',success:'成功',full_success:'大成功'}[dice.grade];
  return <Text style={[typeStyle(t,t.type.small),{color:t.accentOnBase}]}>
    观察 · {dice.rolls.join('、')}，取最高 {dice.highest} {dice.highest >= dice.difficulty ? '≥' : '＜'} {dice.difficulty} · {verdict}
    {details ? `。掷 ${dice.diceCount} 枚 ${dice.dieSides} 面骰，最高点达到 ${dice.difficulty} 就成功。` : ''}
  </Text>;
}

export function HistoryDesk({scenes,focus,canFork,onFork}:{
  scenes:CommittedScene[];focus?:number;canFork:boolean;onFork:(version:number)=>void;
}){
  const {theme:t}=useTheme();
  const [current,select]=useState(focus);
  const rows=current?scenes.filter(s=>s.version===current):scenes;
  const note=[typeStyle(t,t.type.small),{color:t.accentOnBase}];
  return <>
    <Text style={note}>长按可以复制经历。另开分支会保留原故事，不会改写已经掷出的骰点。</Text>
    {current && <Button wrapLabel variant="secondary" style={{minHeight:48}} testID="quay-entire"
      label="看完整记录" onPress={()=>select(undefined)}/>}
    {rows.map(entry=><View key={entry.version} style={{gap:t.space.sm, marginVertical:t.space.sm}}>
      <Text accessibilityRole="header" style={note}>第 {entry.version} 次决定</Text>
      <Text style={[typeStyle(t,t.type.body),{color:t.text.primary}]} selectable>{entry.text}</Text>
      {entry.dice && <DiceLine dice={entry.dice} details/>}
      {!!entry.changes.length && <Text style={note}>{entry.changes.join(' · ')}</Text>}
      {canFork && <Button block wrapLabel variant="secondary" style={{minHeight:48}} testID={`fork-at-${entry.version}`}
        label={`从第 ${entry.version} 次决定前另开分支`} onPress={()=>onFork(entry.version-1)}/>}
    </View>)}
    {!rows.length && <Text style={note}>没有找到这一段已完成的经历。</Text>}
  </>;
}

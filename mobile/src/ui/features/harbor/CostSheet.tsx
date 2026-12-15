import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MovePreview } from '../../../../../src/application/campaign/decisionProjection';
import { Button } from '../../components/Button';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme';
import { useReadingAnchor } from './useReadingAnchor';

export type Chosen = { move: MovePreview; context?:string };

export function CostSheet({chosen,busy,confirm,cancel}:{
  chosen:Chosen;busy:boolean;confirm:()=>void;cancel:()=>void;
}) {
  const {theme:t}=useTheme();
  const safe=useSafeAreaInsets();
  const {title:heading,read,stop}=useReadingAnchor();
  const {context,move}=chosen;
  const dice=move.check;
  const control={disabled:busy,wrapLabel:true,block:true,style:{minHeight:48}};
  return <Modal visible animationType="none" transparent onRequestClose={()=>{if(!busy)cancel()}}
    onShow={()=>read(true)}>
    <View style={{flex:1,justifyContent:'flex-end',paddingTop:safe.top+t.space.lg}}>
      <View style={{position:'absolute',top:0,right:0,left:0,bottom:0,backgroundColor:t.bg.base,opacity:.86}}/>
      <View accessibilityViewIsModal style={{maxHeight:'100%',backgroundColor:t.bg.raised,borderTopWidth:2,
        borderColor:t.accent.primary,borderTopLeftRadius:t.radius.lg,borderTopRightRadius:t.radius.lg}}>
        <ScrollView onTouchStart={stop} contentContainerStyle={{padding:t.space.lg,paddingBottom:safe.bottom+t.space.md,gap:t.space.md}}>
          <Text ref={heading} accessible accessibilityRole="header"
            style={[typeStyle(t,t.type.title),{color:t.onRaised.primary}]}>{move.step.title}</Text>
          {!!context && <Text style={[typeStyle(t,t.type.small),{color:t.onRaised.secondary}]}>你的想法：{context}</Text>}
          <Text style={[typeStyle(t,t.type.body),{color:t.onRaised.primary}]}>{move.price}</Text>
          {!!dice && <Text style={[typeStyle(t,t.type.body),{color:t.accentText}]}>
            掷 {dice.diceCount} 枚 {dice.dieSides} 面骰，取最高。达到 {dice.difficulty} 点就成功，机会 {Math.round(dice.probability*100)}%。
          </Text>}
          {!!context && <Text style={[typeStyle(t,t.type.small),{color:t.onRaised.secondary}]}>
            只做上面这一件。不同于你的想法，就再改一改。
          </Text>}
          {move.adjudication==='fixed' && <Button {...control} testID="harbor-confirm"
            label={busy?'正在写下决定…':dice?'掷骰，试一试':'就这么做'} onPress={confirm}/>}
          <Button {...control} variant="secondary" testID="harbor-cancel" label="再想想" onPress={cancel}/>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

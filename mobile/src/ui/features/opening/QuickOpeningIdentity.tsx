import React from 'react';
import {Portrait} from '../story/StoryTheater';
import {AVATAR_PRESETS} from '../avatar/avatarRegistry';
import { Text,Pressable,ScrollView,View } from 'react-native';
import type { OpeningWorldSetup } from './openingModel';
import { Button } from '../../components/Button';
import { ChoiceCard } from './ChoiceCard';
import { SectionHeader } from '../../components/SectionHeader';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StatusBanner } from '../../components/StatusBanner';
import { TextField } from '../../components/TextField';
import { useTheme } from '../../theme/ThemeContext';

export function QuickOpeningIdentity(props: {
  avatar:number;selectAvatar:(slot:number)=>void;anchor:string;
  setup: OpeningWorldSetup | null;
  kind: 'original' | 'canon';
  onKindChange: (kind: 'original' | 'canon') => void;
  name: string;
  onNameChange: (name: string) => void;
  canonEntityId: string;
  onSelectCanon: (entityId: string) => void;
  onAdvanced: () => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const canonCharacters = props.setup?.canonCharacters ?? [];
  const canChooseCanon = canonCharacters.length > 0;
  return (
    <View style={{ gap: theme.space.md }}>
      <SectionHeader title="身份卷宗" subtitle={props.anchor} tone="base" />
      {canChooseCanon ? (
        <SegmentedControl
          options={[
            { value: 'original', label: '原创旅人' },
            { value: 'canon', label: '原著人物' },
          ]}
          value={props.kind}
          onChange={props.onKindChange}
          testID="quick-opening-origin"
        />
      ) : (
        <StatusBanner
          tone="info"
          title="从原创旅人开始"
          message="当前开局没有公开且可扮演的原著人物，已按世界现有资料提供原创身份。"
        />
      )}

      {props.kind === 'canon' && canChooseCanon ? (
        <View style={{ gap: theme.space.sm }}>
          <Text style={{color:theme.text.secondary}}>此时此刻已现身的可选人物</Text>
          {canonCharacters.slice(0, 20).map(character => (
            <ChoiceCard
              key={character.entityId}
              title={character.name}
              selected={props.canonEntityId === character.entityId}
              onPress={() => props.onSelectCanon(character.entityId)}
              description={props.anchor}
              testID={`quick-canon-${character.entityId}`}>
              <Portrait name={character.name} size={56}/>
            </ChoiceCard>
          ))}
        </View>
      ) : (
        <View style={{gap:10}}>
        <ScrollView horizontal contentContainerStyle={{gap:9}}>
          {AVATAR_PRESETS.filter(a=>a.theme===theme.id).map((a,i)=><Pressable key={a.id} onPress={()=>props.selectAvatar(i)}
            accessibilityRole="radio" accessibilityState={{selected:props.avatar===i}} accessibilityLabel={a.label}
            testID={'opening-portrait-'+i} style={{padding:5,borderWidth:2,borderColor:props.avatar===i?theme.accentOnBase:theme.bg.base,borderRadius:12}}>
            <Portrait slot={i} name={a.label} size={62}/>
          </Pressable>)}
        </ScrollView>
        <Button variant="chip" label="换下一张肖像" onPress={()=>props.selectAvatar((props.avatar+1)%10)}/>
        <TextField
          label="姓名"
          tone="base"
          value={props.name}
          onChangeText={props.onNameChange}
          placeholder="给这位旅人取个名字"

          maxLength={40}
          returnKeyType="done"
          testID="quick-opening-name"
        /></View>
      )}

      <Button
        label="自定义角色与完整开局（4 步）"
        variant="secondary"
        onPress={props.onAdvanced}
        block
        testID="opening-advanced-wizard"
      />
    </View>
  );
}

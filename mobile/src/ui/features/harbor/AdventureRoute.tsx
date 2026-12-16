import React, { useEffect, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createReadOnlySession } from '../../../runtime';
import type { RootStackParamList } from '../../navigation/types';
import { useAppSession } from '../../state/AppSessionContext';
import { PlayScreen } from '../../screens/PlayScreen';
import { ScreenShell } from '../../components/ScreenShell';
import { StatusBanner } from '../../components/StatusBanner';
import { Button } from '../../components/Button';
import { HarborScreen } from './HarborScreen';

// Route from the locked package before mounting the online controller. A
// route param may select a branch but cannot enable authored execution.
export function AdventureRoute() {
  const route = useRoute<RouteProp<RootStackParamList,'Play'>>().params;
  const at = { campaignId: route.campaignId, branchId: route.branchId };
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile } = useAppSession();
  const [checked, setChecked] = useState<{ branch: string; local: boolean }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    createReadOnlySession().then(s => s.isAuthoredBranch(at.branchId))
      .then(local => { if (active) setChecked({ branch: at.branchId, local }); })
      .catch(() => { if (active) setError('无法读取存档。请返回冒险列表重试。'); });
    return () => { active = false; };
  }, [at.branchId]);
  if (checked?.branch !== at.branchId) return <ScreenShell bottom>
    <StatusBanner tone={error ? 'error' : 'info'} message={error || '正在读档…'} />
    {!!error && <Button wrapLabel style={{minHeight:48}} label="回到冒险" onPress={() => nav.goBack()} />}
  </ScreenShell>;
  if (checked.local) return <HarborScreen key={at.branchId} at={at} forked={route.forked} />;
  if (!profile) return <ScreenShell bottom>
    <StatusBanner tone="info" message="这份是联网战役。选择原来的模型后可继续，已保存的进度不受影响。" />
    <Button wrapLabel style={{minHeight:48}} label="去连接模型" onPress={() => nav.navigate('SettingsSection', { section: 'model', origin: 'play' })} />
    <Button wrapLabel style={{minHeight:48}} label="回到冒险" variant="secondary" onPress={() => nav.goBack()} />
  </ScreenShell>;
  return <PlayScreen />;
}

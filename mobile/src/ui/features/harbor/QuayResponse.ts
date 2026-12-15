import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { recordStartupEvent, readStartupTrace } from '../../../../../src/application/observability/startupTrace';
import type { Page } from './AdventureDesk';

const key='shineword.harbor-feedback.v1';
export async function readResponse() {
  return await AsyncStorage.getItem(key)==='on';
}
export async function setResponse(on:boolean) {
  return AsyncStorage.setItem(key,on?'on':'off');
}
/** Never announce dice until the next committed page is actually readable. */
export function reportPage(page:Page, started:number | undefined, cues:boolean) {
  if(!started){
    const opening=[...readStartupTrace()].reverse().find(e=>e.name==='quay_open');
    recordStartupEvent('quay_ready',{resume:!!opening?.fields.resume,step:page.version,canPlay:page.steps.length>0,
      recovering:page.recoveryOnly});
    return;
  }
  recordStartupEvent('quay_result',{step:page.version,elapsedMs:Math.round(Date.now()-started),
    rolled:!!page.previous?.dice,finished:!!page.story.end});
  if(cues){
    try { NativeModules.ShineWordResponse?.afterDecision(!!page.previous?.dice,
      page.story.total===5 && page.version===3); } catch { /* optional system feedback */ }
  }
}

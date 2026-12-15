import React from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useTheme } from '../../theme';

// Decorative ink on the ticket; actions and status never rely on the art.
export function QuayInk() {
  const {theme:t}=useTheme();
  return <Svg width="100%" height={62} viewBox="0 0 340 62" accessible={false} pointerEvents="none">
    <Circle cx={246} cy={25} r={19} fill={t.accentOnBase} opacity={.82}/>
    <Path fill={t.bg.base} d="M210 31l32-4 45 3-50 1 39 2-62 1z"/>
    <Path fill={t.text.secondary} opacity={.28}
      d="M0 23l44-9 48 12 22-3 21 4 37-12 28 5 21-9 21 8 24-4 38 5 36-9v29H0z"/>
    <Path fill={t.bg.base} d="M0 26l29 4 26-3 53 7 118 3 30-4 48 2 36-12v22H0z"/>
    <Path fill={t.accentOnBase} opacity={.62}
      d="M6 39h317l-263 1zm35 11l82-1-35 2zm173-6l61-2-32 3zm14 4h40l-35 2zm7 4h22l-13 2zm5 5h13l-10 1z"/>
    <Path fill={t.text.primary} d="M0 39h71l-7 4H0zM6 38V17h3v21m26 0V17h3v21M0 18l22-8 24 9zM52 40V25h2v15"/>
    <Path fill={t.text.primary} d="M119 39c22 4 45 3 74-1l-10 8h-48zm12 1q8-22 23-8l3 8zm18-11h21l5 11h-18z"/>
    <Path fill="none" stroke={t.text.primary} strokeWidth={1.4} d="M183 40V17l20 30m-28-26h13"/>
    <Path fill={t.accent.primary} d="M175 24h5v7h-5zM46 24h4v8h-4z"/>
    <G stroke={t.text.secondary} strokeWidth={.7} opacity={.6}>
      <Path d="M35 3l-7 10m20-3-4 7m34-8-9 14m45-17-6 10m28-5-5 8m33-16-7 9m64-9-5 8m71 1-8 12m24-18-5 8m32-8-9 14"/>
    </G>
  </Svg>;
}

export function Portrait({pilot}:{pilot:boolean}) {
  const {theme:t}=useTheme();
  return <Svg width={43} height={45} viewBox="0 0 48 48" accessible={false} pointerEvents="none">
    <Circle cx={24} cy={24} r={22} fill={t.accentText} opacity={.21}/>
    <Path fill={t.onRaised.primary} d={pilot
      ? 'M6 20L24 7l20 14H31l-2 6-3 2 4 3 7 3 4 6-4 3H11l-5-4 4-6 8-4-2-9z'
      : 'M14 17l3-8c5-2 10-2 15 0l1 9-3 8-4 3 6 3 8 4 2 5-6 2H10l-4-3 3-6 11-5-4-3z'}/>
    <Path fill="none" stroke={t.bg.raised} strokeWidth={1.7} d={pilot?'M11 20h28m-21 9 12 14M42 23L29 44':'M15 16h19M16 30l10 8m4-7L19 44'}/>
    <Path fill={t.accentText} d={pilot?'M42 11h2L32 46h-2z':'M30 32h10v11H30zm-16-21h18v2H14z'}/>
  </Svg>;
}

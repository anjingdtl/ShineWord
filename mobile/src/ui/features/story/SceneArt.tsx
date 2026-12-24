/** Local paintings over a theme-aware vector fallback. */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../theme';
import type { ThemeTokens } from '../../theme/tokens';

export type SceneId =
  | 'ticket'
  | 'counter'
  | 'errand'
  | 'depart'
  | 'ending-two'
  | 'ending-alone'
  | 'ending-stay'
  | 'neutral';

const art: Partial<Record<SceneId, number>> = {
  'ticket': require('../../../assets/stage/ticket.webp'),
  'counter': require('../../../assets/stage/counter.webp'),
  'errand': require('../../../assets/stage/errand.webp'),
  'depart': require('../../../assets/stage/depart.webp'),
  'ending-two': require('../../../assets/stage/ending-two.webp'),
  'ending-alone': require('../../../assets/stage/ending-alone.webp'),
  'ending-stay': require('../../../assets/stage/ending-stay.webp'),
};
const atmosphere:Record<string,number>={
  'ink-night': require('../../../assets/stage/ink-night.webp'),
  'ink-market': require('../../../assets/stage/ink-market.webp'),
  'ink-danger': require('../../../assets/stage/ink-danger.webp'),
  'ink-dawn': require('../../../assets/stage/ink-dawn.webp'),
  'fantasy-night': require('../../../assets/stage/fantasy-night.webp'),
  'fantasy-market': require('../../../assets/stage/fantasy-market.webp'),
  'fantasy-danger': require('../../../assets/stage/fantasy-danger.webp'),
  'fantasy-dawn': require('../../../assets/stage/fantasy-dawn.webp'),
  'manga-night': require('../../../assets/stage/manga-night.webp'),
  'manga-market': require('../../../assets/stage/manga-market.webp'),
  'manga-danger': require('../../../assets/stage/manga-danger.webp'),
  'manga-dawn': require('../../../assets/stage/manga-dawn.webp'),
  'scifi-night': require('../../../assets/stage/scifi-night.webp'),
  'scifi-market': require('../../../assets/stage/scifi-market.webp'),
  'scifi-danger': require('../../../assets/stage/scifi-danger.webp'),
  'scifi-dawn': require('../../../assets/stage/scifi-dawn.webp'),
};
const W = 360;
const H = 180;
/** Horizon line shared by every scene so a scene change never moves the water. */
const HORIZON = 112;

function Backdrop({ t, dawn }: { t: ThemeTokens; dawn: boolean }): React.JSX.Element {
  return (
    <>
      <Defs>
        <LinearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.bg.sunken} />
          <Stop offset="1" stopColor={t.bg.base} />
        </LinearGradient>
        <LinearGradient id="scene-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.bg.base} stopOpacity={0} />
          <Stop offset="1" stopColor={t.bg.base} stopOpacity={1} />
        </LinearGradient>
        <LinearGradient id="scene-water" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.bg.overlay} stopOpacity={0.75} />
          <Stop offset="1" stopColor={t.bg.base} stopOpacity={0.95} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#scene-sky)" />
      {dawn ? (
        <>
          <Circle cx={246} cy={HORIZON - 4} r={58} fill={t.accentOnBase} opacity={0.12} />
          <Circle cx={246} cy={HORIZON - 4} r={34} fill={t.accentOnBase} opacity={0.2} />
          <Circle cx={246} cy={HORIZON - 4} r={17} fill={t.accentOnBase} opacity={0.75} />
        </>
      ) : null}
      <Path
        fill={t.text.secondary}
        opacity={dawn ? 0.3 : 0.2}
        d={`M0 ${HORIZON - 12}L38 ${HORIZON - 30}L82 ${HORIZON - 16}L128 ${HORIZON - 38}L176 ${HORIZON - 18}L222 ${HORIZON - 34}L268 ${HORIZON - 20}L314 ${HORIZON - 36}L360 ${HORIZON - 22}V${HORIZON}H0Z`}
      />
      <Rect x={0} y={HORIZON} width={W} height={H - HORIZON} fill="url(#scene-water)" />
    </>
  );
}

function Rain({ t, opacity = 0.32 }: { t: ThemeTokens; opacity?: number }): React.JSX.Element {
  const drops: string[] = [];
  for (let i = 0; i < 34; i += 1) {
    const x = (i * 37) % (W + 30) - 10;
    const y = (i * 53) % 150;
    drops.push(`M${x} ${y}l-5 13`);
  }
  return (
    <G stroke={t.text.secondary} strokeWidth={0.8} opacity={opacity}>
      <Path d={drops.join('')} />
    </G>
  );
}

/** Lamplight: a soft halo plus the lamp itself, so a light source reads at 1x. */
function Glow(props: { x: number; y: number; r: number; color: string }): React.JSX.Element {
  return (
    <>
      <Circle cx={props.x} cy={props.y} r={props.r * 2.4} fill={props.color} opacity={0.12} />
      <Circle cx={props.x} cy={props.y} r={props.r * 1.4} fill={props.color} opacity={0.2} />
      <Circle cx={props.x} cy={props.y} r={props.r} fill={props.color} opacity={0.92} />
    </>
  );
}

function Ferry({ t, x, y, scale = 1 }: { t: ThemeTokens; x: number; y: number; scale?: number }): React.JSX.Element {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Path fill={t.bg.sunken} d="M-34 0h68l-9 12h-50z" />
      <Path fill={t.bg.sunken} d="M-20 -14h34v14h-34z" />
      <Path fill={t.bg.sunken} d="M-26 -20h46l-5 6h-36z" />
      <Path fill={t.text.secondary} opacity={0.45} d="M-20 -14h34v2h-34z" />
      <Glow x={0} y={-24} r={2.6} color={t.accentOnBase} />
      <Path
        fill={t.accentOnBase}
        opacity={0.3}
        d="M-12 16h26l-3 2h-20zm10 6h18l-2 2h-14zm-26 5h14l-2 2h-10z"
      />
    </G>
  );
}

function Pier({ t, y = 138 }: { t: ThemeTokens; y?: number }): React.JSX.Element {
  return (
    <G>
      <Path fill={t.bg.sunken} d={`M0 ${y}h226l-10 10H0z`} />
      {[18, 62, 106, 150, 194].map(x => (
        <Path key={x} fill={t.bg.sunken} d={`M${x} ${y + 8}h6v26h-6z`} />
      ))}
      <Path fill={t.bg.sunken} d={`M0 ${y - 22}h3v22H0zM110 ${y - 22}h3v22h-3zM222 ${y - 22}h3v22h-3z`} />
      <Path fill={t.bg.sunken} d={`M0 ${y - 22}h226v3H0z`} />
    </G>
  );
}

/** A figure seen from behind: a cloak silhouette, no face to misread. */
function Figure({
  t,
  x,
  y,
  h,
  color,
  bag,
}: {
  t: ThemeTokens;
  x: number;
  y: number;
  h: number;
  color: string;
  bag?: boolean;
}): React.JSX.Element {
  const w = h * 0.42;
  return (
    <G>
      <Path
        fill={color}
        d={`M${x - w / 2} ${y}L${x - w * 0.34} ${y - h * 0.72}Q${x} ${y - h * 0.86} ${x + w * 0.34} ${y - h * 0.72}L${x + w / 2} ${y}Z`}
      />
      <Circle cx={x} cy={y - h * 0.88} r={h * 0.11} fill={color} />
      {bag ? (
        <>
          <Path fill={t.text.secondary} opacity={0.85} d={`M${x + w * 0.18} ${y - h * 0.42}h${w * 0.36}v${h * 0.2}h-${w * 0.36}z`} />
          <Path fill={t.bg.sunken} d={`M${x + w * 0.32} ${y - h * 0.36}h${w * 0.08}v${h * 0.09}h-${w * 0.08}z`} />
          <Path fill={t.bg.sunken} d={`M${x + w * 0.26} ${y - h * 0.33}h${w * 0.2}v${h * 0.03}h-${w * 0.2}z`} />
        </>
      ) : null}
    </G>
  );
}

const SCENES: Record<SceneId, (t: ThemeTokens) => React.JSX.Element> = {
  // 票口 — a close view of the palm and the seal, lantern above, ferry behind.
  ticket: t => (
    <G>
      <Path fill={t.bg.sunken} d="M0 0h74l-8 14H0z" />
      <Path fill={t.bg.sunken} d="M18 0h9v140h-9z" />
      <Path fill={t.bg.sunken} d="M104 16h2v18h-2z" />
      <Glow x={105} y={46} r={11} color={t.accent.primary} />
      <Path fill={t.bg.sunken} d="M97 33h16v5H97zM99 58h12v4H99z" />
      <Ferry t={t} x={288} y={HORIZON + 2} scale={0.9} />
      <Path fill={t.text.primary} opacity={0.86} d="M0 118L94 106L98 130L0 148Z" />
      <Path fill={t.text.primary} opacity={0.9} d="M90 102q30-7 54-1q11 4 11 14q0 12-12 17q-26 8-54 2q-9-4-9-16q0-12 10-16z" />
      <Path fill={t.text.primary} opacity={0.9} d="M148 101h40q5 0 5 4t-5 4h-40z" />
      <Path fill={t.text.primary} opacity={0.9} d="M150 110h44q5 0 5 4t-5 4h-44z" />
      <Path fill={t.text.primary} opacity={0.9} d="M148 119h40q5 0 5 4t-5 4h-40z" />
      <Path fill={t.text.primary} opacity={0.9} d="M144 128h32q4 0 4 4t-4 4h-32z" />
      <Path fill={t.text.primary} opacity={0.9} d="M104 99q10-19 24-17q6 5 0 11q-12 6-22 8z" />
      <Rect x={114} y={106} width={17} height={15} rx={2} fill={t.accent.primary} />
      <Rect x={114} y={106} width={17} height={4} rx={2} fill={t.accentOnBase} opacity={0.4} />
    </G>
  ),
  // 票柜 — counter, one candle, the wet ledger and two blank slips.
  counter: t => (
    <G>
      <Path fill={t.bg.sunken} d="M0 128h360v52H0z" />
      <Path fill={t.text.secondary} opacity={0.16} d="M0 128h360v3H0z" />
      <Path fill={t.bg.sunken} d="M206 48h86v80h-86z" />
      <Path fill={t.text.secondary} opacity={0.14} d="M214 56h70v64h-70z" />
      <Path fill={t.bg.sunken} d="M247 56h4v64h-4zM214 86h70v4h-70z" />
      <Glow x={298} y={94} r={4} color={t.accentOnBase} />
      <Path fill={t.accentOnBase} opacity={0.95} d="M298 82q6 9 0 14q-6-5 0-14z" />
      <Path fill={t.text.primary} opacity={0.82} d="M293 98h10v22h-10z" />
      <Path fill={t.bg.sunken} d="M284 120h28v6h-28z" />
      <Path fill={t.text.primary} opacity={0.9} d="M134 106h56l5 24h-66z" />
      <Path fill={t.text.primary} opacity={0.76} d="M194 106h56l5 24h-66z" />
      <Path fill={t.bg.sunken} d="M190 106h4v24h-4z" />
      <Path fill={t.text.secondary} opacity={0.5} d="M140 113h46M138 120h48M200 113h46M202 120h44" />
      <Circle cx={218} cy={119} r={7} fill={t.accent.primary} opacity={0.88} />
      <Path fill={t.text.primary} opacity={0.92} d="M26 108h40l4 22H22z" />
      <Path fill={t.text.primary} opacity={0.7} d="M72 104h40l4 22H68z" />
    </G>
  ),
  // 分头赶路 — the bridge, the fast boat above it, the print shop below.
  errand: t => (
    <G>
      <Path fill={t.bg.sunken} d="M0 62h360v10H0z" />
      <Path fill={t.bg.sunken} d="M0 72h360v6H0zM60 72h10v40H60zM290 72h10v40h-10z" />
      <Path fill={t.bg.sunken} d="M0 72h360v4H0z" />
      <G transform={`translate(232 ${HORIZON - 16})`}>
        <Path fill={t.bg.sunken} d="M-26 0h52l-8 9h-36z" />
        <Path fill={t.bg.sunken} d="M-10 -9h20v9h-20z" />
        <Glow x={0} y={-13} r={2.4} color={t.accentOnBase} />
        <Path fill={t.accentOnBase} opacity={0.28} d="M-40 12h44l-3 2h-38z" />
      </G>
      <Path fill={t.bg.sunken} d="M22 132h86v26H22z" />
      <Path fill={t.bg.sunken} d="M16 132h98l-8-12H24z" />
      <Rect x={40} y={142} width={20} height={13} fill={t.accentOnBase} opacity={0.75} />
      <Path fill={t.bg.sunken} d="M118 138h22v3h-22zM126 141h3v17h-3z" />
    </G>
  ),
  // 离岸 — the gangway and the ferry that is about to leave.
  depart: t => (
    <G>
      <Pier t={t} y={140} />
      <Ferry t={t} x={262} y={HORIZON + 6} scale={1.25} />
      <Path fill={t.text.secondary} opacity={0.22} d="M180 118h180v6H180z" />
      <Path fill={t.bg.sunken} d="M214 136l40-16v6l-40 16z" />
      <Glow x={196} y={116} r={2.2} color={t.accentOnBase} />
      <Path fill={t.bg.sunken} d="M195 118h2v20h-2z" />
    </G>
  ),
  // 尾声 — dawn, and the pier the two of them stand on.
  'ending-two': t => (
    <G>
      <Pier t={t} y={140} />
      <Figure t={t} x={104} y={140} h={62} color={t.bg.sunken} bag />
      <Figure t={t} x={142} y={140} h={46} color={t.accent.primary} />
    </G>
  ),
  'ending-alone': t => (
    <G>
      <Pier t={t} y={140} />
      <Figure t={t} x={116} y={140} h={62} color={t.bg.sunken} bag />
    </G>
  ),
  'ending-stay': t => (
    <G>
      <Pier t={t} y={140} />
      <Ferry t={t} x={286} y={HORIZON + 4} scale={1.05} />
    </G>
  ),
  neutral: t => (
    <G>
      <Pier t={t} y={142} />
      <Ferry t={t} x={272} y={HORIZON + 4} scale={1.1} />
    </G>
  ),
};

export function SceneArt({
  scene,
  mood,
  height = 180,
  testID,
}: {
  mood?: string;
  scene?: SceneId | null;
  height?: number;
  testID?: string;
}): React.JSX.Element | null {
  const { theme: t } = useTheme();
  if (!scene) return null;
  const source=scene==='neutral'?atmosphere[t.id+'-'+(mood??'night')]:art[scene];
  const dawn = scene.startsWith('ending');
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { height, backgroundColor: t.bg.base }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <Backdrop t={t} dawn={dawn} />
        {SCENES[scene](t)}
        {dawn ? null : <Rain t={t} />}
        <Rect x={0} y={H - 56} width={W} height={56} fill="url(#scene-fade)" />
      </Svg>
      {source ? <Image source={source} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill,{width:'100%',height}]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden' },
});

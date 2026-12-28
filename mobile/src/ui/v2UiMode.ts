import { NativeModules } from 'react-native';

export type V2UiMode = 'v2' | 'classic';

/** Only exact 'classic' enables the V1.3.1-style safe fallback; everything else uses V2. */
export function resolveV2UiMode(raw: unknown): V2UiMode {
  return raw === 'classic' ? 'classic' : 'v2';
}

/** Reads the build-time BuildConfig.SHINE_V2_UI_MODE surfaced via native constants. */
export function getBuildV2UiMode(): V2UiMode {
  try {
    return resolveV2UiMode(NativeModules?.ShineWordResponse?.v2UiMode);
  } catch {
    return 'v2';
  }
}

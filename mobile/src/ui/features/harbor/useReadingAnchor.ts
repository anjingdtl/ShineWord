import { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, type Text } from 'react-native';

/** Dialogs have a separate Android window. Focus sent in the same frame as
 * its mount/dismiss can be overwritten by TalkBack restoring the old node.
 * Delay only this announcement (never interaction or outcome rendering).
 * A new user gesture always wins. */
export function useReadingAnchor() {
  const title = useRef<Text>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stop = useCallback(() => {
    if (pending.current !== undefined) clearTimeout(pending.current);
    pending.current = undefined;
  }, []);
  useEffect(() => stop, [stop]);
  const read = useCallback((dialogBoundary = false) => {
    stop();
    const send = () => {
      pending.current = undefined;
      if (title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
    };
    if (dialogBoundary) pending.current = setTimeout(send, 360);
    else send();
  }, [stop]);
  return { title, read, stop };
}

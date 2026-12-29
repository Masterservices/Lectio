import { useEffect, useState } from 'react';

/** Keeps the screen on while the text is moving. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let stopped = false;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request('screen').then(
      (granted) => {
        lock = granted;
        if (stopped) void granted.release();
      },
      () => undefined,
    );
    return () => {
      stopped = true;
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

export function useFullscreen() {
  const [on, setOn] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const change = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  return {
    on,
    available: Boolean(document.fullscreenEnabled),
    toggle: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => undefined);
    },
  };
}

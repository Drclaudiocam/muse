import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

export function useDeviceDock(wakeLockEnabled: boolean) {
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const [isCharging, setIsCharging] = useState(false);

  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    async function requestLock() {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!wakeLockEnabled || !nav.wakeLock) {
        setWakeLockActive(false);
        return;
      }
      try {
        sentinel = await nav.wakeLock.request('screen');
        if (!cancelled) setWakeLockActive(true);
      } catch {
        if (!cancelled) setWakeLockActive(false);
      }
    }

    void requestLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void sentinel?.release();
    };
  }, [wakeLockEnabled]);

  useEffect(() => {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (!nav.getBattery) return;

    let batteryRef: BatteryManagerLike | null = null;
    const sync = () => {
      if (!batteryRef) return;
      setBatteryLevel(Math.round(batteryRef.level * 100));
      setIsCharging(batteryRef.charging);
    };

    void nav.getBattery().then((bat) => {
      batteryRef = bat;
      sync();
      bat.addEventListener('levelchange', sync);
      bat.addEventListener('chargingchange', sync);
    });

    return () => {
      batteryRef?.removeEventListener('levelchange', sync);
      batteryRef?.removeEventListener('chargingchange', sync);
    };
  }, []);

  return { wakeLockActive, batteryLevel, isCharging };
}


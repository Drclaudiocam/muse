import type { DeviceStatus } from '../types';

const DEFAULT_STATUS: DeviceStatus = {
  batteryLevel: -1,
  isCharging: false,
  batteryTempC: 0,
  volumePercent: 50,
  brightnessPercent: -1,
  networkType: navigator.onLine ? 'Online' : 'Offline',
  wifiName: '',
  wifiStrength: 0,
};

export function readDeviceStatus(): DeviceStatus {
  try {
    const raw = window.MuseAndroid?.getDeviceStatus?.();
    if (raw) {
      return { ...DEFAULT_STATUS, ...(JSON.parse(raw) as Partial<DeviceStatus>) };
    }
  } catch {
    // Fallback below
  }
  return {
    ...DEFAULT_STATUS,
    networkType: navigator.onLine ? 'Online' : 'Offline',
  };
}

export function applyDeviceVolume(percent: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  window.MuseAndroid?.setVolumePercent?.(clamped);
}

export function applyDeviceBrightness(percent: number): void {
  if (percent < 0) {
    window.MuseAndroid?.setBrightnessPercent?.(-1);
    return;
  }
  const clamped = Math.max(4, Math.min(100, Math.round(percent)));
  window.MuseAndroid?.setBrightnessPercent?.(clamped);
}

export function playTimerChime(): void {
  window.MuseAndroid?.playTimerChime?.();
}


export type CharmMood = 'idle' | 'listening' | 'thinking' | 'speaking' | 'happy' | 'error';

export interface NoteItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface CharmSettings {
  charmName: string;
  city: string;
  geminiApiKey: string;
  ttsEnabled: boolean;
  nightDim: boolean;
  muted: boolean;
  wakeLockEnabled: boolean;
  wakeWordEnabled: boolean;
}

export interface WeatherInfo {
  temperatureC: number;
  label: string;
  code: number;
  city: string;
}

export interface DeviceStatus {
  batteryLevel: number;
  isCharging: boolean;
  batteryTempC: number;
  volumePercent: number;
  brightnessPercent: number;
  networkType: string;
  wifiName: string;
  wifiStrength: number;
}

export interface DeviceAction {
  setVolumePercent?: number;
  setBrightnessPercent?: number;
  startTimerSeconds?: number;
  cancelTimer?: boolean;
}

export interface AiReply {
  text: string;
  mood?: CharmMood;
  newNote?: string;
  action?: DeviceAction;
}


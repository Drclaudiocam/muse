import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  BatteryHigh,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Gauge,
  Keyboard,
  Microphone,
  MicrophoneSlash,
  Moon,
  NotePencil,
  PaperPlaneRight,
  SlidersHorizontal,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  Timer,
  WifiHigh,
  WifiSlash,
} from '@phosphor-icons/react';
import { CharmAvatar } from './components/CharmAvatar';
import { DeviceDrawer } from './components/DeviceDrawer';
import { NotesDrawer } from './components/NotesDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { useSpeech } from './hooks/useSpeech';
import { useDeviceDock } from './hooks/useWakeLock';
import { askCharmAI } from './services/ai';
import {
  applyDeviceBrightness,
  applyDeviceVolume,
  playTimerChime,
  readDeviceStatus,
} from './services/device';
import { fetchCurrentWeather } from './services/weather';
import type {
  CharmMood,
  CharmSettings,
  DeviceStatus,
  NoteItem,
  WeatherInfo,
} from './types';

const SETTINGS_KEY = 'muse_charm_settings_v1';
const NOTES_KEY = 'muse_charm_notes_v1';

const DEFAULT_SETTINGS: CharmSettings = {
  charmName: 'MUSE CHARM',
  city: '',
  geminiApiKey: '',
  ttsEnabled: true,
  nightDim: false,
  muted: false,
  wakeLockEnabled: true,
  wakeWordEnabled: true,
};

function WeatherIcon({ code }: { code: number }) {
  if (code === 0) return <Sun size={16} className="text-amber-300" weight="fill" />;
  if (code <= 3) return <CloudSun size={16} className="text-amber-200" />;
  if (code === 45 || code === 48) return <CloudFog size={16} className="text-zinc-300" />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain size={16} className="text-sky-300" />;
  }
  if (code >= 95) return <CloudLightning size={16} className="text-amber-400" />;
  return <Cloud size={16} className="text-zinc-300" />;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [settings, setSettings] = useState<CharmSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<CharmSettings>>(SETTINGS_KEY, {}),
  }));
  const [notes, setNotes] = useState<NoteItem[]>(() => loadJson(NOTES_KEY, []));
  const [now, setNow] = useState(() => new Date());
  const [mood, setMood] = useState<CharmMood>('idle');
  const [statusMessage, setStatusMessage] = useState(
    'Diga "Robô" ou toque em Falar para conversar.',
  );
  const [lastUserPrompt, setLastUserPrompt] = useState<string | null>(null);
  const [textMode, setTextMode] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus>(() =>
    readDeviceStatus(),
  );
  const [timerRemainingSec, setTimerRemainingSec] = useState<number | null>(null);

  const { wakeLockActive, batteryLevel, isCharging } = useDeviceDock(
    settings.wakeLockEnabled,
  );

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  }, [notes]);

  const refreshStatus = useCallback(() => {
    setDeviceStatus(readDeviceStatus());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    refreshStatus();
    const interval = window.setInterval(refreshStatus, 10000);
    return () => window.clearInterval(interval);
  }, [refreshStatus]);

  useEffect(() => {
    if (timerRemainingSec === null) return;
    if (timerRemainingSec <= 0) {
      setTimerRemainingSec(null);
      if (!settings.muted) {
        playTimerChime();
      }
      setMood('happy');
      setStatusMessage('Tempo esgotado! Seu timer terminou.');
      return;
    }
    const id = window.setTimeout(() => {
      setTimerRemainingSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [settings.muted, timerRemainingSec]);

  useEffect(() => {
    let active = true;
    const loadWeather = async () => {
      const info = await fetchCurrentWeather(settings.city);
      if (active && info) setWeather(info);
    };
    void loadWeather();
    const interval = window.setInterval(() => void loadWeather(), 15 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [settings.city]);

  const addNote = useCallback((text: string) => {
    const createdAt = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setNotes((prev) => [{ id, text, createdAt }, ...prev]);
  }, []);

  const promptHandlerRef = useRef<(prompt: string) => Promise<void>>(async () => {});
  const boopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    window.MuseAndroid?.setScreenBrightness?.(settings.nightDim ? 0.04 : -1);
  }, [settings.nightDim]);

  useEffect(() => {
    if (settings.muted) {
      window.MuseAndroid?.stopSpeaking?.();
      window.speechSynthesis?.cancel();
    }
  }, [settings.muted]);

  const effectiveWakeWord =
    settings.wakeWordEnabled && !settings.muted && !settings.nightDim;
  const effectiveTts = settings.ttsEnabled && !settings.muted;

  const {
    isListening,
    speechSupported,
    speechError,
    startListening,
    stopListening,
    speak,
  } = useSpeech(
    (transcript) => {
      void promptHandlerRef.current(transcript);
    },
    effectiveWakeWord,
    () => {
      setMood('idle');
      setStatusMessage('Diga "Robô" ou toque em Falar para conversar.');
    },
  );

  const handlePrompt = useCallback(
    async (prompt: string) => {
      const clean = prompt.trim();
      if (!clean) return;

      setLastUserPrompt(clean);
      setMood('thinking');
      setStatusMessage('Pensando...');

      try {
        const reply = await askCharmAI(
          clean,
          settings.geminiApiKey,
          settings.charmName,
          notes,
          (partial) => {
            setMood('speaking');
            setStatusMessage(partial);
          },
        );

        if (reply.newNote) {
          addNote(reply.newNote);
        }

        if (reply.action) {
          if (reply.action.setVolumePercent !== undefined) {
            applyDeviceVolume(reply.action.setVolumePercent);
          }
          if (reply.action.setBrightnessPercent !== undefined) {
            applyDeviceBrightness(reply.action.setBrightnessPercent);
          }
          if (reply.action.startTimerSeconds !== undefined) {
            setTimerRemainingSec(reply.action.startTimerSeconds);
          }
          if (reply.action.cancelTimer) {
            setTimerRemainingSec(null);
          }
          refreshStatus();
        }

        setStatusMessage(reply.text);
        setMood(reply.mood ?? 'speaking');

        speak(reply.text, effectiveTts, () => {
          setMood((current) => (current === 'error' ? 'error' : 'idle'));
        });
      } catch {
        setMood('error');
        setStatusMessage('Ocorreu um erro inesperado ao processar sua mensagem.');
      }
    },
    [addNote, effectiveTts, notes, refreshStatus, settings.charmName, settings.geminiApiKey, speak],
  );

  promptHandlerRef.current = handlePrompt;

  useEffect(() => {
    if (isListening) {
      setMood('listening');
      setStatusMessage('Ouvindo você...');
    }
  }, [isListening]);

  useEffect(() => {
    if (speechError) {
      setMood('error');
      setStatusMessage(speechError);
    }
  }, [speechError]);

  useEffect(() => {
    return () => {
      if (boopTimerRef.current !== null) {
        window.clearTimeout(boopTimerRef.current);
      }
    };
  }, []);

  const handleBoop = () => {
    if (isListening) return;
    if (boopTimerRef.current !== null) {
      window.clearTimeout(boopTimerRef.current);
    }
    setMood('happy');
    setStatusMessage('Oi! Estou pronto na sua mesa.');
    boopTimerRef.current = window.setTimeout(() => {
      boopTimerRef.current = null;
      setMood((current) => (current === 'happy' ? 'idle' : current));
    }, 1400);
  };

  const launchGoogleAssistant = () => {
    if (window.MuseAndroid?.openGoogleAssistant) {
      window.MuseAndroid.openGoogleAssistant();
      return;
    }
    window.location.href =
      'intent:#Intent;action=android.intent.action.VOICE_COMMAND;end';
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textDraft.trim()) return;
    const msg = textDraft;
    setTextDraft('');
    setTextMode(false);
    void handlePrompt(msg);
  };

  const timeString = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const secondsString = now.toLocaleTimeString('pt-BR', { second: '2-digit' }).padStart(2, '0');
  const dateString = now.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });

  if (settings.nightDim) {
    return (
      <main className="relative flex h-[100dvh] w-full flex-col items-center justify-between overflow-hidden bg-[#040505] px-6 py-4 text-zinc-400">
        <header className="flex w-full max-w-4xl items-center justify-between">
          <span className="font-mono text-[10px] tracking-[0.22em] text-zinc-600 uppercase">
            MODO NOTURNO
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, muted: !prev.muted }))
              }
              className={`rounded-xl p-2 ${
                settings.muted
                  ? 'bg-rose-500/15 text-rose-400/80'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar'}
            >
              {settings.muted ? <SpeakerSlash size={18} /> : <SpeakerHigh size={18} />}
            </button>
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, nightDim: false }))
              }
              className="rounded-xl p-2 text-amber-400/70 hover:bg-white/5 hover:text-amber-300"
              aria-label="Sair do modo noturno"
            >
              <Sun size={20} />
            </button>
          </div>
        </header>

        <section className="flex flex-col items-center justify-center text-center">
          <div className="tabular-clock flex items-baseline gap-2">
            <span className="font-mono text-7xl font-bold tracking-tight text-zinc-300/80 sm:text-8xl">
              {timeString}
            </span>
            <span className="font-mono text-2xl font-medium text-emerald-400/45">
              {secondsString}
            </span>
          </div>
          <p className="mt-2 font-mono text-xs tracking-[0.2em] text-zinc-600 uppercase">
            {dateString}
          </p>
          {(isListening || mood === 'thinking' || mood === 'speaking' || mood === 'error') && (
            <p className="mt-4 max-h-16 max-w-xl overflow-y-auto text-sm text-zinc-400/90">
              {statusMessage}
            </p>
          )}
        </section>

        <footer className="pb-1">
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl border px-8 transition-colors ${
              isListening
                ? 'border-sky-400/40 bg-sky-400/20 text-sky-300'
                : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
            }`}
            aria-label={isListening ? 'Parar de ouvir' : 'Falar'}
          >
            {speechSupported ? <Microphone size={20} /> : <MicrophoneSlash size={20} />}
            <span className="font-mono text-xs tracking-wider uppercase">
              {isListening ? 'Ouvindo...' : 'Falar'}
            </span>
          </button>
        </footer>
      </main>
    );
  }

  return (
    <main className="relative flex h-[100dvh] w-full flex-col items-center justify-between overflow-hidden bg-[#0c0d0e] px-5 py-2 text-zinc-100">
      {/* Top Hardware Bezel */}
      <header className="flex w-full max-w-4xl items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${mood === 'error'
                ? 'bg-rose-400'
                : settings.muted
                  ? 'bg-zinc-500'
                  : isListening
                    ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]'
                    : 'bg-emerald-400 shadow-[0_0_8px_#4ade80]'
              }`}
          />
          <span className="font-mono text-xs font-semibold tracking-[0.2em] text-zinc-300 uppercase">
            {settings.charmName}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
          {timerRemainingSec !== null && (
            <button
              type="button"
              onClick={() => setDeviceOpen(true)}
              className="flex items-center gap-1 rounded-md border border-sky-400/30 bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300"
            >
              <Timer size={12} />
              {`${String(Math.floor(timerRemainingSec / 60)).padStart(2, '0')}:${String(
                timerRemainingSec % 60,
              ).padStart(2, '0')}`}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              refreshStatus();
              setDeviceOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/5 px-2 py-1 text-[10px] text-zinc-300 hover:bg-white/10"
            aria-label="Abrir painel do aparelho"
          >
            <Gauge size={14} className="text-sky-400" />
            {deviceStatus.networkType === 'Offline' ? (
              <WifiSlash size={13} className="text-rose-400" />
            ) : (
              <WifiHigh size={13} className="text-emerald-400" />
            )}
            {batteryLevel !== null && (
              <span className="flex items-center gap-0.5">
                {isCharging ? (
                  <BatteryCharging size={14} className="text-emerald-400" />
                ) : (
                  <BatteryHigh size={14} className="text-zinc-400" />
                )}
                {batteryLevel}%
              </span>
            )}
          </button>
          {wakeLockActive && (
            <span className="hidden rounded-md border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] text-emerald-300 sm:inline">
              DOCK
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, muted: !prev.muted }))
            }
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] uppercase transition-colors ${
              settings.muted
                ? 'border border-rose-400/30 bg-rose-500/15 text-rose-300'
                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
            }`}
            aria-label={settings.muted ? 'Desmutar' : 'Mutar'}
          >
            {settings.muted ? <SpeakerSlash size={15} /> : <SpeakerHigh size={15} />}
            <span>{settings.muted ? 'Mudo' : 'Som'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, nightDim: !prev.nightDim }))
            }
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-amber-300"
            aria-label="Ativar modo noturno"
          >
            <Moon size={16} />
          </button>
        </div>
      </header>

      {/* Main Recessed OLED Display (Horizontal 2-Column Dock) */}
      <section className="hardware-bezel oled-grid my-1.5 grid min-h-0 w-full max-w-4xl flex-1 grid-cols-[auto_1fr] items-center gap-5 rounded-[2rem] border border-white/10 bg-[#131617] px-5 py-2.5">
        {/* Left Column: Tamagotchi Charm Avatar */}
        <div className="flex items-center justify-center">
          <CharmAvatar mood={mood} onBoop={handleBoop} />
        </div>

        {/* Right Column: Weather + Clock + Response Panel */}
        <div className="flex h-full min-h-0 min-w-0 flex-col justify-between py-0.5">
          <div className="flex flex-col items-center gap-1 border-b border-white/8 pb-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-400 uppercase">
                {dateString}
              </p>
              {weather ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-[#0b0d0e]/85 px-2.5 py-0.5 font-mono text-[11px] text-zinc-200">
                  <WeatherIcon code={weather.code} />
                  <span className="font-semibold text-zinc-50">{weather.temperatureC}°C</span>
                  <span className="text-zinc-400">· {weather.label}</span>
                  <span className="hidden text-zinc-500 sm:inline">· {weather.city}</span>
                </div>
              ) : (
                <span className="font-mono text-[10px] text-zinc-500">
                  · Clima...
                </span>
              )}
            </div>

            <div className="tabular-clock flex items-baseline gap-1.5">
              <span className="font-mono text-5xl font-bold tracking-tight text-zinc-50">
                {timeString}
              </span>
              <span className="font-mono text-base font-medium text-emerald-400/80">
                {secondsString}
              </span>
            </div>
          </div>

          <div className="mt-2 flex min-h-0 flex-1 flex-col justify-center rounded-2xl border border-white/8 bg-[#0b0d0e]/90 p-3">
            {lastUserPrompt && (
              <p className="mb-1 truncate font-mono text-[11px] text-zinc-500">
                &gt; {lastUserPrompt}
              </p>
            )}
            <p className="max-h-24 overflow-y-auto text-sm leading-relaxed text-zinc-200">
              {statusMessage}
            </p>
          </div>
        </div>
      </section>

      {/* Optional Text Input Bar */}
      {textMode && (
        <form onSubmit={submitText} className="mb-2 flex w-full max-w-4xl gap-2">
          <input
            type="text"
            autoFocus
            value={textDraft}
            onChange={(e) => setTextDraft(e.target.value)}
            placeholder="Digite para o Muse Charm..."
            className="flex-1 rounded-2xl border border-white/15 bg-[#141719] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/60 focus:outline-none"
          />
          <button
            type="submit"
            className="tactile-key flex items-center justify-center rounded-2xl bg-emerald-400 px-5 text-zinc-950"
            aria-label="Enviar mensagem"
          >
            <PaperPlaneRight size={20} weight="bold" />
          </button>
        </form>
      )}

      {/* Tactile Hardware Control Deck */}
      <footer className="grid w-full max-w-4xl shrink-0 grid-cols-5 items-center gap-3">
        <button
          type="button"
          onClick={() => setTextMode((v) => !v)}
          className={`tactile-key flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/8 ${textMode ? 'bg-zinc-800 text-emerald-300' : 'bg-[#171a1c] text-zinc-300'
            }`}
          aria-label="Alternar teclado"
        >
          <Keyboard size={18} />
          <span className="font-mono text-[10px] uppercase">Texto</span>
        </button>

        <button
          type="button"
          onClick={() => setNotesOpen(true)}
          className="tactile-key relative flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/8 bg-[#171a1c] text-zinc-300"
          aria-label="Abrir notas"
        >
          <NotePencil size={18} />
          <span className="font-mono text-[10px] uppercase">Notas</span>
          {notes.length > 0 && (
            <span className="absolute top-2 right-2.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
          )}
        </button>

        {/* Center Big Push-to-Talk Key */}
        <button
          type="button"
          onClick={isListening ? stopListening : startListening}
          className={`tactile-key flex h-12 items-center justify-center gap-2 rounded-2xl border ${isListening
              ? 'border-sky-300/50 bg-sky-400 text-zinc-950'
              : 'border-emerald-400/30 bg-emerald-400 text-zinc-950'
            }`}
          aria-label={isListening ? 'Parar de ouvir' : 'Falar com o Muse Charm'}
        >
          {speechSupported ? (
            <Microphone size={22} weight="bold" />
          ) : (
            <MicrophoneSlash size={22} weight="bold" />
          )}
          <span className="font-mono text-[11px] font-bold uppercase">
            {isListening ? 'Ouvindo' : 'Falar'}
          </span>
        </button>

        <button
          type="button"
          onClick={launchGoogleAssistant}
          className="tactile-key flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/8 bg-[#171a1c] text-zinc-300"
          aria-label="Abrir Google Assistente"
        >
          <Sparkle size={18} />
          <span className="font-mono text-[10px] uppercase">Google</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="tactile-key flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/8 bg-[#171a1c] text-zinc-300"
          aria-label="Abrir configurações"
        >
          <SlidersHorizontal size={18} />
          <span className="font-mono text-[10px] uppercase">Config</span>
        </button>
      </footer>

      <NotesDrawer
        open={notesOpen}
        notes={notes}
        onClose={() => setNotesOpen(false)}
        onAddNote={addNote}
        onDeleteNote={(id) =>
          setNotes((prev) => prev.filter((item) => item.id !== id))
        }
      />

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <DeviceDrawer
        open={deviceOpen}
        status={deviceStatus}
        timerRemainingSec={timerRemainingSec}
        onClose={() => setDeviceOpen(false)}
        onRefresh={refreshStatus}
        onVolumeChange={(pct) => {
          applyDeviceVolume(pct);
          refreshStatus();
        }}
        onBrightnessChange={(pct) => {
          applyDeviceBrightness(pct);
          refreshStatus();
        }}
        onStartTimer={(sec) => setTimerRemainingSec(sec)}
        onCancelTimer={() => setTimerRemainingSec(null)}
      />
    </main>
  );
}


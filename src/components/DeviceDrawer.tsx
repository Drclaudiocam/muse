import {
  BatteryCharging,
  BatteryHigh,
  Gauge,
  SpeakerHigh,
  Sun,
  Timer,
  WifiHigh,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import type { DeviceStatus } from '../types';

interface DeviceDrawerProps {
  open: boolean;
  status: DeviceStatus;
  timerRemainingSec: number | null;
  onClose: () => void;
  onRefresh: () => void;
  onVolumeChange: (percent: number) => void;
  onBrightnessChange: (percent: number) => void;
  onStartTimer: (seconds: number) => void;
  onCancelTimer: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DeviceDrawer({
  open,
  status,
  timerRemainingSec,
  onClose,
  onRefresh,
  onVolumeChange,
  onBrightnessChange,
  onStartTimer,
  onCancelTimer,
}: DeviceDrawerProps) {
  if (!open) return null;

  const brightnessValue = status.brightnessPercent >= 0 ? status.brightnessPercent : 60;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3">
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#141719] p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sky-400">
            <Gauge size={20} weight="bold" />
            <h2 className="font-mono text-sm font-semibold tracking-wider uppercase">
              Controle do Aparelho
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-white/10 px-2.5 py-1 font-mono text-[10px] text-zinc-300 hover:bg-white/5"
            >
              Atualizar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
              aria-label="Fechar painel"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Status Cards */}
        <div className="mb-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-white/8 bg-[#0b0d0e] p-3">
            <div className="flex items-center gap-2 text-emerald-400">
              {status.isCharging ? <BatteryCharging size={18} /> : <BatteryHigh size={18} />}
              <span className="font-mono text-[11px] uppercase">Bateria</span>
            </div>
            <p className="mt-1 font-mono text-lg font-bold text-zinc-100">
              {status.batteryLevel >= 0 ? `${status.batteryLevel}%` : '--'}
            </p>
            <p className="font-mono text-[10px] text-zinc-500">
              {status.isCharging ? 'Carregando' : 'Na bateria'}
              {status.batteryTempC > 0 ? ` · ${status.batteryTempC}°C` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0b0d0e] p-3">
            <div className="flex items-center gap-2 text-sky-400">
              {status.networkType === 'Offline' ? <WifiSlash size={18} /> : <WifiHigh size={18} />}
              <span className="font-mono text-[11px] uppercase">Conexão</span>
            </div>
            <p className="mt-1 truncate font-mono text-lg font-bold text-zinc-100">
              {status.networkType}
            </p>
            <p className="truncate font-mono text-[10px] text-zinc-500">
              {status.networkType === 'Wi-Fi'
                ? `${status.wifiName || 'Rede'} · ${status.wifiStrength}%`
                : status.networkType}
            </p>
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/8 bg-[#0b0d0e] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-xs text-zinc-300">
                <SpeakerHigh size={16} className="text-emerald-400" />
                Volume: {status.volumePercent}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={status.volumePercent}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#0b0d0e] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-xs text-zinc-300">
                <Sun size={16} className="text-amber-300" />
                Brilho:{' '}
                {status.brightnessPercent >= 0 ? `${status.brightnessPercent}%` : 'Automático'}
              </span>
              <button
                type="button"
                onClick={() => onBrightnessChange(-1)}
                className="rounded-lg border border-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:bg-white/5"
              >
                Auto
              </button>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={brightnessValue}
              onChange={(e) => onBrightnessChange(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>

          {/* Quick Timers */}
          <div className="rounded-2xl border border-white/8 bg-[#0b0d0e] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-xs text-zinc-300">
                <Timer size={16} className="text-sky-400" />
                Timer Rápido
              </span>
              {timerRemainingSec !== null && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-sky-300">
                    {formatTimer(timerRemainingSec)}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelTimer}
                    className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-300"
                  >
                    Parar
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '1 min', sec: 60 },
                { label: '5 min', sec: 300 },
                { label: '10 min', sec: 600 },
                { label: '15 min', sec: 900 },
              ].map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => onStartTimer(preset.sec)}
                  className="rounded-xl border border-white/10 bg-[#171a1c] py-1.5 font-mono text-xs text-zinc-200 hover:bg-white/10"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


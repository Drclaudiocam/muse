import { SlidersHorizontal, X } from '@phosphor-icons/react';
import type { CharmSettings } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  settings: CharmSettings;
  onChange: (next: CharmSettings) => void;
  onClose: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  onChange,
  onClose,
}: SettingsDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof CharmSettings>(key: K, value: CharmSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3">
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#141719] p-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-400">
            <SlidersHorizontal size={20} weight="bold" />
            <h2 className="font-mono text-sm font-semibold tracking-wider uppercase">
              Configurações do Charm
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
            aria-label="Fechar configurações"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block font-mono text-xs text-zinc-400">Nome do Charm</span>
            <input
              type="text"
              value={settings.charmName}
              onChange={(e) => update('charmName', e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b0d0e] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-400/60 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-mono text-xs text-zinc-400">
              Cidade para o Clima (vazio = automático)
            </span>
            <input
              type="text"
              value={settings.city}
              onChange={(e) => update('city', e.target.value)}
              placeholder="Ex: São Paulo, Curitiba, Lisboa..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0d0e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-mono text-xs text-zinc-400">
              Chave Gemini API (opcional — salva só neste aparelho)
            </span>
            <input
              type="password"
              value={settings.geminiApiKey}
              onChange={(e) => update('geminiApiKey', e.target.value)}
              placeholder="AIza..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0d0e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/60 focus:outline-none"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0e1012] px-3.5 py-2.5">
              <span className="text-sm text-zinc-200">Chamar por voz (&quot;Robô&quot; offline)</span>
              <input
                type="checkbox"
                checked={settings.wakeWordEnabled}
                onChange={(e) => update('wakeWordEnabled', e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0e1012] px-3.5 py-2.5">
              <span className="text-sm text-zinc-200">Resposta falada (TTS pt-BR)</span>
              <input
                type="checkbox"
                checked={settings.ttsEnabled}
                onChange={(e) => update('ttsEnabled', e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0e1012] px-3.5 py-2.5">
              <span className="text-sm text-zinc-200">Manter tela acordada (Wake Lock)</span>
              <input
                type="checkbox"
                checked={settings.wakeLockEnabled}
                onChange={(e) => update('wakeLockEnabled', e.target.checked)}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0e1012] px-3.5 py-2.5">
              <span className="text-sm text-zinc-200">Modo Noturno (reduzir brilho)</span>
              <input
                type="checkbox"
                checked={settings.nightDim}
                onChange={(e) => update('nightDim', e.target.checked)}
                className="h-4 w-4 accent-amber-400"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}


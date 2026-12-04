import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { CharmMood } from '../types';

interface CharmAvatarProps {
  mood: CharmMood;
  onBoop: () => void;
}

const MOOD_GLOW: Record<CharmMood, string> = {
  idle: 'rgba(74, 222, 128, 0.22)',
  listening: 'rgba(56, 189, 248, 0.35)',
  thinking: 'rgba(245, 158, 11, 0.32)',
  speaking: 'rgba(74, 222, 128, 0.38)',
  happy: 'rgba(163, 230, 53, 0.38)',
  error: 'rgba(248, 113, 113, 0.32)',
};

const MOOD_ACCENT: Record<CharmMood, string> = {
  idle: 'bg-emerald-400',
  listening: 'bg-sky-400',
  thinking: 'bg-amber-400',
  speaking: 'bg-emerald-300',
  happy: 'bg-lime-300',
  error: 'bg-rose-400',
};

const MOOD_LABEL: Record<CharmMood, string> = {
  idle: 'PRONTO',
  listening: 'OUVINDO',
  thinking: 'PENSANDO',
  speaking: 'FALANDO',
  happy: 'FELIZ',
  error: 'ATENÇÃO',
};

export function CharmAvatar({ mood, onBoop }: CharmAvatarProps) {
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 140);
    }, 3800);
    return () => window.clearInterval(interval);
  }, []);

  const eyeColor = MOOD_ACCENT[mood];
  const eyeScaleY = blink ? 0.12 : mood === 'happy' ? 0.45 : 1;

  return (
    <button
      type="button"
      onClick={onBoop}
      aria-label="Interagir com o avatar Muse Charm"
      className="group relative flex flex-col items-center justify-center rounded-3xl px-8 py-6 focus:outline-none"
    >
      <motion.div
        animate={{
          boxShadow: `0 0 48px ${MOOD_GLOW[mood]}`,
          y: mood === 'idle' ? [0, -4, 0] : mood === 'listening' ? [0, -2, 0] : 0,
        }}
        transition={{
          y: { repeat: Infinity, duration: mood === 'listening' ? 0.9 : 3.2, ease: 'easeInOut' },
          boxShadow: { duration: 0.35 },
        }}
        whileTap={{ scale: 0.94 }}
        className="relative flex h-36 w-44 flex-col items-center justify-center rounded-[2rem] border border-white/10 bg-[#0b0d0e] p-5"
      >
        {/* Corner hardware screws */}
        <span className="absolute top-2.5 left-2.5 h-1.5 w-1.5 rounded-full bg-white/10" />
        <span className="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full bg-white/10" />
        <span className="absolute bottom-2.5 left-2.5 h-1.5 w-1.5 rounded-full bg-white/10" />
        <span className="absolute right-2.5 bottom-2.5 h-1.5 w-1.5 rounded-full bg-white/10" />

        {/* Eyes */}
        <div className="flex items-center gap-8">
          <motion.div
            animate={{
              scaleY: eyeScaleY,
              x: mood === 'thinking' ? [-3, 3, -3] : 0,
            }}
            transition={{
              scaleY: { duration: 0.1 },
              x: { repeat: mood === 'thinking' ? Infinity : 0, duration: 1.1 },
            }}
            className={`h-7 w-4 rounded-full ${eyeColor} shadow-[0_0_14px_currentColor]`}
          />
          <motion.div
            animate={{
              scaleY: eyeScaleY,
              x: mood === 'thinking' ? [-3, 3, -3] : 0,
            }}
            transition={{
              scaleY: { duration: 0.1 },
              x: { repeat: mood === 'thinking' ? Infinity : 0, duration: 1.1 },
            }}
            className={`h-7 w-4 rounded-full ${eyeColor} shadow-[0_0_14px_currentColor]`}
          />
        </div>

        {/* Mouth / Audio Bars */}
        <div className="mt-5 flex h-5 items-center justify-center gap-1.5">
          {mood === 'listening' || mood === 'speaking' ? (
            [0.6, 1, 0.75, 0.95, 0.55].map((heightRatio, idx) => (
              <motion.span
                key={idx}
                animate={{
                  scaleY: [0.35, heightRatio, 0.4],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 0.45 + idx * 0.08,
                  ease: 'easeInOut',
                }}
                className={`h-5 w-1.5 rounded-full ${eyeColor}`}
              />
            ))
          ) : mood === 'thinking' ? (
            [0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                animate={{ opacity: [0.25, 1, 0.25] }}
                transition={{ repeat: Infinity, duration: 0.9, delay: dot * 0.2 }}
                className={`h-2 w-2 rounded-full ${eyeColor}`}
              />
            ))
          ) : mood === 'happy' ? (
            <div className="h-3 w-8 rounded-b-full border-b-4 border-lime-300" />
          ) : mood === 'error' ? (
            <div className="h-1 w-7 rounded-full bg-rose-400" />
          ) : (
            <div className="h-1.5 w-6 rounded-full bg-emerald-400/75" />
          )}
        </div>
      </motion.div>

      <span className="mt-3 font-mono text-[11px] tracking-[0.24em] text-zinc-400 uppercase">
        {MOOD_LABEL[mood]}
      </span>
    </button>
  );
}


import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechConstructor = new () => SpeechRecognitionLike;

interface MuseAndroidBridge {
  setWakeWordEnabled?: (enabled: boolean) => void;
  startVoiceRecognition?: () => void;
  openGoogleAssistant?: () => void;
  speak?: (text: string) => void;
  stopSpeaking?: () => void;
  setScreenBrightness?: (brightness: number) => void;
  setBrightnessPercent?: (percent: number) => void;
  setVolumePercent?: (percent: number) => void;
  playTimerChime?: () => void;
  getDeviceStatus?: () => string;
}

declare global {
  interface Window {
    MuseAndroid?: MuseAndroidBridge;
    __onMuseVoiceResult?: (text: string) => void;
    __onMuseVoiceError?: (message: string) => void;
    __onMuseWakeWord?: () => void;
    __onMuseWakeTimeout?: () => void;
    __onMuseWakeReady?: (ready: boolean) => void;
    __onMuseSpeakDone?: () => void;
  }
}

function getSpeechConstructor(): SpeechConstructor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechConstructor;
    webkitSpeechRecognition?: SpeechConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech(
  onTranscript: (text: string) => void,
  wakeWordEnabled: boolean,
  onWakeTimeout?: () => void,
) {
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onWakeTimeoutRef = useRef(onWakeTimeout);
  const speakDoneRef = useRef<(() => void) | undefined>(undefined);
  onTranscriptRef.current = onTranscript;
  onWakeTimeoutRef.current = onWakeTimeout;

  const hasNativeBridge = Boolean(window.MuseAndroid?.startVoiceRecognition);
  const speechSupported = hasNativeBridge || Boolean(getSpeechConstructor());

  useEffect(() => {
    window.__onMuseVoiceResult = (text: string) => {
      setIsListening(false);
      if (text?.trim()) {
        onTranscriptRef.current(text.trim());
      }
    };
    window.__onMuseVoiceError = (message: string) => {
      setIsListening(false);
      setSpeechError(message || 'Não foi possível capturar a fala.');
    };
    window.__onMuseWakeWord = () => {
      setSpeechError(null);
      setIsListening(true);
    };
    window.__onMuseWakeTimeout = () => {
      setIsListening(false);
      onWakeTimeoutRef.current?.();
    };
    window.__onMuseSpeakDone = () => {
      speakDoneRef.current?.();
      speakDoneRef.current = undefined;
    };

    return () => {
      delete window.__onMuseVoiceResult;
      delete window.__onMuseVoiceError;
      delete window.__onMuseWakeWord;
      delete window.__onMuseWakeTimeout;
      delete window.__onMuseSpeakDone;
    };
  }, []);

  useEffect(() => {
    window.MuseAndroid?.setWakeWordEnabled?.(wakeWordEnabled);
  }, [wakeWordEnabled]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);

    if (window.MuseAndroid?.startVoiceRecognition) {
      setIsListening(true);
      window.MuseAndroid.startVoiceRecognition();
      return;
    }

    const Recognition = getSpeechConstructor();
    if (!Recognition) {
      setSpeechError('Reconhecimento de voz não disponível neste ambiente.');
      return;
    }

    try {
      window.speechSynthesis?.cancel();
      const rec = new Recognition();
      rec.lang = 'pt-BR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onTranscriptRef.current(transcript);
        }
      };

      rec.onerror = (ev) => {
        setSpeechError(
          ev.error === 'not-allowed'
            ? 'Permissão de microfone negada.'
            : `Erro de voz: ${ev.error}`,
        );
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setSpeechError('Não foi possível iniciar o microfone.');
      setIsListening(false);
    }
  }, []);

  const speak = useCallback((text: string, enabled: boolean, onDone?: () => void) => {
    if (!enabled) {
      onDone?.();
      return;
    }

    if (window.MuseAndroid?.speak) {
      speakDoneRef.current = onDone;
      window.MuseAndroid.speak(text);
      return;
    }

    if (!('speechSynthesis' in window)) {
      onDone?.();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.04;
    utterance.pitch = 1.05;
    utterance.onend = () => onDone?.();
    utterance.onerror = () => onDone?.();
    window.speechSynthesis.speak(utterance);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
      window.MuseAndroid?.stopSpeaking?.();
    };
  }, []);

  return {
    isListening,
    speechSupported,
    speechError,
    startListening,
    stopListening,
    speak,
  };
}

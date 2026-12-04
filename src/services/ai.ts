import { readDeviceStatus } from './device';
import type { AiReply, NoteItem } from '../types';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'models/gemini-2.5-flash';
const MODEL_CACHE_KEY = 'muse_charm_model_cache_v1';
const REQUEST_TIMEOUT_MS = 12000;

interface GeminiModelInfo {
  name?: string;
  supportedGenerationMethods?: string[];
}

function getCachedModel(apiKey: string): string | null {
  try {
    const raw = localStorage.getItem(MODEL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[apiKey] ?? null;
  } catch {
    return null;
  }
}

function setCachedModel(apiKey: string, modelName: string): void {
  try {
    const raw = localStorage.getItem(MODEL_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[apiKey] = modelName;
    localStorage.setItem(MODEL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeAscii(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function handleLocalCommand(prompt: string, notes: NoteItem[]): AiReply | null {
  const normalized = normalizeAscii(prompt);

  if (/\b(que horas|horario|agora sao)\b/.test(normalized)) {
    const now = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { text: `Agora são ${now}.`, mood: 'speaking' };
  }

  if (/\b(que dia|data de hoje|hoje e)\b/.test(normalized)) {
    const today = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return { text: `Hoje é ${today}.`, mood: 'speaking' };
  }

  const noteMatch = prompt.match(/^(?:anota(?:r)?|lembrete|nota)\s*:?\s+(.+)/i);
  if (noteMatch?.[1]) {
    const content = noteMatch[1].trim();
    return {
      text: `Anotado: "${content}".`,
      mood: 'happy',
      newNote: content,
    };
  }

  if (/\b(minhas notas|ler notas|o que eu anotei)\b/.test(normalized)) {
    if (notes.length === 0) {
      return { text: 'Você ainda não tem notas salvas.', mood: 'speaking' };
    }
    const latest = notes
      .slice(0, 3)
      .map((n, i) => `${i + 1}. ${n.text}`)
      .join(' ');
    return { text: `Suas últimas notas: ${latest}`, mood: 'speaking' };
  }

  if (/^(oi|ola|bom dia|boa tarde|boa noite|tudo bem)[!?. ]*$/.test(normalized)) {
    return {
      text: 'Oi! Estou de olho por aqui na sua mesa. Como posso ajudar?',
      mood: 'happy',
    };
  }

  // Device status: Battery
  if (/\b(bateria|carregando|carga)\b/.test(normalized)) {
    const st = readDeviceStatus();
    if (st.batteryLevel < 0) {
      return { text: 'Não consegui ler o nível da bateria agora.', mood: 'speaking' };
    }
    const chargeText = st.isCharging ? 'e está carregando' : 'fora do carregador';
    const tempText = st.batteryTempC > 0 ? `, temperatura em ${st.batteryTempC} graus` : '';
    return {
      text: `A bateria está em ${st.batteryLevel}% ${chargeText}${tempText}.`,
      mood: 'speaking',
    };
  }

  // Device status: Internet / Wi-Fi / Signal
  if (/\b(internet|wi-fi|wifi|sinal|conexao|rede)\b/.test(normalized)) {
    const st = readDeviceStatus();
    if (st.networkType === 'Offline') {
      return { text: 'O aparelho está offline no momento.', mood: 'error' };
    }
    if (st.networkType === 'Wi-Fi') {
      const ssid = st.wifiName ? ` na rede ${st.wifiName}` : '';
      return {
        text: `Conectado via Wi-Fi${ssid} com sinal em ${st.wifiStrength}%.`,
        mood: 'speaking',
      };
    }
    return { text: `Conectado via ${st.networkType}.`, mood: 'speaking' };
  }

  // General phone status
  if (/\b(status|diagnostico|sistema)\b/.test(normalized)) {
    const st = readDeviceStatus();
    const bat = st.batteryLevel >= 0 ? `Bateria ${st.batteryLevel}%` : 'Bateria indisponível';
    const net =
      st.networkType === 'Wi-Fi'
        ? `Wi-Fi ${st.wifiStrength}%`
        : st.networkType;
    const bright =
      st.brightnessPercent >= 0 ? `brilho ${st.brightnessPercent}%` : 'brilho automático';
    return {
      text: `${bat}, ${net}, volume em ${st.volumePercent}% e ${bright}.`,
      mood: 'speaking',
    };
  }

  // Volume control
  if (/\bvolume\b/.test(normalized)) {
    const st = readDeviceStatus();
    const numMatch = normalized.match(/(\d{1,3})/);
    if (numMatch?.[1]) {
      const target = Math.max(0, Math.min(100, Number(numMatch[1])));
      return {
        text: `Volume ajustado para ${target}%.`,
        mood: 'happy',
        action: { setVolumePercent: target },
      };
    }
    if (/\b(aumentar|subir|alto|maximo)\b/.test(normalized)) {
      const target = /\bmaximo\b/.test(normalized) ? 100 : Math.min(100, st.volumePercent + 20);
      return {
        text: `Volume em ${target}%.`,
        mood: 'happy',
        action: { setVolumePercent: target },
      };
    }
    if (/\b(diminuir|abaixar|baixar|minimo)\b/.test(normalized)) {
      const target = /\bminimo\b/.test(normalized) ? 10 : Math.max(0, st.volumePercent - 20);
      return {
        text: `Volume em ${target}%.`,
        mood: 'happy',
        action: { setVolumePercent: target },
      };
    }
    return { text: `O volume atual está em ${st.volumePercent}%.`, mood: 'speaking' };
  }

  // Brightness control
  if (/\bbrilho\b/.test(normalized)) {
    const st = readDeviceStatus();
    if (/\b(automatico|padrao|normal)\b/.test(normalized)) {
      return {
        text: 'Brilho voltou para o modo automático.',
        mood: 'happy',
        action: { setBrightnessPercent: -1 },
      };
    }
    const numMatch = normalized.match(/(\d{1,3})/);
    if (numMatch?.[1]) {
      const target = Math.max(5, Math.min(100, Number(numMatch[1])));
      return {
        text: `Brilho ajustado para ${target}%.`,
        mood: 'happy',
        action: { setBrightnessPercent: target },
      };
    }
    if (/\b(aumentar|subir|alto|maximo)\b/.test(normalized)) {
      const current = st.brightnessPercent >= 0 ? st.brightnessPercent : 50;
      const target = /\bmaximo\b/.test(normalized) ? 100 : Math.min(100, current + 25);
      return {
        text: `Brilho em ${target}%.`,
        mood: 'happy',
        action: { setBrightnessPercent: target },
      };
    }
    if (/\b(diminuir|abaixar|baixar|minimo)\b/.test(normalized)) {
      const current = st.brightnessPercent >= 0 ? st.brightnessPercent : 50;
      const target = /\bminimo\b/.test(normalized) ? 10 : Math.max(10, current - 25);
      return {
        text: `Brilho em ${target}%.`,
        mood: 'happy',
        action: { setBrightnessPercent: target },
      };
    }
    return {
      text:
        st.brightnessPercent >= 0
          ? `Brilho atual em ${st.brightnessPercent}%.`
          : 'O brilho está no modo automático.',
      mood: 'speaking',
    };
  }

  // Timer / Alarm
  if (/\b(cancelar|parar)\s+(?:o\s+)?(timer|alarme|cronometro)\b/.test(normalized)) {
    return {
      text: 'Timer cancelado.',
      mood: 'speaking',
      action: { cancelTimer: true },
    };
  }

  const timerMatch = normalized.match(
    /(?:timer|alarme|cronometro|despertador)\s+(?:de|para|em)?\s*(\d+)\s*(segundo|segundos|minuto|minutos|hora|horas)/,
  );
  if (timerMatch?.[1] && timerMatch[2]) {
    const qty = Number(timerMatch[1]);
    const unit = timerMatch[2];
    const seconds = unit.startsWith('hora')
      ? qty * 3600
      : unit.startsWith('minuto')
        ? qty * 60
        : qty;
    if (seconds > 0) {
      return {
        text: `Timer iniciado para ${qty} ${unit}.`,
        mood: 'happy',
        action: { startTimerSeconds: seconds },
      };
    }
  }

  return null;
}

async function resolveFastModel(apiKey: string): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      `${GEMINI_BASE}/models?key=${encodeURIComponent(apiKey)}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: GeminiModelInfo[] };
    const candidates = (data.models ?? []).filter(
      (m) =>
        m.name &&
        m.supportedGenerationMethods?.includes('generateContent') &&
        !m.name.includes('embedding') &&
        !m.name.includes('imagen') &&
        !m.name.includes('veo') &&
        !m.name.includes('tts') &&
        !m.name.includes('image'),
    );

    const preferred =
      candidates.find((m) => /gemini-.*flash-lite/.test(m.name!)) ??
      candidates.find((m) => /gemini-.*flash/.test(m.name!)) ??
      candidates.find((m) => /gemini-/.test(m.name!)) ??
      candidates[0];

    if (preferred?.name) {
      setCachedModel(apiKey, preferred.name);
      return preferred.name;
    }
    return null;
  } catch {
    return null;
  }
}

function buildRequestBody(prompt: string, systemInstruction: string, disableThinking: boolean) {
  const generationConfig: Record<string, unknown> = {
    temperature: 0.7,
    maxOutputTokens: 140,
  };
  if (disableThinking) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }
  return JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig,
  });
}

async function callGeminiStream(
  modelName: string,
  apiKey: string,
  prompt: string,
  systemInstruction: string,
  disableThinking = true,
): Promise<Response> {
  const normalized = modelName.startsWith('models/') ? modelName : `models/${modelName}`;
  return fetchWithTimeout(
    `${GEMINI_BASE}/${normalized}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: buildRequestBody(prompt, systemInstruction, disableThinking),
    },
  );
}

async function readSseText(
  response: Response,
  onPartialText?: (accumulated: string) => void,
): Promise<string> {
  if (!response.body) {
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(jsonStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const delta = chunk.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (delta) {
          fullText += delta;
          onPartialText?.(fullText);
        }
      } catch {
        // Ignore partial SSE JSON chunks
      }
    }
  }

  return fullText.trim();
}

async function sendWithThinkingFallback(
  modelName: string,
  apiKey: string,
  prompt: string,
  systemInstruction: string,
): Promise<Response> {
  const response = await callGeminiStream(modelName, apiKey, prompt, systemInstruction, true);
  if (response.status === 400) {
    return callGeminiStream(modelName, apiKey, prompt, systemInstruction, false);
  }
  return response;
}

export async function askCharmAI(
  prompt: string,
  apiKey: string,
  charmName: string,
  notes: NoteItem[],
  onPartialText?: (accumulated: string) => void,
): Promise<AiReply> {
  const local = handleLocalCommand(prompt, notes);
  if (local) return local;

  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return {
      text: 'Modo local ativo. Diga "anotar..." ou "que horas são", ou adicione uma chave Gemini nas Configurações para conversar livremente.',
      mood: 'speaking',
    };
  }

  const systemInstruction = `Você é ${charmName}, um companheiro de IA de mesa estilo Muse Charm rodando em um celular Android dedicado. Responda em português do Brasil, de forma curta, simpática e natural para leitura em voz alta (máximo 2 frases). Data atual: ${new Date().toLocaleString('pt-BR')}.`;

  try {
    let model = getCachedModel(trimmedKey) ?? DEFAULT_MODEL;
    let response = await sendWithThinkingFallback(model, trimmedKey, prompt, systemInstruction);

    if (response.status === 404) {
      const discovered = await resolveFastModel(trimmedKey);
      if (discovered && discovered !== model) {
        model = discovered;
        response = await sendWithThinkingFallback(model, trimmedKey, prompt, systemInstruction);
      }
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as { error?: { message?: string } };
        detail = errJson.error?.message ? ` — ${errJson.error.message}` : '';
      } catch {
        detail = '';
      }
      return {
        text: `Erro na API (${response.status})${detail}`,
        mood: 'error',
      };
    }

    setCachedModel(trimmedKey, model);
    const replyText =
      (await readSseText(response, onPartialText)) ||
      'Não consegui formular uma resposta agora.';

    return { text: replyText, mood: 'speaking' };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      text: isTimeout
        ? 'Tempo esgotado ao consultar a IA. Verifique sua conexão Wi-Fi.'
        : 'Sem conexão com a internet para consultar a IA.',
      mood: 'error',
    };
  }
}

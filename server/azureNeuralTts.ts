/**
 * Azure Neural TTS for Yemeni Arabic (ar-YE).
 * Official REST Speech Synthesis — no heavy SDK.
 * Voices: ar-YE-MaryamNeural (female), ar-YE-SalehNeural (male).
 *
 * Goal: natural urban Yemeni rhythm (Sana'a-central leaning when the model allows),
 * warm, clear, non-robotic prosody. Never label non-YE voices as Yemeni.
 *
 * Environment:
 *   AZURE_SPEECH_KEY     – Speech subscription key
 *   AZURE_SPEECH_REGION  – e.g. "uaenorth", "eastus", "westeurope"
 *   AZURE_SPEECH_VOICE   – optional override (default Maryam)
 */

import crypto from 'node:crypto';

export const AZURE_YE_VOICES = {
  female: 'ar-YE-MaryamNeural',
  male: 'ar-YE-SalehNeural',
} as const;

export type AzureYeVoice = (typeof AZURE_YE_VOICES)[keyof typeof AZURE_YE_VOICES];

export function isAzureSpeechConfigured(): boolean {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  return Boolean(key && region);
}

export function getAzureSpeechStatus(): {
  available: boolean;
  region: string | null;
  defaultVoice: string;
  voices: string[];
  engineLabelAr: string;
  dialectNoteAr: string;
} {
  const available = isAzureSpeechConfigured();
  const region = process.env.AZURE_SPEECH_REGION?.trim() || null;
  const defaultVoice =
    process.env.AZURE_SPEECH_VOICE?.trim() || AZURE_YE_VOICES.female;
  return {
    available,
    region,
    defaultVoice,
    voices: [AZURE_YE_VOICES.female, AZURE_YE_VOICES.male],
    engineLabelAr: available
      ? `محرك Azure العصبي اليمني الرسمي (ar-YE – ${defaultVoice})`
      : 'محرك Azure غير مُعدّ؛ أضف AZURE_SPEECH_KEY و AZURE_SPEECH_REGION',
    dialectNoteAr:
      'أصوات ar-YE الرسمية (مريم / صالح). لهجة يمنية حضرية مفهومة — ليست تقليداً لفصحى ولا لهجة غير مدعومة.',
  };
}

function resolveVoice(
  preferred?: string | null,
  gender?: 'male' | 'female' | null
): AzureYeVoice {
  const raw =
    preferred?.trim() ||
    process.env.AZURE_SPEECH_VOICE?.trim() ||
    '';
  const lower = raw.toLowerCase();
  if (
    raw === AZURE_YE_VOICES.male ||
    lower.includes('saleh') ||
    gender === 'male'
  ) {
    return AZURE_YE_VOICES.male;
  }
  if (
    raw === AZURE_YE_VOICES.female ||
    lower.includes('maryam') ||
    gender === 'female'
  ) {
    return AZURE_YE_VOICES.female;
  }
  return AZURE_YE_VOICES.female;
}

/** Light text cleanup for spoken Arabic (no dialect exaggeration). */
export function prepareArabicTextForAzure(text: string, maxLen = 900): string {
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/[•▪◦*_`~#|<>{}[\]]/g, ' ')
    .replace(/\s*[|/\\]\s*/g, '، ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.!?؟،؛])/g, '$1')
    .replace(/([.!?؟]){2,}/g, '$1')
    .trim()
    .slice(0, maxLen);
}

/**
 * Build SSML with natural Arabic pauses:
 * short break after commas, medium after sentence ends.
 * Mild prosody (rate + slight pitch) for warmth without robotic stretch.
 */
function buildYemeniSsml(params: {
  text: string;
  voice: AzureYeVoice;
  rate: number;
  pitchPercent?: number;
}): string {
  const ratePercent = Math.round((params.rate - 1) * 100);
  const rateAttr =
    ratePercent === 0
      ? '1.0'
      : ratePercent > 0
        ? `+${ratePercent}%`
        : `${ratePercent}%`;

  // Slightly warmer: female +2%, male -1% (subtle)
  const pitch =
    typeof params.pitchPercent === 'number'
      ? params.pitchPercent
      : params.voice === AZURE_YE_VOICES.female
        ? 2
        : -1;
  const pitchAttr = pitch === 0 ? 'default' : pitch > 0 ? `+${pitch}%` : `${pitch}%`;

  const escaped = params.text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  // Insert SSML breaks at punctuation for natural Yemeni/Arabic pacing
  const withBreaks = escaped
    .replace(/([،,])\s*/g, '$1 <break time="180ms"/> ')
    .replace(/([؛;])\s*/g, '$1 <break time="280ms"/> ')
    .replace(/([.!?؟])\s+/g, '$1 <break time="420ms"/> ')
    .replace(/\s+/g, ' ')
    .trim();

  return `<?xml version="1.0" encoding="UTF-8"?>
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-YE">
  <voice name="${params.voice}">
    <prosody rate="${rateAttr}" pitch="${pitchAttr}">
      ${withBreaks}
    </prosody>
  </voice>
</speak>`;
}

/**
 * Synthesize Arabic text with Azure ar-YE neural voice.
 * Returns base64-encoded WAV (24 kHz mono PCM) or null on failure.
 */
export async function synthesizeAzureYeWav(params: {
  text: string;
  speechRate?: number;
  voice?: string | null;
  gender?: 'male' | 'female' | null;
  timeoutMs?: number;
}): Promise<{
  wavBase64: string;
  voiceUsed: AzureYeVoice;
  mimeType: 'audio/wav';
  engine: 'azure_ye_neural';
} | null> {
  if (!isAzureSpeechConfigured()) return null;

  const key = process.env.AZURE_SPEECH_KEY!.trim();
  const region = process.env.AZURE_SPEECH_REGION!.trim();
  const voice = resolveVoice(params.voice, params.gender);

  const cleanText = prepareArabicTextForAzure(params.text);
  if (cleanText.length < 2) return null;

  const rate =
    typeof params.speechRate === 'number' && Number.isFinite(params.speechRate)
      ? Math.min(1.28, Math.max(0.78, params.speechRate))
      : 0.98; // slightly measured = clearer Yemeni delivery

  const ssml = buildYemeniSsml({ text: cleanText, voice, rate });
  const endpoint = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const timeoutMs = params.timeoutMs ?? 14_000;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
        'User-Agent': 'KanzAlYemen-TTS/1.1',
      },
      body: ssml,
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) return null;

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength < 256) return null;

    return {
      wavBase64: Buffer.from(arrayBuf).toString('base64'),
      voiceUsed: voice,
      mimeType: 'audio/wav',
      engine: 'azure_ye_neural',
    };
  } catch {
    return null;
  }
}

/** Lightweight health probe. */
export async function probeAzureSpeech(): Promise<boolean> {
  if (!isAzureSpeechConfigured()) return false;
  try {
    const result = await synthesizeAzureYeWav({
      text: 'مرحبا بك في كنز اليمن',
      speechRate: 0.98,
      timeoutMs: 8000,
    });
    return Boolean(result?.wavBase64);
  } catch {
    return false;
  }
}

/** Deterministic cache key helper for voice bank. */
export function azureTtsCacheKey(text: string, voice: string, rate: number): string {
  return crypto
    .createHash('sha256')
    .update(`azure-ye|${voice}|${rate.toFixed(2)}|${text}`)
    .digest('hex')
    .slice(0, 32);
}

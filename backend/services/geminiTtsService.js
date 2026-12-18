import { GoogleGenAI } from '@google/genai';

export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const GEMINI_TTS_FALLBACK_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_TTS_SECONDARY_FALLBACK_MODEL = 'gemini-3.8-flash-tts';
export const GEMINI_TTS_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck'];
const SPEECH_TIMEOUT_MS = 8_000;
const SPEECH_FALLBACK_TIMEOUT_MS = 25_000;
const SPEECH_SECONDARY_FALLBACK_TIMEOUT_MS = 15_000;

export class GeminiTtsConfigurationError extends Error {
  constructor() {
    super('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.');
    this.name = 'GeminiTtsConfigurationError';
    this.code = 'GEMINI_API_KEY_MISSING';
  }
}

const isRetryableSpeechError = (error) => {
  const status = Number(error?.status || error?.statusCode || error?.httpStatusCode);
  const reason = `${error?.name || ''} ${error?.code || ''} ${error?.message || ''}`.toUpperCase();
  return status === 429 || status >= 500
    || /TIME.?OUT|ETIMEDOUT|ECONNABORTED|ABORT_ERR|RESOURCE_EXHAUSTED|RATE.?LIMIT|SERVICE_UNAVAILABLE|MODEL_OVERLOADED/.test(reason);
};

const requestSpeech = async ({ client, model, text, voice, language, timeoutMs }) => {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    if (model === GEMINI_TTS_FALLBACK_MODEL) {
      const response = await client.models.generateContent({
        model,
        contents: `Read the following response aloud naturally and warmly, without adding words: ${text}`,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            languageCode: language,
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
        },
      }, { signal: controller.signal });
      const audio = response.candidates?.[0]?.content?.parts
        ?.find((part) => part.inlineData?.data)?.inlineData;
      if (!audio?.data) throw new Error('Gemini returned no speech audio.');
      return { data: audio.data, mimeType: audio.mimeType || 'audio/wav' };
    }

    const interaction = await client.interactions.create({
      model,
      input: [{
        type: 'user_input',
        content: [{
          type: 'text',
          text,
          annotations: [{
            type: 'speech_metadata',
            style: language === 'ur-PK'
              ? 'Speak naturally in Roman Urdu with a Pakistani Urdu accent.'
              : 'Speak the text naturally and warmly.',
          }],
        }],
      }],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice }],
      },
    }, { signal: controller.signal });

    const audio = interaction.output_audio;
    if (!audio?.data) throw new Error('Gemini returned no speech audio.');
    return { data: audio.data, mimeType: audio.mime_type || 'audio/wav' };
  } catch (error) {
    if (timedOut) {
      const timeoutError = new Error('Gemini speech request timed out.');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const generateSpeechResponse = async ({
  text,
  voice,
  language,
  timeoutMs = SPEECH_TIMEOUT_MS,
  fallbackTimeoutMs = SPEECH_FALLBACK_TIMEOUT_MS,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiTtsConfigurationError();
  if (!GEMINI_TTS_VOICES.includes(voice)) throw new TypeError('Choose a supported Gemini voice.');
  const client = injectedClient || new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const models = [
    GEMINI_TTS_MODEL,
    GEMINI_TTS_FALLBACK_MODEL,
    GEMINI_TTS_SECONDARY_FALLBACK_MODEL,
  ];
  let lastError;
  for (const [index, model] of models.entries()) {
    try {
      return await requestSpeech({
        client,
        model,
        text,
        voice,
        language,
        timeoutMs: index === 0
          ? timeoutMs
          : index === 1
            ? fallbackTimeoutMs
            : Math.min(fallbackTimeoutMs, SPEECH_SECONDARY_FALLBACK_TIMEOUT_MS),
      });
    } catch (error) {
      lastError = error;
      if (!isRetryableSpeechError(error) || index === models.length - 1) throw error;
    }
  }
  throw lastError;
};

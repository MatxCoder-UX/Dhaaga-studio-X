import { GoogleGenAI } from '@google/genai';

export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const GEMINI_TTS_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck'];
const SPEECH_TIMEOUT_MS = 55_000;

export class GeminiTtsConfigurationError extends Error {
  constructor() {
    super('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.');
    this.name = 'GeminiTtsConfigurationError';
    this.code = 'GEMINI_API_KEY_MISSING';
  }
}

export const generateSpeechResponse = async ({
  text,
  voice,
  language,
  timeoutMs = SPEECH_TIMEOUT_MS,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiTtsConfigurationError();
  if (!GEMINI_TTS_VOICES.includes(voice)) throw new TypeError('Choose a supported Gemini voice.');
  const client = injectedClient || new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const interaction = await client.interactions.create({
      model: GEMINI_TTS_MODEL,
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

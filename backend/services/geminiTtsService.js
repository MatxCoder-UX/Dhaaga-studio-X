import { GoogleGenAI } from '@google/genai';

export const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_TTS_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck'];
const SPEECH_TIMEOUT_MS = 15_000;

export class GeminiTtsConfigurationError extends Error {
  constructor() {
    super('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.');
    this.name = 'GeminiTtsConfigurationError';
    this.code = 'GEMINI_API_KEY_MISSING';
  }
}

const requestSpeech = async ({ client, text, voice, language, timeoutMs }) => {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await client.models.generateContent({
      model: GEMINI_TTS_MODEL,
      contents: `Read the following response aloud naturally and warmly, without adding words: ${text}`,
      config: {
        abortSignal: controller.signal,
        responseModalities: ['AUDIO'],
        speechConfig: {
          ...(language === 'auto' ? {} : { languageCode: language }),
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    });
    const audio = response.candidates?.[0]?.content?.parts
      ?.find((part) => part.inlineData?.data)?.inlineData;
    if (!audio?.data) throw new Error('Gemini returned no speech audio.');
    return { data: audio.data, mimeType: audio.mimeType || 'audio/wav' };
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
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiTtsConfigurationError();
  if (!GEMINI_TTS_VOICES.includes(voice)) throw new TypeError('Choose a supported Gemini voice.');
  const client = injectedClient || new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  return requestSpeech({ client, text, voice, language, timeoutMs });
};

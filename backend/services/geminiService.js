import { GoogleGenAI } from '@google/genai';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-neon';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_TTS_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck'];
const MODEL_TIMEOUT_MS = 8_000;

export class GeminiConfigurationError extends Error {
  constructor() {
    super('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.');
    this.name = 'GeminiConfigurationError';
    this.code = 'GEMINI_API_KEY_MISSING';
  }
}

export class GeminiResponseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiResponseError';
    this.code = 'GEMINI_INVALID_RESPONSE';
  }
}

const isRetryableModelError = (error) => {
  const status = Number(error?.status || error?.statusCode || error?.httpStatusCode);
  const code = `${error?.name || ''} ${error?.code || ''} ${error?.message || ''}`.toUpperCase();
  return status === 429 || status === 503
    || /RESOURCE_EXHAUSTED|RATE.?LIMIT|TOO MANY REQUESTS|SERVICE_UNAVAILABLE|MODEL_OVERLOADED|TIME.?OUT|ETIMEDOUT|ECONNABORTED|ABORT_ERR|CONTINUATIONINTERRUPTEDERROR|\b429\b/.test(code);
};

const parseInteractionOutput = (interaction) => {
  if (typeof interaction?.output_text !== 'string' || !interaction.output_text.trim()) {
    throw new GeminiResponseError('Gemini returned an empty response.');
  }
  try {
    return JSON.parse(interaction.output_text);
  } catch {
    throw new GeminiResponseError('Gemini returned an invalid structured response.');
  }
};

const createInteractionWithTimeout = async (client, request, timeoutMs) => {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await client.interactions.create(request, { signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      const timeoutError = new Error('Gemini request timed out.');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const generateStructuredResponse = async ({
  input,
  systemInstruction,
  schema,
  generationConfig = { max_output_tokens: 1024, thinking_level: 'low' },
  timeoutMs = MODEL_TIMEOUT_MS,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiConfigurationError();
  const client = injectedClient || new GoogleGenAI({ apiKey });
  const models = [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL];

  if (client.models?.generateContent) {
    for (const model of models) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: `${systemInstruction}\n\nInput: ${input}\n\nReturn JSON only.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
            maxOutputTokens: generationConfig.max_output_tokens,
          },
        });
        const text = response.text?.trim();
        if (!text) throw new GeminiResponseError('Gemini returned an empty response.');
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new GeminiResponseError('Gemini returned an invalid structured response.');
        const data = JSON.parse(jsonMatch[0]);
        return { data: { ...data, intent: data.intent || 'general' }, model };
      } catch (error) {
        if (model === GEMINI_PRIMARY_MODEL && isRetryableModelError(error)) continue;
      }
    }
  }

  for (let index = 0; index < models.length; index += 1) {
    try {
      const interaction = await createInteractionWithTimeout(
        client,
        {
          model: models[index],
          input,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
          generation_config: generationConfig,
          store: false,
        },
        timeoutMs,
      );
      return { data: parseInteractionOutput(interaction), model: models[index] };
    } catch (error) {
      if (index === 0 && isRetryableModelError(error)) continue;
      if (index === 1 && error?.code === 'GEMINI_INVALID_RESPONSE') break;
      throw error;
    }
  }

  if (client.models?.generateContent) {
    try {
      const response = await client.models.generateContent({
        model: GEMINI_FALLBACK_MODEL,
        contents: input,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: schema,
          maxOutputTokens: generationConfig.max_output_tokens,
        },
      });
      const text = response.text?.trim();
      if (!text) throw new GeminiResponseError('Gemini returned an empty response.');
      try {
        return { data: JSON.parse(text), model: GEMINI_FALLBACK_MODEL };
      } catch {
        if (text && text.length <= 2000) {
          return { data: { reply: text.replace(/^```(?:json)?|```$/gi, '').trim() }, model: GEMINI_FALLBACK_MODEL };
        }
        throw new GeminiResponseError('Gemini returned an invalid structured response.');
      }
    } catch (error) {
      if (error?.code === 'GEMINI_INVALID_RESPONSE') throw error;
    }
  }

  throw new Error('Gemini models are temporarily unavailable.');
};

export const generateStreamingResponse = async ({
  input,
  systemInstruction,
  schema,
  onText,
  generationConfig = { max_output_tokens: 512, thinking_level: 'low' },
  timeoutMs = MODEL_TIMEOUT_MS,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiConfigurationError();
  const client = injectedClient || new GoogleGenAI({ apiKey });
  const models = [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL];

  if (client.models?.generateContentStream) {
    for (const model of models) {
      const controller = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      let accumulated = '';
      try {
        const stream = await client.models.generateContentStream({
          model,
          contents: `${systemInstruction}\n\nInput: ${input}\n\nReturn JSON only.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
            maxOutputTokens: generationConfig.max_output_tokens,
          },
        }, { signal: controller.signal });
        for await (const chunk of stream) {
          const delta = chunk.text || '';
          if (!delta) continue;
          accumulated += delta;
          onText?.(delta, accumulated);
        }
        if (!accumulated.trim()) throw new GeminiResponseError('Gemini returned an empty response.');
        const jsonMatch = accumulated.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new GeminiResponseError('Gemini returned an invalid structured response.');
        const data = JSON.parse(jsonMatch[0]);
        return { data: { ...data, intent: data.intent || 'general' }, model };
      } catch (error) {
        if (timedOut) {
          const timeoutError = new Error('Gemini request timed out.');
          timeoutError.name = 'TimeoutError';
          if (accumulated) throw timeoutError;
          if (model === models[0]) continue;
          break;
        }
        if (error?.code === 'GEMINI_INVALID_RESPONSE') throw error;
        if (accumulated) throw error;
        if (model === models[0]) continue;
        if (isRetryableModelError(error)) break;
        throw error;
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  if (client.models?.generateContent) {
    for (const model of models) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: `${systemInstruction}\n\nInput: ${input}\n\nReturn JSON only.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
            maxOutputTokens: generationConfig.max_output_tokens,
          },
        });
        const text = response.text?.trim();
        if (!text) throw new GeminiResponseError('Gemini returned an empty response.');
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new GeminiResponseError('Gemini returned an invalid structured response.');
        const data = JSON.parse(jsonMatch[0]);
        if (typeof data.reply === 'string' && data.reply) onText?.(data.reply, JSON.stringify(data));
        return { data: { ...data, intent: data.intent || 'general' }, model };
      } catch (error) {
        if (model === models[0] && isRetryableModelError(error)) continue;
        if (error?.code === 'GEMINI_INVALID_RESPONSE') throw error;
      }
    }
  }

  for (let index = 0; index < models.length; index += 1) {
    let accumulated = '';
    try {
      const controller = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const stream = await client.interactions.create({
          model: models[index],
          input,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
          generation_config: generationConfig,
          store: false,
          stream: true,
        }, { signal: controller.signal });

        for await (const event of stream) {
          if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
            accumulated += event.delta.text;
            onText?.(event.delta.text, accumulated);
          }
        }
      } catch (error) {
        if (timedOut) {
          const timeoutError = new Error('Gemini request timed out.');
          timeoutError.name = 'TimeoutError';
          throw timeoutError;
        }
        throw error;
      } finally {
        clearTimeout(timeoutId);
      }

      try {
        return { data: JSON.parse(accumulated), model: models[index] };
      } catch {
        throw new GeminiResponseError('Gemini returned an invalid structured response.');
      }
    } catch (error) {
      if (index === 0 && isRetryableModelError(error)) continue;
      if (index === models.length - 1 && isRetryableModelError(error)) break;
      throw error;
    }
  }

  if (client.models?.generateContent) {
    try {
      const response = await client.models.generateContent({
        model: GEMINI_FALLBACK_MODEL,
        contents: `${systemInstruction}\n\nInput: ${input}\n\nReturn JSON only.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          maxOutputTokens: generationConfig.max_output_tokens,
        },
      });
      const text = response.text?.trim();
      if (!text) throw new GeminiResponseError('Gemini returned an empty response.');
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new GeminiResponseError('Gemini returned an invalid structured response.');
      let data;
      try {
        data = JSON.parse(jsonMatch[0]);
      } catch {
        throw new GeminiResponseError('Gemini returned an invalid structured response.');
      }
      if (typeof data.reply === 'string' && data.reply) onText?.(data.reply, JSON.stringify(data));
      return { data: { ...data, intent: data.intent || 'general' }, model: GEMINI_FALLBACK_MODEL };
    } catch (error) {
      if (error?.code === 'GEMINI_INVALID_RESPONSE') throw error;
      throw error;
    }
  }

  throw new Error('Gemini models are temporarily unavailable.');
};

export const generateSpeechResponse = async ({
  text,
  voice,
  language,
  timeoutMs = 12_000,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiConfigurationError();
  if (!GEMINI_TTS_VOICES.includes(voice)) throw new TypeError('Choose a supported Gemini voice.');
  const client = injectedClient || new GoogleGenAI({ apiKey });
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
        responseModalities: ['AUDIO'],
        speechConfig: {
          languageCode: language,
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    }, { signal: controller.signal });
    const audio = response.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
    if (!audio?.data) throw new GeminiResponseError('Gemini returned no speech audio.');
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

export const transcribeSpeechAudio = async ({
  audio,
  mimeType,
  timeoutMs = 15_000,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiConfigurationError();
  const client = injectedClient || new GoogleGenAI({ apiKey });
  const models = [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL];

  for (let index = 0; index < models.length; index += 1) {
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await client.models.generateContent({
        model: models[index],
        contents: [{
          role: 'user',
          parts: [
            { text: 'Transcribe only the words spoken in this audio. Do not answer or translate. Preserve the spoken language and script. If there is no speech, return an empty response.' },
            { inlineData: { mimeType, data: audio } },
          ],
        }],
        config: { maxOutputTokens: 256, temperature: 0 },
      }, { signal: controller.signal });
      return response.text?.trim() || '';
    } catch (error) {
      if (timedOut) {
        const timeoutError = new Error('Gemini speech recognition timed out.');
        timeoutError.name = 'TimeoutError';
        if (index === 0) continue;
        throw timeoutError;
      }
      if (index === 0) continue;
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error('Gemini speech recognition is temporarily unavailable.');
};

export const verifyPaymentSlipImage = async ({
  imageUrl,
  expectedAmount,
  expectedReference,
  timeoutMs = 12_000,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiConfigurationError();
  if (!imageUrl) throw new TypeError('Payment slip image URL is required.');
  let mimeType = '';
  let base64 = '';
  if (/^data:(image\/[^;]+);base64,/i.test(imageUrl)) {
    mimeType = imageUrl.match(/^data:(image\/[^;]+);base64,/i)?.[1] || 'image/jpeg';
    base64 = imageUrl.slice(imageUrl.indexOf(',') + 1);
  } else {
    if (!/^https?:\/\//i.test(imageUrl)) throw new TypeError('Only an HTTP(S) or data URL payment slip is supported.');
    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error('Payment slip image could not be downloaded.');
    const declaredType = response.headers.get('content-type') || '';
    if (!/^image\/(?:jpeg|png|webp)$/i.test(declaredType)) throw new TypeError('The payment slip is not a supported image.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 8 * 1024 * 1024) throw new TypeError('Payment slip image exceeds 8 MB.');
    mimeType = declaredType.split(';')[0];
    base64 = bytes.toString('base64');
  }
  const client = injectedClient || new GoogleGenAI({ apiKey });
  const response = await client.models.generateContent({
    model: GEMINI_PRIMARY_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          { text: `Inspect this payment receipt/slip. Expected amount: ${expectedAmount || 'unknown'}; expected reference: ${expectedReference || 'unknown'}. Return JSON only with amountText, referenceText, matchAmount, matchReference, confidence, summary. Never confirm payment or recommend approval when unclear.` },
          { inlineData: { mimeType, data: base64 } },
        ],
      },
    ],
  });
  const text = response.text?.trim() || '';
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new GeminiResponseError('Gemini returned no payment slip analysis.');
  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    throw new GeminiResponseError('Gemini returned an invalid payment slip result.');
  }
};

import { GoogleGenAI } from '@google/genai';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-neon';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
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
      throw error;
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
  const models = [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL];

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
      throw error;
    }
  }

  throw new Error('Gemini models are temporarily unavailable.');
};

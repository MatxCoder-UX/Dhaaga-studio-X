import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateStructuredResponse,
  generateSpeechResponse,
  generateStreamingResponse,
  transcribeSpeechAudio,
  verifyPaymentSlipImage,
  GEMINI_FALLBACK_MODEL,
  GEMINI_PRIMARY_MODEL,
  GEMINI_TTS_MODEL,
  GeminiConfigurationError,
} from '../services/geminiService.js';

const schema = {
  type: 'object',
  properties: { reply: { type: 'string' } },
  required: ['reply'],
};

test('Gemini structured responses use the primary model and do not store interactions', async () => {
  const requests = [];
  const client = {
    interactions: {
      async create(request, options) {
        requests.push({ request, options });
        return { output_text: '{"reply":"hello"}' };
      },
    },
  };

  const result = await generateStructuredResponse({
    input: 'Hi',
    systemInstruction: 'Reply in the user language.',
    schema,
    client,
  });

  assert.equal(result.model, GEMINI_PRIMARY_MODEL);
  assert.deepEqual(result.data, { reply: 'hello' });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].request.model, GEMINI_PRIMARY_MODEL);
  assert.equal(requests[0].request.store, false);
  assert.deepEqual(requests[0].request.generation_config, {
    max_output_tokens: 1024,
    thinking_level: 'low',
  });
  assert.deepEqual(requests[0].request.response_format.schema, schema);
  assert.ok(requests[0].options.signal instanceof AbortSignal);
});

test('Gemini structured SDK responses return without invoking streaming callbacks', async () => {
  const client = {
    models: {
      async generateContent() {
        return { text: '{"reply":"hello","intent":"general"}' };
      },
    },
  };

  const result = await generateStructuredResponse({
    input: 'Hi',
    systemInstruction: 'Reply in the user language.',
    schema,
    client,
  });

  assert.equal(result.model, GEMINI_PRIMARY_MODEL);
  assert.deepEqual(result.data, { reply: 'hello', intent: 'general' });
});

test('Gemini rate limits fall back to the configured low-latency model', async () => {
  const requestedModels = [];
  const client = {
    interactions: {
      async create({ model }) {
        requestedModels.push(model);
        if (model === GEMINI_PRIMARY_MODEL) {
          const error = new Error('Rate limited');
          error.status = 429;
          throw error;
        }
        return { output_text: '{"reply":"ready"}' };
      },
    },
  };

  const result = await generateStructuredResponse({ input: 'Hello', schema, client });

  assert.deepEqual(requestedModels, [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]);
  assert.equal(result.model, GEMINI_FALLBACK_MODEL);
  assert.deepEqual(result.data, { reply: 'ready' });
});

test('Gemini streaming returns text deltas and the final structured JSON', async () => {
  const deltas = [];
  const client = {
    interactions: {
      async create() {
        return (async function* () {
          yield { event_type: 'step.delta', delta: { type: 'text', text: '{"reply":"' } };
          yield { event_type: 'step.delta', delta: { type: 'text', text: 'Haan, main ready hoon","intent":"general"}' } };
        })();
      },
    },
  };

  const result = await generateStreamingResponse({
    input: 'Assalam o alaikum',
    systemInstruction: 'Reply in the user language.',
    schema,
    client,
    onText: (_delta, accumulated) => deltas.push(accumulated),
  });

  assert.equal(result.data.reply, 'Haan, main ready hoon');
  assert.equal(result.data.intent, 'general');
  assert.equal(deltas.length, 2);
});

test('Gemini timeouts fall back to the configured low-latency model', async () => {
  const requestedModels = [];
  const client = {
    interactions: {
      async create({ model }, options) {
        requestedModels.push(model);
        if (model === GEMINI_PRIMARY_MODEL) {
          return new Promise((_resolve, reject) => {
            options.signal.addEventListener('abort', () => {
              const error = new Error('The operation was aborted.');
              error.name = 'AbortError';
              reject(error);
            }, { once: true });
          });
        }
        return { output_text: '{"reply":"ready"}' };
      },
    },
  };

  const result = await generateStructuredResponse({
    input: 'Hello',
    schema,
    client,
    timeoutMs: 10,
  });

  assert.deepEqual(requestedModels, [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]);
  assert.equal(result.model, GEMINI_FALLBACK_MODEL);
  assert.deepEqual(result.data, { reply: 'ready' });
});

test('Gemini requests fail explicitly when no API key or client is configured', async () => {
  await assert.rejects(
    generateStructuredResponse({ input: 'Hello', schema, apiKey: '' }),
    GeminiConfigurationError,
  );
});

test('Gemini native speech requests use the selected voice and return audio data', async () => {
  let request;
  const client = {
    models: {
      async generateContent(value, options) {
        request = { value, options };
        return {
          candidates: [{
            content: {
              parts: [{ inlineData: { data: 'AQID', mimeType: 'audio/L16;rate=24000' } }],
            },
          }],
        };
      },
    },
  };

  const response = await generateSpeechResponse({
    text: 'Hello there.',
    voice: 'Kore',
    language: 'en-US',
    client,
  });

  assert.equal(request.value.model, GEMINI_TTS_MODEL);
  assert.equal(request.value.config.responseModalities[0], 'AUDIO');
  assert.equal(request.value.config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Kore');
  assert.ok(request.options.signal instanceof AbortSignal);
  assert.deepEqual(response, { data: 'AQID', mimeType: 'audio/L16;rate=24000' });
});

test('Gemini native speech rejects unsupported voices and missing audio', async () => {
  const client = { models: { generateContent: async () => ({ candidates: [] }) } };
  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Unknown', language: 'en-US', client }),
    /supported Gemini voice/,
  );
  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Kore', language: 'en-US', client }),
    /no speech audio/,
  );
});

test('Gemini streaming uses the direct SDK low-latency model before interactions', async () => {
  const deltas = [];
  const client = {
    interactions: {
      async create() {
        const error = new Error('Interactions unavailable');
        error.status = 503;
        throw error;
      },
    },
    models: {
      async generateContent() {
        return { text: '{"reply":"Live fallback ready","intent":"general"}' };
      },
    },
  };

  const result = await generateStreamingResponse({
    input: 'Assalam o alaikum',
    systemInstruction: 'Reply in the user language.',
    schema,
    client,
    onText: (_delta, accumulated) => deltas.push(accumulated),
  });

  assert.equal(result.model, GEMINI_FALLBACK_MODEL);
  assert.equal(result.data.reply, 'Live fallback ready');
  assert.equal(deltas.length, 1);
});

test('Gemini streaming emits SDK text chunks and falls back on low-latency model quota', async () => {
  const requestedModels = [];
  const deltas = [];
  const client = {
    models: {
      async generateContentStream({ model }) {
        requestedModels.push(model);
        if (model === GEMINI_FALLBACK_MODEL) {
          const error = new Error('Rate limited');
          error.status = 429;
          throw error;
        }
        return (async function* () {
          yield { text: '{"reply":"Hi, ' };
          yield { text: 'welcome!","intent":"general"}' };
        })();
      },
    },
  };

  const result = await generateStreamingResponse({
    input: 'Hello',
    systemInstruction: 'Answer the question.',
    schema,
    client,
    onText: (delta, accumulated) => deltas.push({ delta, accumulated }),
  });

  assert.deepEqual(requestedModels, [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL]);
  assert.deepEqual(deltas.map(({ delta }) => delta), [
    '{"reply":"Hi, ',
    'welcome!","intent":"general"}',
  ]);
  assert.equal(result.data.reply, 'Hi, welcome!');
  assert.equal(result.data.intent, 'general');
});

test('Gemini speech transcription sends audio to the low-latency model and preserves its transcript', async () => {
  let request;
  const client = {
    models: {
      async generateContent(value, options) {
        request = { value, options };
        return { text: 'Can you help me?' };
      },
    },
  };

  const transcript = await transcribeSpeechAudio({
    audio: 'AQIDBA==',
    mimeType: 'audio/webm',
    client,
  });

  assert.equal(transcript, 'Can you help me?');
  assert.equal(request.value.model, GEMINI_FALLBACK_MODEL);
  assert.deepEqual(request.value.contents[0].parts[1], {
    inlineData: { mimeType: 'audio/webm', data: 'AQIDBA==' },
  });
  assert.ok(request.options.signal instanceof AbortSignal);
});

test('Gemini speech transcription tries the primary model when the low-latency model fails', async () => {
  const requestedModels = [];
  const client = {
    models: {
      async generateContent({ model }) {
        requestedModels.push(model);
        if (model === GEMINI_FALLBACK_MODEL) throw new Error('Unavailable');
        return { text: 'Salam.' };
      },
    },
  };

  const transcript = await transcribeSpeechAudio({
    audio: 'AQIDBA==',
    mimeType: 'audio/webm',
    client,
  });

  assert.deepEqual(requestedModels, [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL]);
  assert.equal(transcript, 'Salam.');
});

test('Gemini payment slip vision validates a data URL without auto-confirming', async () => {
  let request;
  const client = {
    models: {
      async generateContent(value) {
        request = value;
        return {
          text: '{"amountText":"PKR 2,500","referenceText":"TX-123","matchAmount":true,"matchReference":true,"confidence":0.94,"summary":"Amount and reference match."}',
        };
      },
    },
  };
  const result = await verifyPaymentSlipImage({
    imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    expectedAmount: 2500,
    expectedReference: 'TX-123',
    client,
  });

  assert.equal(request.model, 'gemini-4-neon');
  assert.equal(request.contents[0].parts[1].inlineData.mimeType, 'image/png');
  assert.deepEqual(result, {
    amountText: 'PKR 2,500',
    referenceText: 'TX-123',
    matchAmount: true,
    matchReference: true,
    confidence: 0.94,
    summary: 'Amount and reference match.',
  });
});

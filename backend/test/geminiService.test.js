import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateStructuredResponse,
  generateStreamingResponse,
  GEMINI_FALLBACK_MODEL,
  GEMINI_PRIMARY_MODEL,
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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateStructuredResponse,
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
      async create(request) {
        requests.push(request);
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
  assert.equal(requests[0].model, GEMINI_PRIMARY_MODEL);
  assert.equal(requests[0].store, false);
  assert.deepEqual(requests[0].generation_config, {
    max_output_tokens: 1024,
    thinking_level: 'low',
  });
  assert.deepEqual(requests[0].response_format.schema, schema);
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

test('Gemini requests fail explicitly when no API key or client is configured', async () => {
  await assert.rejects(
    generateStructuredResponse({ input: 'Hello', schema, apiKey: '' }),
    GeminiConfigurationError,
  );
});

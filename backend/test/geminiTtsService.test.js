import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateSpeechResponse,
  GEMINI_TTS_FALLBACK_MODEL,
  GEMINI_TTS_MODEL,
} from '../services/geminiTtsService.js';

test('Gemini TTS uses the v1beta interactions API and selected voice', async () => {
  let request;
  let options;
  const client = {
    interactions: {
      async create(value, requestOptions) {
        request = value;
        options = requestOptions;
        return { output_audio: { data: 'AQID', mime_type: 'audio/wav' } };
      },
    },
  };

  const audio = await generateSpeechResponse({
    text: 'Kya haal hai?',
    voice: 'Aoede',
    language: 'ur-PK',
    client,
  });

  assert.equal(request.model, GEMINI_TTS_MODEL);
  assert.equal(request.input[0].content[0].text, 'Kya haal hai?');
  assert.equal(request.input[0].content[0].annotations[0].type, 'speech_metadata');
  assert.deepEqual(request.generation_config.speech_config, [{ voice: 'Aoede' }]);
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(audio, { data: 'AQID', mimeType: 'audio/wav' });
});

test('Gemini TTS rejects unsupported voices and missing audio', async () => {
  const client = { interactions: { create: async () => ({ output_audio: null }) } };

  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Unknown', language: 'en-US', client }),
    /supported Gemini voice/,
  );
  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Aoede', language: 'en-US', client }),
    /no speech audio/,
  );
});

test('Gemini TTS retries transient failures with the full Gemini 3.8 TTS model', async () => {
  const requests = [];
  const client = {
    interactions: {
      async create(request) {
        requests.push(request);
        if (request.model === GEMINI_TTS_MODEL) {
          const error = new Error('Model overloaded.');
          error.status = 503;
          throw error;
        }
        return { output_audio: { data: 'BAUG', mime_type: 'audio/wav' } };
      },
    },
  };

  const audio = await generateSpeechResponse({
    text: 'Salam, kya haal hai?',
    voice: 'Aoede',
    language: 'ur-PK',
    client,
  });

  assert.deepEqual(requests.map(({ model }) => model), [
    GEMINI_TTS_MODEL,
    GEMINI_TTS_FALLBACK_MODEL,
  ]);
  assert.match(requests[1].input[0].content[0].annotations[0].style, /Roman Urdu/);
  assert.deepEqual(audio, { data: 'BAUG', mimeType: 'audio/wav' });
});

test('Gemini TTS does not fall back for non-retryable errors', async () => {
  let requestCount = 0;
  const client = {
    interactions: {
      async create() {
        requestCount += 1;
        throw new TypeError('Invalid request.');
      },
    },
  };

  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Aoede', language: 'en-US', client }),
    /Invalid request/,
  );
  assert.equal(requestCount, 1);
});

test('Gemini TTS aborts and reports timed-out requests', async () => {
  let aborted = false;
  const client = {
    interactions: {
      create(_request, { signal }) {
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('Request aborted.'));
          }, { once: true });
        });
      },
    },
  };

  await assert.rejects(
    generateSpeechResponse({
      text: 'Hello.',
      voice: 'Aoede',
      language: 'en-US',
      timeoutMs: 10,
      fallbackTimeoutMs: 10,
      client,
    }),
    /timed out/,
  );
  assert.equal(aborted, true);
});

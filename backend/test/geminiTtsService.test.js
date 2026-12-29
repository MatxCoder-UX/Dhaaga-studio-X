import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateSpeechResponse,
  GEMINI_TTS_MODEL,
  GeminiTtsConfigurationError,
} from '../services/geminiTtsService.js';

test('Gemini TTS makes one direct audio request with the selected voice', async () => {
  const requests = [];
  const client = {
    models: {
      async generateContent(request) {
        requests.push(request);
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

  const audio = await generateSpeechResponse({
    text: 'Kya haal hai?',
    voice: 'Aoede',
    language: 'ur-PK',
    client,
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].model, GEMINI_TTS_MODEL);
  assert.equal(requests[0].config.speechConfig.languageCode, 'ur-PK');
  assert.equal(requests[0].config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Aoede');
  assert.ok(requests[0].config.abortSignal instanceof AbortSignal);
  assert.deepEqual(audio, { data: 'AQID', mimeType: 'audio/L16;rate=24000' });
});

test('Gemini TTS rejects unsupported voices and missing audio', async () => {
  const client = { models: { generateContent: async () => ({ candidates: [] }) } };

  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Unknown', language: 'en-US', client }),
    /supported Gemini voice/,
  );
  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Aoede', language: 'en-US', client }),
    /no speech audio/,
  );
});

test('Gemini TTS does not retry and reports request timeouts explicitly', async () => {
  let requestCount = 0;
  const client = {
    models: {
      generateContent({ config }) {
        requestCount += 1;
        return new Promise((_resolve, reject) => {
          config.abortSignal.addEventListener('abort', () => reject(new Error('Request aborted.')), { once: true });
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
      client,
    }),
    /timed out/,
  );
  assert.equal(requestCount, 1);
});

test('Gemini TTS rejects missing API configuration', async () => {
  await assert.rejects(
    generateSpeechResponse({ text: 'Hello.', voice: 'Aoede', language: 'auto', apiKey: '' }),
    GeminiTtsConfigurationError,
  );
});

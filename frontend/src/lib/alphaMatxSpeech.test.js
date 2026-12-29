import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractSpeechChunks,
  parseSseFrames,
  normalizeTranscript,
} from './alphaMatxSpeech.js'
import { resampleToPcm16 } from './geminiLiveVoice.js'

test('speech transcript normalization removes repeated words', () => {
  assert.equal(normalizeTranscript('turn turn please'), 'turn please')
})

test('speech chunking exposes complete sentences before the stream is finished', () => {
  const first = extractSpeechChunks('Salam dosto. Yeh abhi', false)
  assert.deepEqual(first, { chunks: ['Salam dosto.'], remainder: 'Yeh abhi' })
  assert.deepEqual(extractSpeechChunks(first.remainder, true), {
    chunks: ['Yeh abhi'],
    remainder: '',
  })
})

test('speech chunking does not send an unfinished sentence before punctuation', () => {
  const partialReply = 'word '.repeat(20)
  const result = extractSpeechChunks(partialReply, false)

  assert.deepEqual(result, { chunks: [], remainder: partialReply })
})

test('speech chunking recognizes the Devanagari sentence boundary', () => {
  assert.deepEqual(extractSpeechChunks('नमस्ते। अगला वाक्य', false), {
    chunks: ['नमस्ते।'],
    remainder: 'अगला वाक्य',
  })
})

test('SSE parser keeps incomplete frames until the next chunk', () => {
  const first = parseSseFrames('event: reply\ndata: {"text":"Hi"}\n\nevent: do')
  assert.deepEqual(first, {
    events: [{ event: 'reply', data: '{"text":"Hi"}' }],
    remainder: 'event: do',
  })

  test('live microphone resampling emits clamped PCM16 samples at 16 kHz', () => {
    const samples = Float32Array.from([-1, 0, 0, 0, 0, 0, 0.5, 0, 0, 1, 0, 0])
    assert.deepEqual([...resampleToPcm16(samples, 48000)], [-32768, 0, 16383, 32767])
  })
  assert.deepEqual(parseSseFrames(`${first.remainder}ne\ndata: {"type":"done"}\n\n`), {
    events: [{ event: 'done', data: '{"type":"done"}' }],
    remainder: '',
  })
})

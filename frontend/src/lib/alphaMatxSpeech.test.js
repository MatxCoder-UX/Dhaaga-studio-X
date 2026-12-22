import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractSpeechChunks,
  isAssistantSpeechEcho,
  hasMeaningfulSpeechActivity,
  isNonSpeechTranscript,
  normalizeTranscript,
} from './alphaMatxSpeech.js'

test('speech transcript normalization removes repeated words', () => {
  assert.equal(normalizeTranscript('turn turn please'), 'turn please')
})

test('assistant speech echo detection recognizes short playback fragments', () => {
  assert.equal(isAssistantSpeechEcho('Hello welcome', 'Hello! Welcome to our store.'), true)
  assert.equal(isAssistantSpeechEcho('Can you help me?', 'Hello! Welcome to our store.'), false)
})

test('non-speech transcription markers are ignored without filtering normal speech', () => {
  assert.equal(isNonSpeechTranscript('<noise>'), true)
  assert.equal(isNonSpeechTranscript('[inaudible]'), true)
  assert.equal(isNonSpeechTranscript('noise cancelling headphones'), false)
})

test('silent or brief noise activity is discarded before transcription', () => {
  assert.equal(hasMeaningfulSpeechActivity(Array(12).fill(0.01)), false)
  assert.equal(hasMeaningfulSpeechActivity([0.025, 0.025, 0.025]), false)
  assert.equal(hasMeaningfulSpeechActivity(Array(6).fill(0.025)), true)
})

test('speech chunking exposes complete sentences before the stream is finished', () => {
  const first = extractSpeechChunks('Salam dosto. Yeh abhi', false)
  assert.deepEqual(first, { chunks: ['Salam dosto.'], remainder: 'Yeh abhi' })
  assert.deepEqual(extractSpeechChunks(first.remainder, true), {
    chunks: ['Yeh abhi'],
    remainder: '',
  })
})

test('speech chunking starts a long unfinished reply before the model finishes', () => {
  const partialReply = 'word '.repeat(20)
  const result = extractSpeechChunks(partialReply, false)

  assert.equal(result.chunks.length, 1)
  assert.ok(result.chunks[0].length <= 80)
  assert.ok(result.remainder.length > 0)
})

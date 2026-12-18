import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractSpeechChunks,
  isAssistantSpeechEcho,
  isNonSpeechTranscript,
  mergeSpeechTranscript,
  normalizeTranscript,
} from './alphaMatxSpeech.js'

test('speech transcript normalization removes repeated words', () => {
  assert.equal(normalizeTranscript('turn turn please'), 'turn please')
})

test('speech transcript merging keeps overlapping words only once', () => {
  assert.equal(mergeSpeechTranscript('Mujhe order', 'order status batao'), 'Mujhe order status batao')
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

test('speech chunking exposes complete sentences before the stream is finished', () => {
  const first = extractSpeechChunks('Salam dosto. Yeh abhi', false)
  assert.deepEqual(first, { chunks: ['Salam dosto.'], remainder: 'Yeh abhi' })
  assert.deepEqual(extractSpeechChunks(first.remainder, true), {
    chunks: ['Yeh abhi'],
    remainder: '',
  })
})

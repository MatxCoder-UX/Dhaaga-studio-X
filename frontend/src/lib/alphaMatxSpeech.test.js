import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isAssistantSpeechEcho,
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

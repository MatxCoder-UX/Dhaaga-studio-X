import assert from 'node:assert/strict'
import test from 'node:test'
import { guardLiveTranscriptScript, resolveGeminiLiveFunctionCalls } from './geminiLiveVoice.js'

test('Urdu Live transcripts reject Devanagari and use a script-safe guard', () => {
  assert.equal(guardLiveTranscriptScript('मैं अच्छा हूँ', 'ur-PK'), '')
  assert.doesNotMatch(guardLiveTranscriptScript('मैं अच्छा हूँ', 'ur-PK'), /[\u0900-\u097F]/)
})

test('Gemini Live function calls return execution results in the expected response envelope', async () => {
  const calls = []
  const responses = await resolveGeminiLiveFunctionCalls([
    { id: 'call-1', name: 'search_products', args: { query: 'shirts' } },
  ], async (name, args) => {
    calls.push({ name, args })
    return { count: 2 }
  })

  assert.deepEqual(calls, [{ name: 'search_products', args: { query: 'shirts' } }])
  assert.deepEqual(responses, [{
    id: 'call-1',
    name: 'search_products',
    response: { result: { count: 2 } },
  }])
})

test('Gemini Live tool failures are surfaced to the user and returned as tool errors', async () => {
  const errors = []
  const responses = await resolveGeminiLiveFunctionCalls([
    { id: 'call-2', name: 'add_to_cart', args: { productSlug: 'out-of-stock' } },
  ], async () => {
    throw new Error('This product is currently out of stock.')
  }, (message) => errors.push(message))

  assert.deepEqual(errors, ['This product is currently out of stock.'])
  assert.deepEqual(responses, [{
    id: 'call-2',
    name: 'add_to_cart',
    response: { error: 'This product is currently out of stock.' },
  }])
})

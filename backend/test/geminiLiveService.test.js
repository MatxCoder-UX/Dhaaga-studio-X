import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGeminiLiveToken,
  GEMINI_LIVE_MODEL,
  GEMINI_LIVE_TOOLS,
  GEMINI_LIVE_TOOLS_BY_ROLE,
  GeminiLiveConfigurationError,
} from '../services/geminiLiveService.js';

test('Live role bundles include customer tools plus role dashboard tools', () => {
  const customerNames = GEMINI_LIVE_TOOLS_BY_ROLE.customer[0].functionDeclarations.map(({ name }) => name)
  const sellerNames = GEMINI_LIVE_TOOLS_BY_ROLE.seller[0].functionDeclarations.map(({ name }) => name)
  const adminNames = GEMINI_LIVE_TOOLS_BY_ROLE.administrator[0].functionDeclarations.map(({ name }) => name)
  assert.ok(customerNames.includes('search_products'))
  assert.ok(sellerNames.includes('search_products'))
  assert.ok(sellerNames.includes('seller_dashboard_action'))
  assert.ok(adminNames.includes('search_products'))
  assert.ok(adminNames.includes('admin_dashboard_action'))
})

test('Gemini Live mints a single-use token with locked session configuration', async () => {
  let request;
  const client = {
    authTokens: {
      async create(value) {
        request = value;
        return { name: 'auth_tokens/temporary-token' };
      },
    },
  };
  const systemInstruction = 'Be concise and do not invent store data.';

  const result = await createGeminiLiveToken({
    voice: 'Aoede',
    systemInstruction,
    responseLanguage: 'auto',
    client,
  });

  assert.equal(result.token, 'auth_tokens/temporary-token');
  assert.equal(result.model, GEMINI_LIVE_MODEL);
  assert.deepEqual(result.config.responseModalities, ['AUDIO']);
  assert.deepEqual(result.config.tools, GEMINI_LIVE_TOOLS);
  assert.equal(result.config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Aoede');
  assert.equal(result.config.systemInstruction.parts[0].text, systemInstruction);
  assert.equal(request.config.uses, 1);
  assert.equal(request.config.liveConnectConstraints.model, GEMINI_LIVE_MODEL);
  assert.deepEqual(request.config.lockAdditionalFields, [
    'responseModalities',
    'speechConfig',
    'inputAudioTranscription',
    'outputAudioTranscription',
    'tools',
    'systemInstruction',
  ]);
  const names = GEMINI_LIVE_TOOLS[0].functionDeclarations.map(({ name }) => name);
  for (const name of [
    'get_departments', 'get_categories', 'get_subcategories',
    'search_products', 'get_products_by_category', 'get_best_selling_products',
    'get_trending_products', 'get_new_arrivals', 'get_featured_products',
    'get_product_details', 'get_related_products', 'get_product_variants',
    'filter_products', 'sort_products', 'navigate_to', 'open_category',
    'open_product', 'select_product_variant', 'add_to_cart', 'get_cart',
    'check_availability', 'update_cart_quantity', 'remove_from_cart',
    'scroll_page', 'scroll_container', 'scroll_to_element', 'go_back',
    'draft_complaint', 'submit_complaint', 'draft_review', 'submit_review',
  ]) {
    assert.ok(names.includes(name), `missing Gemini Live declaration: ${name}`);
  }
});

test('Gemini Live rejects unsupported voices, missing instructions, and missing API keys', async () => {
  const client = { authTokens: { create: async () => ({ name: 'token' }) } };
  await assert.rejects(
    createGeminiLiveToken({ voice: 'Unknown', systemInstruction: 'Be concise.', client }),
    /supported Gemini voice/,
  );
  await assert.rejects(
    createGeminiLiveToken({ voice: 'Aoede', systemInstruction: '  ', client }),
    /instruction is required/,
  );
  await assert.rejects(
    createGeminiLiveToken({ voice: 'Aoede', systemInstruction: 'Be concise.', apiKey: '' }),
    GeminiLiveConfigurationError,
  );
});

test('Gemini Live adds Urdu transcription and output language hints for Urdu sessions', async () => {
  let request
  const client = {
    authTokens: {
      create: async (value) => {
        request = value
        return { name: 'auth_tokens/urdu-token' }
      },
    },
  }
  const result = await createGeminiLiveToken({
    voice: 'Aoede',
    systemInstruction: 'Reply in Urdu script.',
    responseLanguage: 'ur-PK',
    client,
  })
  assert.deepEqual(result.config.inputAudioTranscription.languageCodes, ['ur-PK', 'ur', 'en-PK', 'en-US'])
  assert.equal(result.config.speechConfig.languageCode, 'ur-PK')
  assert.deepEqual(request.config.liveConnectConstraints.config.inputAudioTranscription.languageCodes, ['ur-PK', 'ur', 'en-PK', 'en-US'])
})

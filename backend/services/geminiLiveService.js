import { GoogleGenAI, Type } from '@google/genai';

export const GEMINI_LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';
export const GEMINI_LIVE_VOICES = ['Aoede', 'Charon', 'Fenrir', 'Kore', 'Puck'];
const string = (description = '') => ({ type: Type.STRING, ...(description ? { description } : {}) });
const number = (description = '') => ({ type: Type.NUMBER, ...(description ? { description } : {}) });
const boolean = (description = '') => ({ type: Type.BOOLEAN, ...(description ? { description } : {}) });
const choice = (values) => ({ type: Type.STRING, enum: values });
const objectTool = (name, description, properties = {}, required = []) => ({
  name,
  description,
  parameters: { type: Type.OBJECT, properties, ...(required.length ? { required } : {}) },
});
const filters = {
  category: string('Exact product category name, when known.'),
  department: string('Department slug or exact name.'),
  minPrice: number('Minimum price in PKR.'),
  maxPrice: number('Maximum price in PKR.'),
  size: string('Exact available size.'),
  color: string('Exact available color.'),
  inStock: boolean('When true, only products with positive stock.'),
};
const rankingFilters = { ...filters, query: string('Optional product name or search terms.'), limit: number('Maximum results, up to 24.') };
const routeDestinations = ['home', 'shop', 'cart', 'checkout', 'orders', 'favorites', 'contact', 'guides', 'top-selling', 'trending', 'new-arrivals', 'featured', 'hot-sale', 'most-recommended'];
const sortValues = ['featured', 'newest', 'price-low', 'price-high'];
const actionValues = ['open_menu', 'close_menu', 'open_search', 'open_cart', 'next_products', 'previous_products', 'open_reviews'];
const scrollTargets = ['products', 'shop', 'department-products', 'reviews', 'contact', 'cart-items', 'checkout-shipping', 'page'];

export const GEMINI_LIVE_TOOL_DECLARATIONS = [
  objectTool('get_site_capabilities', 'List actual public routes, product controls, and support features.'),
  objectTool('get_departments', 'Get actual departments available in the approved store catalog.'),
  objectTool('get_categories', 'Get actual product categories, optionally narrowed to a department.', { department: string() }),
  objectTool('get_subcategories', 'Get the store subcategories for a department. The catalog has one category level below departments.', { department: string() }),
  objectTool('search_products', 'Search approved products by real catalog attributes.', { query: string(), ...filters }),
  objectTool('get_products_by_category', 'Show approved products in an exact category or department.', { ...filters, query: string() }),
  objectTool('get_best_selling_products', 'Get products ranked by recorded quantities in confirmed, processing, shipped, or delivered orders.', rankingFilters),
  objectTool('get_trending_products', 'Get products ranked by recorded sales during the last 30 days; this is not ratings or popularity guessed by the model.', rankingFilters),
  objectTool('get_new_arrivals', 'Get approved products sorted by their real createdAt date, newest first.', { ...filters, query: string(), limit: number() }),
  objectTool('get_featured_products', 'Get approved products explicitly marked isFeatured in the catalog.', { ...filters, query: string(), limit: number() }),
  objectTool('get_product_details', 'Get full live details for a real approved catalog product.', { productSlug: string() }, ['productSlug']),
  objectTool('get_related_products', 'Get other approved products from the same real product category.', { productSlug: string() }, ['productSlug']),
  objectTool('get_product_variants', 'Get actual sizes, available colors, and stock for a product.', { productSlug: string() }, ['productSlug']),
  objectTool('filter_products', 'Filter the actual catalog and update the visible product listing.', { ...filters, query: string() }),
  objectTool('sort_products', 'Sort the visible product listing using an available sort option.', { sort: choice(sortValues) }, ['sort']),
  objectTool('navigate_to', 'Navigate to a known public store route.', { destination: choice(routeDestinations) }, ['destination']),
  objectTool('open_category', 'Open a real department or category route resolved from the approved category registry.', { category: string(), department: string() }, ['category']),
  objectTool('open_product', 'Open a real approved product and optionally select its variant.', { productSlug: string(), size: string(), color: string(), quantity: number() }, ['productSlug']),
  objectTool('buy_now', 'Open checkout for one real approved product, with its explicitly selected or default valid variant.', { productSlug: string(), size: string(), color: string(), quantity: number() }, ['productSlug']),
  objectTool('add_to_cart', 'Add an approved product to the current cart using valid available variants.', { productSlug: string(), quantity: number(), size: string(), color: string() }, ['productSlug']),
  objectTool('get_cart', 'Read current cart lines and quantities.', {}),
  objectTool('check_availability', 'Check the current stock and variant availability for an approved product.', { productSlug: string() }, ['productSlug']),
  objectTool('update_cart_quantity', 'Change the quantity of one uniquely matched cart line.', { productSlug: string(), quantity: number(), size: string(), color: string() }, ['productSlug', 'quantity']),
  objectTool('remove_from_cart', 'Remove one uniquely matched product variant from the cart.', { productSlug: string(), size: string(), color: string() }, ['productSlug']),
  objectTool('fill_checkout_fields', 'Fill only shipping contact/address fields explicitly supplied by the user. Never submit an order or change payment fields.', {
    fullName: string(), phone: string(), address: string(), city: string(), postalCode: string(),
  }),
  objectTool('update_profile', 'Open profile settings and update/save only explicitly supplied name or username fields for the signed-in customer.', {
    name: string('Explicit profile full name.'), username: string('Explicit profile username using allowed letters, numbers, dots, or underscores.'),
  }),
  objectTool('review_checkout', 'Read the current shipping fields and order summary for the customer to review; never submit.', {}),
  objectTool('select_product_variant', 'Select a real available size/color and optional quantity on the currently open product.', { size: string(), color: string(), quantity: number() }),
  objectTool('apply_filter', 'Apply catalog filters to the visible listing.', { ...filters, query: string() }),
  objectTool('change_sort', 'Change the visible listing sort option.', { sort: choice(sortValues) }, ['sort']),
  objectTool('select_dropdown_option', 'Select a supported product-list category or sort dropdown option.', { control: choice(['sort', 'category']), value: string() }, ['control', 'value']),
  objectTool('scroll_page', 'Scroll the actual website page up, down, to top, or to bottom.', { direction: choice(['up', 'down', 'top', 'bottom']), amount: number() }, ['direction']),
  objectTool('scroll_container', 'Scroll the actual product listing into view or scroll within a supported visible container.', { target: choice(scrollTargets), direction: choice(['up', 'down', 'top', 'bottom']), amount: number() }, ['target', 'direction']),
  objectTool('scroll_to_element', 'Scroll to a known section of the current application page.', { target: choice(scrollTargets) }, ['target']),
  objectTool('click_visible_action', 'Trigger a supported, visible application action through its React component.', { action: choice(actionValues) }, ['action']),
  objectTool('open_accordion', 'Open a supported product information or review section if it exists on the current page.', { target: choice(['product-information', 'reviews']) }, ['target']),
  objectTool('go_back', 'Return to the previous in-app route.', {}),
  objectTool('draft_complaint', 'Prepare an editable customer complaint draft from facts the user supplied. Do not submit it.', {
    category: choice(['wrong_product', 'damaged_product', 'incorrect_size', 'poor_quality', 'late_delivery', 'missing_item', 'refund_request', 'exchange_request', 'order_cancellation', 'general_support']),
    details: string('The issue as described by the user; do not invent facts.'),
    productSlug: string(),
    orderNumber: string('Only an order number explicitly given by the user.'),
    name: string('Customer name explicitly provided by the customer.'),
    email: string('Customer email explicitly provided by the customer.'),
    phoneNumber: string('Customer phone explicitly provided by the customer.'),
  }, ['details']),
  objectTool('submit_complaint', 'Submit the currently reviewed complaint only after an explicit user confirmation.', {}),
  objectTool('draft_review', 'Prepare an editable product review from the user’s own experience. Never claim a purchase or submit.', {
    productSlug: string(),
    rating: number('Integer from 1 to 5 if explicitly supplied.'),
    comment: string('Review wording based only on what the user said.'),
  }, ['productSlug', 'comment']),
  objectTool('submit_review', 'Submit the reviewed product rating and comment only after explicit user confirmation and verified delivered-order eligibility.', {}),
];

export const GEMINI_LIVE_TOOLS = [{ functionDeclarations: GEMINI_LIVE_TOOL_DECLARATIONS }];

export const SELLER_LIVE_TOOL_DECLARATIONS = [
  ...GEMINI_LIVE_TOOL_DECLARATIONS,
  objectTool('open_seller_dashboard', 'Open a Seller Dashboard section.', { section: choice(['overview', 'products', 'category-requests', 'coupons', 'purchases', 'orders', 'complaints']) }, ['section']),
  objectTool('seller_dashboard_action', 'Run a supported Seller Dashboard read or management action.', {
    action: choice([
      'briefing', 'dashboard', 'refresh', 'open_products', 'open_category_requests', 'open_coupons', 'open_purchases', 'open_orders', 'open_complaints',
      'create_product', 'update_product', 'set_product_visibility', 'create_coupon', 'set_coupon_active', 'request_category',
      'create_purchase', 'record_purchase_payment', 'update_order_item_status', 'generate_listing_copy', 'check_listing',
    ]),
    payload: string('JSON object with identifiers and fields required by the action. Never include secrets or payment credentials.'),
    confirmed: boolean('Set true only after the user explicitly confirms a create/update/status/payment action.'),
  }, ['action']),
];

export const ADMIN_LIVE_TOOL_DECLARATIONS = [
  ...GEMINI_LIVE_TOOL_DECLARATIONS,
  objectTool('open_admin_dashboard', 'Open an Admin Dashboard section.', { section: choice(['overview', 'products', 'seller-requests', 'orders', 'daily-sales', 'sales', 'customers', 'coupons', 'purchases', 'complaints', 'reviews', 'contact', 'cookie-consent']) }, ['section']),
  objectTool('admin_dashboard_action', 'Run a supported Admin Dashboard read or management action.', {
    action: choice([
      'briefing', 'dashboard', 'refresh', 'open_products', 'open_seller_requests', 'open_orders', 'open_daily_sales', 'open_sales', 'open_customers', 'open_coupons', 'open_purchases', 'open_complaints', 'open_reviews', 'open_contact', 'open_cookie_consent',
      'review_seller_product', 'review_category_request', 'create_product', 'update_product', 'delete_product',
      'create_purchase', 'record_purchase_payment', 'update_customer', 'set_customer_active', 'archive_customer', 'delete_customer', 'restore_customer',
      'save_contact_settings', 'test_email', 'create_coupon', 'set_coupon_active', 'delete_coupon',
      'create_sale', 'cancel_sale', 'update_order_status', 'update_payment_status', 'update_complaint_status', 'reply_complaint', 'settle_order',
    ]),
    payload: string('JSON object with identifiers and fields required by the action. Never include secrets or payment credentials.'),
    confirmed: boolean('Set true only after the user explicitly confirms a create/update/delete/payment/status action, or after verified dashboard evidence for an admin payment/status confirmation requested by the user.'),
  }, ['action']),
];

export const GEMINI_LIVE_TOOLS_BY_ROLE = {
  customer: GEMINI_LIVE_TOOLS,
  seller: [{ functionDeclarations: SELLER_LIVE_TOOL_DECLARATIONS }],
  administrator: [{ functionDeclarations: ADMIN_LIVE_TOOL_DECLARATIONS }],
};

export class GeminiLiveConfigurationError extends Error {
  constructor() {
    super('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.');
    this.name = 'GeminiLiveConfigurationError';
    this.code = 'GEMINI_API_KEY_MISSING';
  }
}

export const createGeminiLiveToken = async ({
  voice,
  systemInstruction,
  responseLanguage = 'auto',
  tools = GEMINI_LIVE_TOOLS,
  timeoutMs = 10_000,
  client: injectedClient,
  apiKey = process.env.GEMINI_API_KEY,
}) => {
  if (!injectedClient && !apiKey) throw new GeminiLiveConfigurationError();
  if (!GEMINI_LIVE_VOICES.includes(voice)) throw new TypeError('Choose a supported Gemini voice.');
  if (!systemInstruction?.trim()) throw new TypeError('A live voice instruction is required.');

  const client = injectedClient || new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const transcriptionLanguages = responseLanguage === 'ur-PK'
      ? ['ur-PK', 'ur', 'en-PK', 'en-US']
      : responseLanguage === 'roman-urdu'
        ? ['ur-PK', 'ur', 'en-PK', 'en-US']
        : responseLanguage === 'en-US'
          ? ['en-US', 'en-PK']
          : responseLanguage === 'pa-IN'
            ? ['pa-PK', 'pa-IN', 'ur-PK', 'ur']
            : undefined;
    const outputLanguageCode = responseLanguage === 'ur-PK'
      ? 'ur-PK'
      : responseLanguage === 'en-US'
        ? 'en-US'
        : responseLanguage === 'roman-urdu'
          ? 'ur-PK'
          : responseLanguage === 'pa-IN'
            ? 'pa-PK'
            : undefined;
    const config = {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
        ...(outputLanguageCode ? { languageCode: outputLanguageCode } : {}),
      },
      inputAudioTranscription: transcriptionLanguages?.length ? { languageCodes: transcriptionLanguages } : {},
      outputAudioTranscription: transcriptionLanguages?.length ? { languageCodes: transcriptionLanguages } : {},
      tools,
      systemInstruction: { parts: [{ text: systemInstruction }] },
    };
    const result = await client.authTokens.create({
      config: {
        abortSignal: controller.signal,
        uses: 1,
        expireTime: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(Date.now() + 60 * 1000).toISOString(),
        liveConnectConstraints: {
          model: GEMINI_LIVE_MODEL,
          config,
        },
        lockAdditionalFields: [
          'responseModalities',
          'speechConfig',
          'inputAudioTranscription',
          'outputAudioTranscription',
          'tools',
          'systemInstruction',
        ],
      },
    });

    if (!result.name) throw new Error('Gemini did not return a live voice token.');
    return {
      token: result.name,
      model: GEMINI_LIVE_MODEL,
      config,
    };
  } catch (error) {
    if (controller.signal.aborted) {
      const timeoutError = new Error('Gemini live voice setup timed out.');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

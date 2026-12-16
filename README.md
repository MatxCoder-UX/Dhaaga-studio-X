# Dhaaga Studio Ecommerce

A Pakistani fashion storefront for everyday clothing, shoes and accessories, built with React, Vite, Express, MongoDB and Mongoose.

## Catalog

- Shop T-shirts, shirts, hoodies, shoes, caps and sunglasses.
- The starter catalog contains 100 distinct styles per category, with PKR pricing and locally familiar everyday options.
- Prices are listed in Pakistani rupees (PKR).
- Seed catalog products are added without overwriting products already edited in the admin dashboard.
- On backend startup, the former furniture, home-decor, lighting and watch catalog is hidden from the storefront and admin product list. Historical orders remain unchanged.

## Store features

- Search, sort and filter products; view product descriptions, sizes, materials and care information.
- Save favorite products in the current browser and keep a persistent shopping cart.
- Create orders with server-validated PKR prices, stock checks, cash on delivery, local bank/mobile-wallet transfers, and Safepay-hosted card checkout.
- Free delivery on orders of Rs 15,000 or more; otherwise delivery costs Rs 250.
- Apply admin-managed percentage coupons at checkout.
- Manage products, sales, coupons, orders, customers and store contact details from the protected admin dashboard.
- Seller listings require administrator approval before becoming visible or purchasable; sellers can review listing status and sales from their dashboard.
- Alpha_MATX provides a persistent multilingual AI assistant, seller listing copy/preflight tools, and an administrator briefing and coupon workflow.

## Run the backend

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `MONGODB_URI` to your MongoDB connection string and replace `JWT_SECRET` with a random string of at least 32 characters.
3. Optionally set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters. A matching administrator account is created if it does not already exist.
4. To enable Alpha_MATX, set `GEMINI_API_KEY` only in the backend environment (including backend deployment settings). The AI endpoints fall back to a secondary model on rate limits; do not expose this key through a `VITE_` variable.
5. To test card checkout, create a Safepay sandbox account and add its public API key, private API secret, and webhook secret to `backend/.env` as `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET`. Set `SAFEPAY_ENV=sandbox`. Keep all three keys private.
6. In the Safepay sandbox dashboard, add an HTTPS webhook endpoint at `https://your-api-host/api/payments/safepay/webhook` and subscribe to `payment.succeeded`. Use the endpoint's sandbox shared secret for `SAFEPAY_WEBHOOK_SECRET`. Use Safepay's documented sandbox card values to test; sandbox payments do not move real funds.
7. For Gmail notifications, set `SMTP_USER` to the sending Gmail address and `SMTP_PASS` to a Google App Password (not the account password). Spaces in a copied Gmail App Password are normalized automatically. For Vercel, update these variables on the backend project and redeploy; keep them private.
8. In `Ecommerce\backend`, run `npm run dev`.

The checkout sends the customer to Safepay's hosted card page; the store never receives card details. Order totals are calculated by the backend and charged in PKR. Stock is reserved for up to one hour while payment is pending, then released if the tracker expires or the scheduled expiry check runs. Safepay webhooks are signature-verified before an order is marked paid.

To accept live payments, Safepay requires a production account, completed KYC, and production approval. Replace sandbox credentials with production credentials, set `SAFEPAY_ENV=production`, and configure a production HTTPS webhook. Safepay advertises international payment acceptance, but card/country availability, currencies, and settlement depend on merchant approval and account settings; confirm those with Safepay before launch. Customers use guest payment mode and do not need a Safepay account.

The API health check is available at `http://localhost:5000/api/health`. MongoDB must be reachable before the API starts.

## Promote a registered account to administrator

In MongoDB Compass, open the configured database and its `users` collection. Find the intended account by email and change its `role` field from `user` to `admin`. Refresh the website or sign in again.

## Run the frontend

In a second terminal, open `Ecommerce\frontend` and run `npm run dev`. Vite prints the local frontend URL.

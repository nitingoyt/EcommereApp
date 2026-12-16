# NEVER storefront

Use Node.js 20 or newer. Install both packages from the project root.

```sh
npm --prefix backend ci
npm --prefix frontend ci
```

Set `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env`. The ignored file can be created from `backend/.env.example`. Cash-on-delivery checkout uses MongoDB transactions and needs Atlas or a replica set.

Run each command in its own terminal.

```sh
npm --prefix backend run dev
npm --prefix frontend run dev
```

- Storefront at http://localhost:5173
- Admin panel at http://localhost:5173/admin/

The storefront sign-in also accepts configured admin accounts and opens the admin panel on the same origin in development. Vite forwards `/admin`, `/api`, and product image requests to Express. For a same-origin deployment, leave `VITE_BACKEND_URL` blank and route `/admin`, `/api`, `/uploads`, and `/demo-products` to Express on the storefront host.

The backend builds the admin app before starting. If you edit the admin while the server is running, rebuild it with `npm --prefix backend run build:admin`.

Run `npm --prefix backend run db:setup -- --seed-if-empty` to initialize the configured database's collections and indexes and load the starter catalog only when the product collection is empty. Omit `--seed-if-empty` for schema and indexes alone. See `backend/demo/images` for the files the API serves as starter product images. Keep uploaded product images on the application server's persistent upload volume.

To add the sample products to a connected database, run `npm --prefix backend run seed:demo`. This inserts missing sample products without changing existing ones. Set `SEED_DEMO_CATALOG=true` to populate an empty database on startup. If MongoDB is unavailable, the storefront shows a browseable demo catalog while the backend retries. Account creation and checkout require a connected database.

## Store settings

- Enter stock by size when creating or editing a product. Existing listings without stock need quantities before customers can order them. Run the demo seed again to initialize stock for older demo listings.
- To restrict deliveries and offer country-specific charges, set `SHIPPING_RATES` to a JSON object with country names and integer USD cents. The current demo default is a flat $35.
- Set `UPLOAD_DIRECTORY` to an absolute directory on persistent storage in deployment. Copy existing uploads to that directory before switching.
- Set `SMTP_URL`, `MAIL_FROM`, and `STOREFRONT_URL` to enable password-reset and order emails. Set `VITE_SUPPORT_EMAIL` in the storefront environment for the customer support link. Review the store information pages against your actual policies.
- Production admin cookies require HTTPS when `NODE_ENV=production`. The built-in sign-in limiter is per backend process. A multi-instance deployment needs a shared limiter and a trusted proxy configuration for client IP addresses.
- Configure `ADMIN_TOTP_SECRET` to require an authenticator code for the local administrator. To provision named admins, configure `ADMIN_ACCOUNTS` with one email, bcrypt password hash, and private Base32 TOTP seed per administrator. Each administrator must enroll their own seed in an authenticator before signing in. Keep the values in the ignored backend environment file.

## Catalog and orders

- In Admin → Add or List, use color/size SKUs for products stocked by color. Each SKU has its own quantity and can reference a product photo. Products without color SKUs keep size-only stock. Adding color SKUs switches new sales of that item to its configured color and size combinations.
- Customers can request an exchange or write a verified fit review from a delivered order. In Admin → Orders, confirm the original has arrived and is sellable before approving an exchange. Approval updates both stock quantities together. Mark the replacement shipped after dispatch.
- Admin → Store operations shows a 30-day sales and inventory report, manages offer codes, and accepts bulk price and stock updates for existing SKUs. Set the eligible clothing type and minimum units for a bundle promotion. Download a fresh CSV, update price and stock, preview it, then apply. Keep one price per product and leave SKU and version columns intact.
- Out-of-stock options support email alerts when `SMTP_URL` and `MAIL_FROM` are configured. With `STOREFRONT_URL` configured, the email includes a product link.

## Online checkout

Cash on delivery is available by default. To enable Stripe Checkout, set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STOREFRONT_URL` in the backend environment. Register `POST /api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `checkout.session.expired`. Use test keys and a Stripe CLI webhook forwarder for local testing. Staff reconcile prepaid returns and refunds in Stripe.

Set `STORE_CURRENCY=inr` in the backend for an INR catalog. The storefront and admin product list read the backend currency when loading the catalog. Reprice existing catalog items and shipping before changing currency on an established store. UPI requires INR, an eligible Stripe account, and UPI enabled in that account's payment settings. Stripe presents the buyer's eligible methods on its hosted checkout page.

## Delivery, checkout, and storefront activity

- Configure `INDIA_DELIVERY_ZONES` as a JSON object keyed by one- to six-digit PIN prefixes. Each entry has `feeCents` in the storefront currency's minor units, plus `minDays` and `maxDays` in business days. More specific prefixes take priority. With configured zones, unmatched Indian PINs are unavailable. Without zones, Indian estimates use the configured country rate and a 4–8 business-day estimate. Confirm coverage and estimates against your actual fulfillment rules before launch.
- Use **Admin → Add** or edit a listing to enter fit, model height and size, and garment measurements in centimetres. Existing per-size measurement notes still display when a size has no structured measurements.
- Guests can place orders and reopen them using a private checkout link. Configure `STOREFRONT_URL` and SMTP if you want the link and shipping updates sent by email. Guest links depend on the backend's `JWT_SECRET`. Signed-in customers can save and remove delivery addresses at checkout.
- Add the carrier's HTTPS tracking link under **Admin → Orders** before marking an order shipped. Staff can receive individual returned units, choose whether to restock them, and record the reference for a refund completed through the payment provider or another payment method.
- **Admin → Store operations** shows the last 30 days of product views, adds to cart, and checkout starts. Storefront events use a random browser-session ID and are retained for 90 days. The dashboard counts each event once per browser session, product, and UTC day.

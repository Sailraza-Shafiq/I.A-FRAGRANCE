# Supabase Setup Instructions for IA Fragrance

This guide connects the **IA Fragrance** storefront and Express backend (`server.ts`) to your Supabase PostgreSQL database and Storage bucket.

## 1. Create a Supabase Project
1. Sign in to [Supabase](https://supabase.com/) and create a new project.
2. Wait for database provisioning to complete.

## 2. Create Tables, Storage Bucket & Row Level Security
1. Open your Supabase project **SQL Editor** → **New Query**.
2. Copy the full contents of `supabase/schema.sql` and run it.
3. This creates (without deleting existing data):
   - `public.customers`: Automatically stores and updates customer profiles (`customer_name`, `customer_phone`, `customer_email`, `customer_address`, `total_orders`, `total_spent`, `last_order_at`) whenever an order is submitted or updated.
   - `public.orders` with `id` (`UUID` primary key), `order_number`, `idempotency_key`, `customer_id`, `customer_name`, `customer_phone`, `customer_email`, `customer_address`, `customer_notes`, `order_items` (`JSONB`), `total_amount`, `order_status` (`Pending`, `Confirmed`, `Processing`, `Shipped`, `Delivered`, `Cancelled`), `created_at`, and `updated_at`.
   - `public.products`: Stores persisted perfumes (`name`, `price` in PKR, `stock_count`, `description`, `image_url`, `image_storage_path`) managed from `/admin`, pre-seeded once with Black Wanted and Pink Lattafa (`ON CONFLICT DO NOTHING`).
   - `product-images` Storage Bucket: Public-read bucket for uploaded perfume photos; uploads and deletions run exclusively on the backend using `SUPABASE_SERVICE_ROLE_KEY`.
   - Strict Row Level Security (`ENABLE ROW LEVEL SECURITY`) with `anon` and `authenticated` privileges revoked so public visitors cannot read customer/order records or mutate products directly.

## 3. Configure Server-Side Environment Variables
In your deployment environment (Render, Railway, Fly.io, Cloud Run, etc.) or AI Studio **Settings → Secrets**, set these **server-only** variables (never prefix them with `VITE_`):

- `SUPABASE_URL`: Found in Supabase **Project Settings → API → Project URL** (`https://<project-ref>.supabase.co`).
- `SUPABASE_SERVICE_ROLE_KEY`: Found in Supabase **Project Settings → API → `service_role` secret** (or Secret API key).

> **Security Note:** Never place `SUPABASE_SERVICE_ROLE_KEY` in frontend `src/` files, `.env.example`, or `VITE_*` variables. Only `server.ts` and `server/supabaseAdmin.ts` access it.

## 4. API Endpoints Provided by `server.ts`
- **Public Storefront Catalog:** `GET /api/products`
  - Returns persisted perfumes from `public.products` so newly added or updated products immediately appear on the storefront.
- **Public Guest Order Submission:** `POST /api/orders`
  - Accepts guest orders without login or registration, accepts any valid email provider, validates all fields, recalculates authoritative product prices from the live catalog, enforces `idempotency_key` deduplication, inserts into `public.orders` with status `'Pending'`, and syncs `public.customers`.
- **Admin Order Retrieval:** `GET /api/admin/orders?status=Pending&limit=100&offset=0`
  - Fetches customer orders and dashboard metrics (`total`, `total_sales`, status counts) via server-side `SUPABASE_SERVICE_ROLE_KEY` with `Cache-Control: no-store`.
- **Admin Single Order & Customer History:** `GET /api/admin/orders/:id`
  - Returns the full order dossier along with previous orders from the same customer.
- **Admin Customer Directory:** `GET /api/admin/customers`
  - Returns organized customer records with total orders, lifetime spend, and latest contact/delivery details.
- **Admin Order Status Update:** `PATCH /api/admin/orders/:id/status`
  - Validates order UUID and `order_status` against `Pending | Confirmed | Processing | Shipped | Delivered | Cancelled`, with Same-Origin checks on mutations.
- **Admin Order Deletion:** `DELETE /api/admin/orders/:id`
  - Validates order UUID and removes the record from `public.orders` via the server-side Supabase client.
- **Admin Product & Image Management:** `GET /api/admin/products`, `POST /api/admin/products/upload-image`, `POST /api/admin/products`, `PATCH /api/admin/products/:id`, `DELETE /api/admin/products/:id`
  - Validates JPG/PNG/WebP uploads (up to 5 MB), uploads images to Supabase Storage `product-images` bucket, and persists perfume CRUD in `public.products`.

## 5. Security Limitation for Initial `/admin` Preview
- **Important:** The `/admin` route and its supporting `/api/admin/*` endpoints are intentionally passwordless in this initial preview version (per project instructions) so no login screen blocks initial testing.
- **Do NOT deploy this passwordless configuration to public production:** Anyone who discovers `/admin` or queries `/api/admin/orders` could view, update, or delete customer orders or products.
- **Database Protection Remains Intact:** Supabase Row Level Security (`public.orders`, `public.customers`, `public.products`) and `SUPABASE_SERVICE_ROLE_KEY` remain strictly enforced—public visitors still cannot read customer data or mutate Supabase directly from the browser.
- **Before Production Launch:** Gate `/api/admin/*` in `server.ts` behind authenticated admin session verification (such as Supabase Auth with an admin email allowlist or a server-verified login session) and add an admin sign-in view to `/admin`.

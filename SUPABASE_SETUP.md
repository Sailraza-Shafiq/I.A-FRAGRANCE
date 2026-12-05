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
   - `public.admin_settings`: Server-only credential store used when `ADMIN_PASSWORD` is configured via the first-run setup flow.
   - `product-images` Storage Bucket: Public-read bucket for uploaded perfume photos; uploads and deletions run exclusively on the backend using `SUPABASE_SERVICE_ROLE_KEY`.
   - Strict Row Level Security (`ENABLE ROW LEVEL SECURITY`) with `anon` and `authenticated` privileges revoked so public visitors cannot read customer/order records or mutate products directly.

## 3. Configure Server-Side Environment Variables
In **Netlify → Site configuration → Environment variables** (or AI Studio **Settings → Secrets**), set these **server-only** variables (never prefix them with `VITE_`):

- `SUPABASE_URL`: Found in Supabase **Project Settings → API → Project URL** (`https://<project-ref>.supabase.co`).
- `SUPABASE_SERVICE_ROLE_KEY`: Found in Supabase **Project Settings → API → `service_role` secret** (or Secret API key).
- `ADMIN_PASSWORD`: Secret password required to sign in to `/admin` and authorize `/api/admin/*` endpoints.

> **Security Note:** Never place `SUPABASE_SERVICE_ROLE_KEY` or `ADMIN_PASSWORD` in frontend `src/` files, `.env.example`, or `VITE_*` variables. Only server-side files (`server/*`, `server.ts`, and `netlify/functions/api.ts`) access them.

## 4. API Endpoints Provided by `server/apiRouter.ts` (Express & Netlify Functions)
- **Public Health & Diagnostics:** `GET /api/health`
- **Public Storefront Catalog:** `GET /api/products`
- **Public Guest Order Submission:** `POST /api/orders`
  - Accepts guest orders without login or registration, validates all fields, recalculates authoritative product prices from the live catalog, enforces `idempotency_key` deduplication, inserts into `public.orders` with status `'Pending'`, and syncs `public.customers`.
- **Admin Authentication:** `GET /api/admin/auth/status`, `POST /api/admin/auth/setup`, `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`
  - Issues signed HMAC-SHA256 Bearer tokens held strictly in client memory.
- **Protected Admin Endpoints (Require `Authorization: Bearer <token>`):**
  - `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `PATCH /api/admin/orders/:id/status`, `DELETE /api/admin/orders/:id`
  - `GET /api/admin/customers`
  - `GET /api/admin/products`, `POST /api/admin/products/upload-image`, `POST /api/admin/products`, `PATCH /api/admin/products/:id`, `DELETE /api/admin/products/:id`

## 5. Netlify Deployment Settings
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Functions directory:** `netlify/functions` (configured in `netlify.toml` with `esbuild` bundler and Node 22)
- **Redirects (`netlify.toml`):** `/api/*` → `/.netlify/functions/api/:splat` (`200`), and `/*` → `/index.html` (`200`) for React SPA routing (`/admin`).


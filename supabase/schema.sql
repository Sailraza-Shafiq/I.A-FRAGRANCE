-- ============================================================================
-- IA Fragrance — Supabase PostgreSQL Schema
-- ============================================================================
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query).
-- It creates `public.customers` and `public.orders`, enforces data integrity
-- constraints, adds performance indexes, and enables strict Row Level Security.
-- ============================================================================

-- Ensure UUID generation is available (enabled by default in Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Customers Table (Automatically populated & updated on guest orders)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_email TEXT NOT NULL,
  customer_name TEXT NOT NULL
    CONSTRAINT chk_customers_name_length CHECK (char_length(btrim(customer_name)) BETWEEN 2 AND 160),
  customer_phone TEXT NOT NULL
    CONSTRAINT chk_customers_phone_digits CHECK (
      char_length(regexp_replace(customer_phone, '\D', '', 'g')) BETWEEN 7 AND 15
    ),
  customer_address TEXT NOT NULL
    CONSTRAINT chk_customers_address_length CHECK (char_length(btrim(customer_address)) BETWEEN 10 AND 500),
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(10, 2) NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_email_unique_lower
  ON public.customers (lower(customer_email));

CREATE INDEX IF NOT EXISTS idx_customers_last_order_desc
  ON public.customers (last_order_at DESC NULLS LAST);

-- 2. Orders Table
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,

  -- Customer & Delivery Information (guest checkout; no user account required)
  customer_name TEXT NOT NULL
    CONSTRAINT chk_orders_customer_name_length CHECK (char_length(btrim(customer_name)) BETWEEN 2 AND 160),
  customer_phone TEXT NOT NULL
    CONSTRAINT chk_orders_customer_phone_digits CHECK (
      char_length(regexp_replace(customer_phone, '\D', '', 'g')) BETWEEN 7 AND 15
    ),
  customer_email TEXT NOT NULL
    CONSTRAINT chk_orders_customer_email_format CHECK (
      customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'
    ),
  customer_address TEXT NOT NULL
    CONSTRAINT chk_orders_customer_address_length CHECK (char_length(btrim(customer_address)) BETWEEN 10 AND 500),
  customer_notes TEXT
    CONSTRAINT chk_orders_customer_notes_length CHECK (
      customer_notes IS NULL OR char_length(customer_notes) <= 1000
    ),

  -- Order Items & Financial Totals
  order_items JSONB NOT NULL
    CONSTRAINT chk_orders_items_non_empty_array CHECK (
      jsonb_typeof(order_items) = 'array' AND jsonb_array_length(order_items) > 0
    ),
  total_amount NUMERIC(10, 2) NOT NULL
    CONSTRAINT chk_orders_total_amount_positive CHECK (total_amount > 0),

  -- Fulfillment Status
  order_status TEXT NOT NULL DEFAULT 'Pending'
    CONSTRAINT chk_orders_status_valid CHECK (
      order_status IN (
        'Pending',
        'Confirmed',
        'Processing',
        'Shipped',
        'Delivered',
        'Cancelled'
      )
    ),

  -- Audit Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe migration if `public.orders` existed from an earlier schema version
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_number TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL;

-- 3. Indexes for Admin Retrieval, Customer History & Analytics
CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
  ON public.orders (order_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer_email_lower
  ON public.orders (lower(customer_email));

CREATE INDEX IF NOT EXISTS idx_orders_customer_id
  ON public.orders (customer_id);

CREATE INDEX IF NOT EXISTS idx_orders_items_gin
  ON public.orders USING GIN (order_items);

-- 4. Automatic `updated_at` Maintenance Triggers
CREATE OR REPLACE FUNCTION public.set_orders_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

-- 5. Row Level Security (RLS)
-- Enable RLS and grant NO policies to `anon` or general `authenticated` users.
-- Public visitors cannot read, list, modify, or delete any customer or order records directly.
-- All guest order submissions and admin queries run through the secure server-side
-- backend using SUPABASE_SERVICE_ROLE_KEY (which stays strictly on the server).
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.customers FROM anon;
REVOKE ALL ON TABLE public.customers FROM authenticated;
GRANT ALL ON TABLE public.customers TO service_role;

REVOKE ALL ON TABLE public.orders FROM anon;
REVOKE ALL ON TABLE public.orders FROM authenticated;
GRANT ALL ON TABLE public.orders TO service_role;

-- 6. Products Table (Dynamic Storefront Catalog managed from /admin)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
    CONSTRAINT chk_products_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  subtitle TEXT NOT NULL DEFAULT 'Extrait de Parfum',
  concentration TEXT NOT NULL DEFAULT '30% Pure Oil Concentration',
  olfactory_family TEXT NOT NULL DEFAULT 'Signature Extrait',
  price INTEGER NOT NULL
    CONSTRAINT chk_products_price_positive CHECK (price > 0),
  volume_label TEXT NOT NULL DEFAULT '50 ml',
  volume_ml INTEGER NOT NULL DEFAULT 50,
  sku TEXT NOT NULL,
  stock_count INTEGER NOT NULL DEFAULT 15
    CONSTRAINT chk_products_stock_non_negative CHECK (stock_count >= 0),
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  image_storage_path TEXT,
  surface_theme TEXT NOT NULL DEFAULT 'light'
    CONSTRAINT chk_products_surface_theme CHECK (surface_theme IN ('dark', 'light')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_created_at_asc
  ON public.products (created_at ASC);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_orders_updated_at();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.products FROM anon;
REVOKE ALL ON TABLE public.products FROM authenticated;
GRANT ALL ON TABLE public.products TO service_role;

-- Seed initial two signature IA Fragrance perfumes once (safe to re-run)
INSERT INTO public.products (
  slug,
  name,
  subtitle,
  concentration,
  olfactory_family,
  price,
  volume_label,
  volume_ml,
  sku,
  stock_count,
  description,
  image_url,
  surface_theme
)
VALUES
  (
    'black-wanted',
    'Black Wanted',
    'Extrait de Parfum',
    '30% Pure Oil Concentration',
    'Smoky Woody Amber',
    2199,
    '50 ml',
    50,
    'IA-BW-050',
    14,
    'Black Wanted opens with a sharp flash of roasted black cardamom and dry saffron threads before sinking into smoky Laotian oud, dark leather, and warm resinous ambergris. Built for magnetic after-dark poise, it wears like tailored obsidian wool.',
    '/assets/aistudio/Black_Wanted_Perfume_on_Golden_Marble_75541ccb.png',
    'dark'
  ),
  (
    'pink-lattafa',
    'Pink Lattafa',
    'Extrait de Parfum',
    '28% Pure Oil Concentration',
    'Velvet Floral Musk',
    2199,
    '50 ml',
    50,
    'IA-PL-050',
    18,
    'Pink Lattafa captures the quiet glow of golden hour on warm stone. Crisp pink peppercorn and white lychee lift an opulent heart of Damask rose and powdery iris butter, settling into creamy cashmere wood, ambrette musk, and Madagascar vanilla.',
    '/assets/aistudio/Pink_Lattafa_Perfume_on_Velvet_4b5ace88.png',
    'light'
  )
ON CONFLICT (slug) DO NOTHING;

-- 7. Supabase Storage Bucket for Admin Product Image Uploads
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 8. Server-Only Admin Credentials Store (used only if ADMIN_PASSWORD env var is unset)
CREATE TABLE IF NOT EXISTS public.admin_settings (
  key TEXT PRIMARY KEY,
  value_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_settings FROM anon;
REVOKE ALL ON TABLE public.admin_settings FROM authenticated;
GRANT ALL ON TABLE public.admin_settings TO service_role;


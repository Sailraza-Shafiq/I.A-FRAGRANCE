import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, {type NextFunction, type Request, type Response} from 'express';
import {FRAGRANCES} from './src/data/fragrances.ts';
import {
  createOrderInDatabase,
  createProductInDatabase,
  DatabaseConfigurationError,
  deleteOrderFromDatabase,
  deleteProductFromDatabase,
  getOrderWithCustomerHistory,
  getSupabaseConfigStatus,
  isSupabaseConfigured,
  listCustomersFromDatabase,
  listOrdersFromDatabase,
  listProductsFromDatabase,
  ORDER_STATUSES,
  type StoredProductRecord,
  updateOrderStatusInDatabase,
  updateProductInDatabase,
  uploadProductImageToStorage,
  type OrderItemPayload,
  type OrderStatus,
} from './server/supabaseAdmin.ts';

const PORT = Number(process.env.PORT ?? 3000);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_REGEX = /^\+?[\d\s\-().]{7,24}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface CatalogVariantEntry {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  volumeLabel: string;
  price: number;
  stockCount: number;
}

function getStaticFallbackProducts(): StoredProductRecord[] {
  return FRAGRANCES.map((product) => {
    const variant = product.variants[0];
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      subtitle: product.subtitle,
      concentration: product.concentration,
      olfactory_family: product.olfactoryFamily,
      price: variant.price,
      volume_label: variant.volumeLabel,
      volume_ml: variant.volumeMl,
      sku: variant.sku,
      stock_count: variant.stockCount,
      description: product.description,
      image_url: product.image,
      image_storage_path: null,
      surface_theme: product.surfaceTheme,
      created_at: new Date(0).toISOString(),
    };
  });
}

function buildCatalogVariantMapFromProducts(
  products: StoredProductRecord[]
): Map<string, CatalogVariantEntry> {
  const map = new Map<string, CatalogVariantEntry>();
  for (const product of products) {
    const volumeMl = Number(product.volume_ml || 50);
    const variantId = `${product.slug}-${volumeMl}`;
    const entry: CatalogVariantEntry = {
      productId: product.id,
      productName: product.name,
      variantId,
      sku: product.sku,
      volumeLabel: product.volume_label || `${volumeMl} ml`,
      price: Number(product.price),
      stockCount: Number(product.stock_count),
    };
    map.set(variantId, entry);
    map.set(product.id, entry);
    map.set(product.slug, entry);
  }
  return map;
}

async function loadAuthoritativeCatalogMap(): Promise<Map<string, CatalogVariantEntry>> {
  try {
    const {products} = await listProductsFromDatabase();
    if (products.length > 0) {
      return buildCatalogVariantMapFromProducts(products);
    }
  } catch {
    // Fall back to default catalog if products table or Supabase is not yet ready
  }
  return buildCatalogVariantMapFromProducts(getStaticFallbackProducts());
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function verifyImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Security middleware for /api/admin/* endpoints in this initial passwordless
 * preview version:
 * - Prevents browser/proxy caching of customer PII (`Cache-Control: no-store`).
 * - Verifies Same-Origin on state-changing requests (`PATCH`, `DELETE`) when
 *   `Origin` is present to block cross-site request forgery.
 * - Keeps SUPABASE_SERVICE_ROLE_KEY strictly on the server.
 *
 * IMPORTANT PRODUCTION NOTE:
 * Before deploying to production, add server-side admin authentication
 * (e.g., Supabase Auth with an admin allowlist or Bearer session verification)
 * to this middleware so `/api/admin/*` and `/admin` cannot be accessed by
 * unauthenticated visitors.
 */
function adminRouteSecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.origin;
    const forwardedHost = req.headers['x-forwarded-host'];
    const expectedHost = (
      Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost ?? req.headers.host ?? ''
    ).trim();

    if (origin && expectedHost) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== expectedHost) {
          res.status(403).json({error: 'Cross-origin admin mutation rejected.'});
          return;
        }
      } catch {
        res.status(403).json({error: 'Invalid Origin header.'});
        return;
      }
    }
  }

  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Product image upload route (10 MB JSON limit for base64 image payloads; strictly validated)
  app.post(
    '/api/admin/products/upload-image',
    adminRouteSecurityHeaders,
    express.json({limit: '10mb'}),
    async (req, res) => {
      try {
        const body = req.body as Record<string, unknown> | undefined;
        const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
        const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';

        if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            error: 'Unsupported image type. Please upload a JPG, PNG, or WebP image.',
          });
          return;
        }

        const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        if (!cleanedBase64 || cleanedBase64.length > 7_500_000) {
          res.status(400).json({
            error: 'Image file is missing or exceeds the 5 MB upload limit.',
          });
          return;
        }

        const buffer = Buffer.from(cleanedBase64, 'base64');
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
          res.status(400).json({
            error: 'Image file must be under 5 MB.',
          });
          return;
        }

        if (!verifyImageMagicBytes(buffer, mimeType)) {
          res.status(400).json({
            error: 'Uploaded file does not match a valid JPG, PNG, or WebP image.',
          });
          return;
        }

        const uploaded = await uploadProductImageToStorage({buffer, mimeType});
        res.status(201).json(uploaded);
      } catch (error) {
        if (error instanceof DatabaseConfigurationError) {
          res.status(503).json({error: error.message});
          return;
        }
        const message =
          error instanceof Error ? error.message : 'Unable to upload product image.';
        res.status(500).json({error: message});
      }
    }
  );

  app.use(express.json({limit: '64kb'}));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({error: 'Malformed JSON request payload.'});
      return;
    }
    next(err);
  });

  // Health Endpoint (exposes zero secrets)
  app.get('/api/health', (_req, res) => {
    const configStatus = getSupabaseConfigStatus();
    res.json({
      status: 'ok',
      supabaseConfigured: isSupabaseConfigured(),
      configIssue: configStatus.issue,
    });
  });

  // Public Storefront Products Endpoint (persisted Supabase catalog with safe fallback)
  app.get('/api/products', async (_req, res) => {
    try {
      const {products} = await listProductsFromDatabase();
      res.json({products, storage: 'supabase'});
    } catch {
      res.json({products: getStaticFallbackProducts(), storage: 'default'});
    }
  });

  // Public Guest Order Submission Endpoint (no customer login required)
  app.post('/api/orders', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({error: 'Invalid JSON request payload.'});
        return;
      }

      const customerName = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
      const customerPhone = typeof body.customer_phone === 'string' ? body.customer_phone.trim() : '';
      const customerEmail =
        typeof body.customer_email === 'string' ? body.customer_email.trim().toLowerCase() : '';
      const customerAddress =
        typeof body.customer_address === 'string' ? body.customer_address.trim() : '';
      const customerNotesRaw =
        typeof body.customer_notes === 'string' ? body.customer_notes.trim() : '';
      const customerNotes = customerNotesRaw.length > 0 ? customerNotesRaw.slice(0, 1000) : null;
      const idempotencyKey =
        typeof body.idempotency_key === 'string' ? body.idempotency_key.trim() : '';

      if (customerName.length < 2 || customerName.length > 160) {
        res.status(400).json({error: 'Please enter a valid full customer name (2–160 characters).'});
        return;
      }

      const phoneDigits = customerPhone.replace(/\D/g, '');
      if (
        !PHONE_ALLOWED_REGEX.test(customerPhone) ||
        phoneDigits.length < 7 ||
        phoneDigits.length > 15
      ) {
        res.status(400).json({error: 'Please enter a valid phone number (7–15 digits).'});
        return;
      }

      if (!EMAIL_REGEX.test(customerEmail) || customerEmail.length > 254) {
        res.status(400).json({error: 'Please enter a valid email address.'});
        return;
      }

      if (customerAddress.length < 10 || customerAddress.length > 500) {
        res
          .status(400)
          .json({error: 'Please enter a complete delivery address (at least 10 characters).'});
        return;
      }

      if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
        res.status(400).json({error: 'Missing or invalid idempotency_key.'});
        return;
      }

      const rawItems = body.items;
      if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 10) {
        res.status(400).json({error: 'Order must contain at least one valid fragrance item.'});
        return;
      }

      // Deduplicate & verify prices authoritatively against live server catalog
      const catalogMap = await loadAuthoritativeCatalogMap();
      const mergedByVariant = new Map<string, number>();
      for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') {
          res.status(400).json({error: 'Invalid item entry in order.'});
          return;
        }
        const entryObj = entry as Record<string, unknown>;
        const variantId = typeof entryObj.variant_id === 'string' ? entryObj.variant_id.trim() : '';
        const qtyRaw = Number(entryObj.quantity);

        if (!variantId || !Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > 20) {
          res
            .status(400)
            .json({error: 'Each item must have a valid variant_id and integer quantity.'});
          return;
        }

        const catalogItem = catalogMap.get(variantId);
        if (!catalogItem) {
          res.status(400).json({error: `Unknown fragrance variant: ${variantId}`});
          return;
        }

        const accumulated = (mergedByVariant.get(catalogItem.variantId) ?? 0) + qtyRaw;
        if (accumulated > catalogItem.stockCount) {
          res.status(400).json({
            error: `Requested quantity for ${catalogItem.productName} (${catalogItem.volumeLabel}) exceeds available stock (${catalogItem.stockCount}).`,
          });
          return;
        }
        mergedByVariant.set(catalogItem.variantId, accumulated);
      }

      const verifiedItems: OrderItemPayload[] = [];
      let verifiedTotalAmount = 0;

      for (const [variantId, quantity] of mergedByVariant.entries()) {
        const catalogItem = catalogMap.get(variantId)!;
        const lineTotal = catalogItem.price * quantity;
        verifiedTotalAmount += lineTotal;
        verifiedItems.push({
          product_id: catalogItem.productId,
          product_name: catalogItem.productName,
          variant_id: catalogItem.variantId,
          sku: catalogItem.sku,
          volume_label: catalogItem.volumeLabel,
          unit_price: catalogItem.price,
          quantity,
          line_total: lineTotal,
        });
      }

      const randomDigits = crypto.randomInt(100000, 999999);
      const orderNumber = `IA-${randomDigits}`;

      const {order, storage} = await createOrderInDatabase({
        order_number: orderNumber,
        idempotency_key: idempotencyKey,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        customer_address: customerAddress,
        customer_notes: customerNotes,
        order_items: verifiedItems,
        total_amount: verifiedTotalAmount,
      });

      if (!order || !order.id) {
        res.status(500).json({error: 'Order was not confirmed by the database. Please try again.'});
        return;
      }

      res.status(200).json({
        success: true,
        order: {
          id: order.id,
          order_number: order.order_number,
          customer_name: order.customer_name,
          customer_phone: order.customer_phone,
          customer_email: order.customer_email,
          customer_address: order.customer_address,
          customer_notes: order.customer_notes,
          order_items: order.order_items,
          total_amount: order.total_amount,
          order_status: order.order_status,
          created_at: order.created_at,
        },
        storage,
      });
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to submit order.';
      res.status(500).json({error: message});
    }
  });

  // Admin Order Retrieval Endpoint (Initial passwordless /admin workspace; server-side Supabase)
  app.get('/api/admin/orders', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;
      if (statusParam && !ORDER_STATUSES.includes(statusParam as OrderStatus)) {
        res.status(400).json({
          error: `Invalid status filter. Allowed values: ${ORDER_STATUSES.join(', ')}`,
        });
        return;
      }

      const parsedLimit = Number(req.query.limit ?? 100);
      const parsedOffset = Number(req.query.offset ?? 0);
      const limit = Number.isFinite(parsedLimit)
        ? Math.max(1, Math.min(200, Math.floor(parsedLimit)))
        : 100;
      const offset = Number.isFinite(parsedOffset) ? Math.max(0, Math.floor(parsedOffset)) : 0;

      const result = await listOrdersFromDatabase({
        status: statusParam as OrderStatus | undefined,
        limit,
        offset,
      });

      res.json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to retrieve orders.';
      res.status(500).json({error: message});
    }
  });

  // Admin Single Order Details + Same-Customer Order History Endpoint
  app.get('/api/admin/orders/:id', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const orderId = String(req.params.id ?? '').trim();
      if (!UUID_REGEX.test(orderId)) {
        res.status(400).json({error: 'Order id must be a valid UUID.'});
        return;
      }

      const detail = await getOrderWithCustomerHistory(orderId);
      if (!detail.order) {
        res.status(404).json({error: 'Order not found.'});
        return;
      }

      res.json(detail);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to retrieve order details.';
      res.status(500).json({error: message});
    }
  });

  // Admin Saved Customer Records Endpoint
  app.get('/api/admin/customers', adminRouteSecurityHeaders, async (_req, res) => {
    try {
      const result = await listCustomersFromDatabase();
      res.json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to retrieve customer records.';
      res.status(500).json({error: message});
    }
  });

  // Admin Order Status Update Endpoint
  app.patch('/api/admin/orders/:id/status', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const orderId = String(req.params.id ?? '').trim();
      if (!UUID_REGEX.test(orderId)) {
        res.status(400).json({error: 'Order id must be a valid UUID.'});
        return;
      }

      const body = req.body as Record<string, unknown> | undefined;
      const nextStatus = typeof body?.order_status === 'string' ? body.order_status.trim() : '';

      if (!ORDER_STATUSES.includes(nextStatus as OrderStatus)) {
        res.status(400).json({
          error: `Invalid order_status. Allowed values: ${ORDER_STATUSES.join(', ')}`,
        });
        return;
      }

      const result = await updateOrderStatusInDatabase(orderId, nextStatus as OrderStatus);
      if (!result.order) {
        res.status(404).json({error: 'Order not found.'});
        return;
      }

      res.json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to update order status.';
      res.status(500).json({error: message});
    }
  });

  // Admin Order Delete Endpoint
  app.delete('/api/admin/orders/:id', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const orderId = String(req.params.id ?? '').trim();
      if (!UUID_REGEX.test(orderId)) {
        res.status(400).json({error: 'Order id must be a valid UUID.'});
        return;
      }

      const result = await deleteOrderFromDatabase(orderId);
      if (!result.deletedId) {
        res.status(404).json({error: 'Order not found.'});
        return;
      }

      res.json({deletedId: result.deletedId});
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to delete order.';
      res.status(500).json({error: message});
    }
  });

  // Admin Products List Endpoint
  app.get('/api/admin/products', adminRouteSecurityHeaders, async (_req, res) => {
    try {
      const result = await listProductsFromDatabase();
      res.json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to load products.';
      res.status(500).json({error: message});
    }
  });

  // Admin Create Product Endpoint
  app.post('/api/admin/products', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({error: 'Invalid JSON request payload.'});
        return;
      }

      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const price = Number(body.price);
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
      const rawStock = body.stock_count === undefined || body.stock_count === null || body.stock_count === ''
        ? 15
        : Number(body.stock_count);
      const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
      const imageStoragePath =
        typeof body.image_storage_path === 'string' && body.image_storage_path.trim().startsWith('products/')
          ? body.image_storage_path.trim()
          : null;

      if (name.length < 2 || name.length > 120) {
        res.status(400).json({error: 'Perfume name must be between 2 and 120 characters.'});
        return;
      }

      if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
        res.status(400).json({error: 'Please enter a valid price in PKR (greater than 0).'});
        return;
      }

      if (!Number.isInteger(rawStock) || rawStock < 0 || rawStock > 100_000) {
        res.status(400).json({error: 'Stock quantity must be a whole number (0 or greater).'});
        return;
      }

      if (!isSafeImageUrl(imageUrl)) {
        res.status(400).json({error: 'Please upload a valid product image.'});
        return;
      }

      const result = await createProductInDatabase({
        name,
        price: Math.round(price),
        description,
        stock_count: rawStock,
        image_url: imageUrl,
        image_storage_path: imageStoragePath,
      });

      res.status(201).json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to add product.';
      res.status(500).json({error: message});
    }
  });

  // Admin Update Product Endpoint
  app.patch('/api/admin/products/:id', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const productId = String(req.params.id ?? '').trim();
      if (!UUID_REGEX.test(productId)) {
        res.status(400).json({error: 'Product id must be a valid UUID.'});
        return;
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({error: 'Invalid JSON request payload.'});
        return;
      }

      const updates: Parameters<typeof updateProductInDatabase>[1] = {};

      if (body.name !== undefined) {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (name.length < 2 || name.length > 120) {
          res.status(400).json({error: 'Perfume name must be between 2 and 120 characters.'});
          return;
        }
        updates.name = name;
      }

      if (body.price !== undefined) {
        const price = Number(body.price);
        if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
          res.status(400).json({error: 'Please enter a valid price in PKR (greater than 0).'});
          return;
        }
        updates.price = Math.round(price);
      }

      if (body.description !== undefined) {
        updates.description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
      }

      if (body.stock_count !== undefined) {
        const stockCount =
          body.stock_count === '' || body.stock_count === null ? 15 : Number(body.stock_count);
        if (!Number.isInteger(stockCount) || stockCount < 0 || stockCount > 100_000) {
          res.status(400).json({error: 'Stock quantity must be a whole number (0 or greater).'});
          return;
        }
        updates.stock_count = stockCount;
      }

      if (body.image_url !== undefined) {
        const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
        if (!isSafeImageUrl(imageUrl)) {
          res.status(400).json({error: 'Please provide a valid product image.'});
          return;
        }
        updates.image_url = imageUrl;
      }

      if (body.image_storage_path !== undefined) {
        updates.image_storage_path =
          typeof body.image_storage_path === 'string' &&
          body.image_storage_path.trim().startsWith('products/')
            ? body.image_storage_path.trim()
            : null;
      }

      const result = await updateProductInDatabase(productId, updates);
      if (!result.product) {
        res.status(404).json({error: 'Product not found.'});
        return;
      }

      res.json(result);
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to update product.';
      res.status(500).json({error: message});
    }
  });

  // Admin Delete Product Endpoint
  app.delete('/api/admin/products/:id', adminRouteSecurityHeaders, async (req, res) => {
    try {
      const productId = String(req.params.id ?? '').trim();
      if (!UUID_REGEX.test(productId)) {
        res.status(400).json({error: 'Product id must be a valid UUID.'});
        return;
      }

      const result = await deleteProductFromDatabase(productId);
      if (!result.deletedId) {
        res.status(404).json({error: 'Product not found.'});
        return;
      }

      res.json({deletedId: result.deletedId});
    } catch (error) {
      if (error instanceof DatabaseConfigurationError) {
        res.status(503).json({error: error.message});
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to delete product.';
      res.status(500).json({error: message});
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API endpoint not found.'});
  });

  // Mount Vite dev middleware in development or static dist assets in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IA Fragrance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IA Fragrance server:', err);
  process.exit(1);
});

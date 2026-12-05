import crypto from 'node:crypto';
import {FRAGRANCES} from '../src/data/fragrances.ts';
import {
  authenticateAdminPassword,
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  getAdminAuthState,
  recordFailedLoginAttempt,
  setupInitialAdminPassword,
} from './adminAuth.ts';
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
  type OrderItemPayload,
  type OrderStatus,
  type StoredProductRecord,
  updateOrderStatusInDatabase,
  updateProductInDatabase,
  uploadProductImageToStorage,
} from './supabaseAdmin.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_REGEX = /^\+?[\d\s\-().]{7,24}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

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

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

const ADMIN_NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
};

function normalizeApiPath(rawPathname: string): string {
  let pathname = rawPathname;
  if (pathname.startsWith('/.netlify/functions/api')) {
    pathname = '/api' + pathname.slice('/.netlify/functions/api'.length);
  }
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  return pathname;
}

function verifySameOriginForMutation(request: Request): string | null {
  if (request.method === 'GET' || request.method === 'HEAD') {
    return null;
  }
  const origin = request.headers.get('origin');
  const forwardedHost = request.headers.get('x-forwarded-host');
  const expectedHost = (forwardedHost ?? request.headers.get('host') ?? '').trim();
  if (!origin || !expectedHost) {
    return null;
  }
  try {
    const originHost = new URL(origin).host;
    if (originHost !== expectedHost) {
      return 'Cross-origin admin mutation rejected.';
    }
    return null;
  } catch {
    return 'Invalid Origin header.';
  }
}

async function readJsonBody(
  request: Request,
  maxBytes = 64 * 1024
): Promise<{ok: true; body: Record<string, unknown>} | {ok: false; status: number; error: string}> {
  try {
    const buffer = Buffer.from(await request.arrayBuffer());
    if (buffer.length > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: 'Request payload is too large.',
      };
    }
    if (buffer.length === 0) {
      return {ok: true, body: {}};
    }
    const parsed = JSON.parse(buffer.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid JSON request payload.',
      };
    }
    return {ok: true, body: parsed as Record<string, unknown>};
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Malformed JSON request payload.',
    };
  }
}

function resolveClientIp(request: Request, fallbackIp?: string): string {
  const netlifyIp = request.headers.get('x-nf-client-connection-ip');
  if (netlifyIp) return netlifyIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return fallbackIp || 'unknown';
}

function handleErrorResponse(
  error: unknown,
  fallbackMessage: string,
  extraHeaders: Record<string, string> = {}
): Response {
  if (error instanceof DatabaseConfigurationError) {
    return jsonResponse({error: error.message}, 503, extraHeaders);
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return jsonResponse({error: message}, 500, extraHeaders);
}

export async function handleApiRequest(
  request: Request,
  meta?: {clientIp?: string}
): Promise<Response> {
  const url = new URL(request.url, 'http://localhost');
  const pathname = normalizeApiPath(url.pathname);
  const method = request.method.toUpperCase();

  // 1. Public Health Endpoint
  if (method === 'GET' && pathname === '/api/health') {
    const configStatus = getSupabaseConfigStatus();
    return jsonResponse({
      status: 'ok',
      supabaseConfigured: isSupabaseConfigured(),
      configIssue: configStatus.issue,
    });
  }

  // 2. Public Storefront Products Endpoint
  if (method === 'GET' && pathname === '/api/products') {
    try {
      const {products} = await listProductsFromDatabase();
      return jsonResponse({products, storage: 'supabase'});
    } catch {
      return jsonResponse({products: getStaticFallbackProducts(), storage: 'default'});
    }
  }

  // 3. Public Guest Order Submission Endpoint
  if (method === 'POST' && pathname === '/api/orders') {
    try {
      const parsed = await readJsonBody(request, 64 * 1024);
      if (!parsed.ok) {
        return jsonResponse({error: parsed.error}, parsed.status);
      }
      const body = parsed.body;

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
        return jsonResponse(
          {error: 'Please enter a valid full customer name (2–160 characters).'},
          400
        );
      }

      const phoneDigits = customerPhone.replace(/\D/g, '');
      if (
        !PHONE_ALLOWED_REGEX.test(customerPhone) ||
        phoneDigits.length < 7 ||
        phoneDigits.length > 15
      ) {
        return jsonResponse({error: 'Please enter a valid phone number (7–15 digits).'}, 400);
      }

      if (!EMAIL_REGEX.test(customerEmail) || customerEmail.length > 254) {
        return jsonResponse({error: 'Please enter a valid email address.'}, 400);
      }

      if (customerAddress.length < 10 || customerAddress.length > 500) {
        return jsonResponse(
          {error: 'Please enter a complete delivery address (at least 10 characters).'},
          400
        );
      }

      if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
        return jsonResponse({error: 'Missing or invalid idempotency_key.'}, 400);
      }

      const rawItems = body.items;
      if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 10) {
        return jsonResponse(
          {error: 'Order must contain at least one valid fragrance item.'},
          400
        );
      }

      const catalogMap = await loadAuthoritativeCatalogMap();
      const mergedByVariant = new Map<string, number>();

      for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') {
          return jsonResponse({error: 'Invalid item entry in order.'}, 400);
        }
        const entryObj = entry as Record<string, unknown>;
        const variantId = typeof entryObj.variant_id === 'string' ? entryObj.variant_id.trim() : '';
        const qtyRaw = Number(entryObj.quantity);

        if (!variantId || !Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > 20) {
          return jsonResponse(
            {error: 'Each item must have a valid variant_id and integer quantity.'},
            400
          );
        }

        const catalogItem = catalogMap.get(variantId);
        if (!catalogItem) {
          return jsonResponse({error: `Unknown fragrance variant: ${variantId}`}, 400);
        }

        const accumulated = (mergedByVariant.get(catalogItem.variantId) ?? 0) + qtyRaw;
        if (accumulated > catalogItem.stockCount) {
          return jsonResponse(
            {
              error: `Requested quantity for ${catalogItem.productName} (${catalogItem.volumeLabel}) exceeds available stock (${catalogItem.stockCount}).`,
            },
            400
          );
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
        return jsonResponse(
          {error: 'Order was not confirmed by the database. Please try again.'},
          500
        );
      }

      return jsonResponse({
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
      return handleErrorResponse(error, 'Unable to submit order.');
    }
  }

  // 4. Protected Admin API Routes (/api/admin/*)
  if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
    const originError = verifySameOriginForMutation(request);
    if (originError) {
      return jsonResponse({error: originError}, 403, ADMIN_NO_STORE_HEADERS);
    }

    const clientIp = resolveClientIp(request, meta?.clientIp);

    // Admin Auth Status
    if (method === 'GET' && pathname === '/api/admin/auth/status') {
      const authState = await getAdminAuthState(request.headers.get('authorization'));
      return jsonResponse(authState, 200, ADMIN_NO_STORE_HEADERS);
    }

    // First-Run Admin Setup (available only if ADMIN_PASSWORD env var is unset and unclaimed)
    if (method === 'POST' && pathname === '/api/admin/auth/setup') {
      const rateLimit = checkLoginRateLimit(clientIp);
      if (!rateLimit.allowed) {
        return jsonResponse(
          {error: 'Too many attempts. Please try again later.'},
          429,
          {
            ...ADMIN_NO_STORE_HEADERS,
            'Retry-After': String(rateLimit.retryAfterSec ?? 60),
          }
        );
      }

      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) {
        return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
      }

      const password = typeof parsed.body.password === 'string' ? parsed.body.password : '';
      try {
        const result = await setupInitialAdminPassword(password);
        clearFailedLoginAttempts(clientIp);
        return jsonResponse(
          {
            token: result.token,
            expiresAt: result.expiresAt,
            mode: result.mode,
          },
          200,
          ADMIN_NO_STORE_HEADERS
        );
      } catch (error) {
        recordFailedLoginAttempt(clientIp);
        const message =
          error instanceof Error ? error.message : 'Unable to complete admin setup.';
        const status = message.includes('between 8') ? 400 : 403;
        return jsonResponse({error: message}, status, ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Login
    if (method === 'POST' && pathname === '/api/admin/auth/login') {
      const rateLimit = checkLoginRateLimit(clientIp);
      if (!rateLimit.allowed) {
        return jsonResponse(
          {error: 'Too many failed sign-in attempts. Please wait before trying again.'},
          429,
          {
            ...ADMIN_NO_STORE_HEADERS,
            'Retry-After': String(rateLimit.retryAfterSec ?? 60),
          }
        );
      }

      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) {
        return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
      }

      const password = typeof parsed.body.password === 'string' ? parsed.body.password : '';
      const result = await authenticateAdminPassword(password);
      if (!result.ok || !result.token) {
        recordFailedLoginAttempt(clientIp);
        const status = result.mode === 'setup_required' ? 400 : 401;
        return jsonResponse(
          {error: result.error || 'Invalid admin password.', mode: result.mode},
          status,
          ADMIN_NO_STORE_HEADERS
        );
      }

      clearFailedLoginAttempts(clientIp);
      return jsonResponse(
        {
          token: result.token,
          expiresAt: result.expiresAt,
          mode: result.mode,
        },
        200,
        ADMIN_NO_STORE_HEADERS
      );
    }

    // Admin Logout
    if (method === 'POST' && pathname === '/api/admin/auth/logout') {
      return jsonResponse({ok: true}, 200, ADMIN_NO_STORE_HEADERS);
    }

    // Enforce authenticated Bearer session for ALL remaining /api/admin/* endpoints
    const authState = await getAdminAuthState(request.headers.get('authorization'));
    if (!authState.authenticated) {
      return jsonResponse(
        {
          error:
            authState.mode === 'setup_required'
              ? 'Admin password setup required.'
              : 'Admin authentication required. Please sign in.',
          mode: authState.mode,
        },
        401,
        ADMIN_NO_STORE_HEADERS
      );
    }

    // Admin Orders List
    if (method === 'GET' && pathname === '/api/admin/orders') {
      try {
        const statusParam = url.searchParams.get('status')?.trim() || undefined;
        if (statusParam && !ORDER_STATUSES.includes(statusParam as OrderStatus)) {
          return jsonResponse(
            {error: `Invalid status filter. Allowed values: ${ORDER_STATUSES.join(', ')}`},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        const parsedLimit = Number(url.searchParams.get('limit') ?? 100);
        const parsedOffset = Number(url.searchParams.get('offset') ?? 0);
        const limit = Number.isFinite(parsedLimit)
          ? Math.max(1, Math.min(200, Math.floor(parsedLimit)))
          : 100;
        const offset = Number.isFinite(parsedOffset) ? Math.max(0, Math.floor(parsedOffset)) : 0;

        const result = await listOrdersFromDatabase({
          status: statusParam as OrderStatus | undefined,
          limit,
          offset,
        });
        return jsonResponse(result, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Failed to retrieve orders.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Single Order Detail
    const orderDetailMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (method === 'GET' && orderDetailMatch) {
      try {
        const orderId = decodeURIComponent(orderDetailMatch[1]).trim();
        if (!UUID_REGEX.test(orderId)) {
          return jsonResponse({error: 'Order id must be a valid UUID.'}, 400, ADMIN_NO_STORE_HEADERS);
        }
        const detail = await getOrderWithCustomerHistory(orderId);
        if (!detail.order) {
          return jsonResponse({error: 'Order not found.'}, 404, ADMIN_NO_STORE_HEADERS);
        }
        return jsonResponse(detail, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Failed to retrieve order details.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Order Status Update
    const orderStatusMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
    if (method === 'PATCH' && orderStatusMatch) {
      try {
        const orderId = decodeURIComponent(orderStatusMatch[1]).trim();
        if (!UUID_REGEX.test(orderId)) {
          return jsonResponse({error: 'Order id must be a valid UUID.'}, 400, ADMIN_NO_STORE_HEADERS);
        }

        const parsed = await readJsonBody(request, 16 * 1024);
        if (!parsed.ok) {
          return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
        }

        const nextStatus =
          typeof parsed.body.order_status === 'string' ? parsed.body.order_status.trim() : '';
        if (!ORDER_STATUSES.includes(nextStatus as OrderStatus)) {
          return jsonResponse(
            {error: `Invalid order_status. Allowed values: ${ORDER_STATUSES.join(', ')}`},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        const result = await updateOrderStatusInDatabase(orderId, nextStatus as OrderStatus);
        if (!result.order) {
          return jsonResponse({error: 'Order not found.'}, 404, ADMIN_NO_STORE_HEADERS);
        }
        return jsonResponse(result, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Failed to update order status.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Delete Order
    if (method === 'DELETE' && orderDetailMatch) {
      try {
        const orderId = decodeURIComponent(orderDetailMatch[1]).trim();
        if (!UUID_REGEX.test(orderId)) {
          return jsonResponse({error: 'Order id must be a valid UUID.'}, 400, ADMIN_NO_STORE_HEADERS);
        }
        const result = await deleteOrderFromDatabase(orderId);
        if (!result.deletedId) {
          return jsonResponse({error: 'Order not found.'}, 404, ADMIN_NO_STORE_HEADERS);
        }
        return jsonResponse({deletedId: result.deletedId}, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Failed to delete order.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Customers Directory
    if (method === 'GET' && pathname === '/api/admin/customers') {
      try {
        const result = await listCustomersFromDatabase();
        return jsonResponse(result, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(
          error,
          'Failed to retrieve customer records.',
          ADMIN_NO_STORE_HEADERS
        );
      }
    }

    // Admin Product Image Upload (supports raw binary image/* or JSON base64)
    if (method === 'POST' && pathname === '/api/admin/products/upload-image') {
      try {
        const contentTypeHeader = (request.headers.get('content-type') || '').toLowerCase();
        const baseMimeType = contentTypeHeader.split(';')[0].trim();

        let mimeType = '';
        let buffer: Buffer;

        if (ALLOWED_IMAGE_MIME_TYPES.has(baseMimeType)) {
          mimeType = baseMimeType;
          buffer = Buffer.from(await request.arrayBuffer());
        } else {
          const parsed = await readJsonBody(request, 8 * 1024 * 1024);
          if (!parsed.ok) {
            return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
          }
          mimeType =
            typeof parsed.body.mimeType === 'string'
              ? parsed.body.mimeType.trim().toLowerCase()
              : '';
          const rawBase64 =
            typeof parsed.body.imageBase64 === 'string' ? parsed.body.imageBase64.trim() : '';

          if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
            return jsonResponse(
              {error: 'Unsupported image type. Please upload a JPG, PNG, or WebP image.'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
          }

          const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          if (!cleanedBase64 || cleanedBase64.length > 7_500_000) {
            return jsonResponse(
              {error: 'Image file is missing or exceeds the 4 MB serverless upload limit.'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
          }
          buffer = Buffer.from(cleanedBase64, 'base64');
        }

        if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
          return jsonResponse(
            {error: 'Unsupported image type. Please upload a JPG, PNG, or WebP image.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
          return jsonResponse(
            {error: 'Image file must be under 4.5 MB.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        if (!verifyImageMagicBytes(buffer, mimeType)) {
          return jsonResponse(
            {error: 'Uploaded file does not match a valid JPG, PNG, or WebP image.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        const uploaded = await uploadProductImageToStorage({buffer, mimeType});
        return jsonResponse(uploaded, 201, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(
          error,
          'Unable to upload product image.',
          ADMIN_NO_STORE_HEADERS
        );
      }
    }

    // Admin Products List
    if (method === 'GET' && pathname === '/api/admin/products') {
      try {
        const result = await listProductsFromDatabase();
        return jsonResponse(result, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Failed to load products.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Create Product
    if (method === 'POST' && pathname === '/api/admin/products') {
      try {
        const parsed = await readJsonBody(request, 64 * 1024);
        if (!parsed.ok) {
          return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
        }
        const body = parsed.body;

        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const price = Number(body.price);
        const description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
        const rawStock =
          body.stock_count === undefined || body.stock_count === null || body.stock_count === ''
            ? 15
            : Number(body.stock_count);
        const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
        const imageStoragePath =
          typeof body.image_storage_path === 'string' &&
          body.image_storage_path.trim().startsWith('products/')
            ? body.image_storage_path.trim()
            : null;

        if (name.length < 2 || name.length > 120) {
          return jsonResponse(
            {error: 'Perfume name must be between 2 and 120 characters.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
          return jsonResponse(
            {error: 'Please enter a valid price in PKR (greater than 0).'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        if (!Number.isInteger(rawStock) || rawStock < 0 || rawStock > 100_000) {
          return jsonResponse(
            {error: 'Stock quantity must be a whole number (0 or greater).'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        if (!isSafeImageUrl(imageUrl)) {
          return jsonResponse(
            {error: 'Please upload a valid product image.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        const result = await createProductInDatabase({
          name,
          price: Math.round(price),
          description,
          stock_count: rawStock,
          image_url: imageUrl,
          image_storage_path: imageStoragePath,
        });
        return jsonResponse(result, 201, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Unable to add product.', ADMIN_NO_STORE_HEADERS);
      }
    }

    // Admin Update / Delete Product
    const productMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
    if (method === 'PATCH' && productMatch) {
      try {
        const productId = decodeURIComponent(productMatch[1]).trim();
        if (!UUID_REGEX.test(productId)) {
          return jsonResponse(
            {error: 'Product id must be a valid UUID.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }

        const parsed = await readJsonBody(request, 64 * 1024);
        if (!parsed.ok) {
          return jsonResponse({error: parsed.error}, parsed.status, ADMIN_NO_STORE_HEADERS);
        }
        const body = parsed.body;
        const updates: Parameters<typeof updateProductInDatabase>[1] = {};

        if (body.name !== undefined) {
          const name = typeof body.name === 'string' ? body.name.trim() : '';
          if (name.length < 2 || name.length > 120) {
            return jsonResponse(
              {error: 'Perfume name must be between 2 and 120 characters.'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
          }
          updates.name = name;
        }

        if (body.price !== undefined) {
          const price = Number(body.price);
          if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
            return jsonResponse(
              {error: 'Please enter a valid price in PKR (greater than 0).'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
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
            return jsonResponse(
              {error: 'Stock quantity must be a whole number (0 or greater).'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
          }
          updates.stock_count = stockCount;
        }

        if (body.image_url !== undefined) {
          const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
          if (!isSafeImageUrl(imageUrl)) {
            return jsonResponse(
              {error: 'Please provide a valid product image.'},
              400,
              ADMIN_NO_STORE_HEADERS
            );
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
          return jsonResponse({error: 'Product not found.'}, 404, ADMIN_NO_STORE_HEADERS);
        }
        return jsonResponse(result, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Unable to update product.', ADMIN_NO_STORE_HEADERS);
      }
    }

    if (method === 'DELETE' && productMatch) {
      try {
        const productId = decodeURIComponent(productMatch[1]).trim();
        if (!UUID_REGEX.test(productId)) {
          return jsonResponse(
            {error: 'Product id must be a valid UUID.'},
            400,
            ADMIN_NO_STORE_HEADERS
          );
        }
        const result = await deleteProductFromDatabase(productId);
        if (!result.deletedId) {
          return jsonResponse({error: 'Product not found.'}, 404, ADMIN_NO_STORE_HEADERS);
        }
        return jsonResponse({deletedId: result.deletedId}, 200, ADMIN_NO_STORE_HEADERS);
      } catch (error) {
        return handleErrorResponse(error, 'Unable to delete product.', ADMIN_NO_STORE_HEADERS);
      }
    }
  }

  return jsonResponse({error: 'API endpoint not found.'}, 404);
}

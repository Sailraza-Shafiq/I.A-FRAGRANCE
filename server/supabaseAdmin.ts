import crypto from 'node:crypto';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderItemPayload {
  product_id: string;
  product_name: string;
  variant_id: string;
  sku: string;
  volume_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface CreateOrderInput {
  order_number: string;
  idempotency_key: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  customer_notes: string | null;
  order_items: OrderItemPayload[];
  total_amount: number;
}

export interface StoredOrderRecord {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  customer_notes: string | null;
  order_items: OrderItemPayload[];
  total_amount: number;
  order_status: OrderStatus;
  created_at: string;
  updated_at?: string;
}

export interface CustomerRecord {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}

export interface OrderStatusCounts {
  total: number;
  total_sales: number;
  Pending: number;
  Confirmed: number;
  Processing: number;
  Shipped: number;
  Delivered: number;
  Cancelled: number;
}

export interface StoredProductRecord {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  concentration: string;
  olfactory_family: string;
  price: number;
  volume_label: string;
  volume_ml: number;
  sku: string;
  stock_count: number;
  description: string;
  image_url: string;
  image_storage_path: string | null;
  surface_theme: 'dark' | 'light';
  created_at: string;
  updated_at?: string;
}

export interface CreateProductInput {
  name: string;
  price: number;
  description: string;
  stock_count: number;
  image_url: string;
  image_storage_path: string | null;
}

export interface UpdateProductInput {
  name?: string;
  price?: number;
  description?: string;
  stock_count?: number;
  image_url?: string;
  image_storage_path?: string | null;
}

export const PRODUCT_IMAGES_BUCKET = 'product-images';

export class DatabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigurationError';
  }
}

const ORDER_SELECT_COLUMNS = '*';

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (/^MY_[A-Z0-9_]+$/.test(val)) {
    return '';
  }
  return val;
}

function isApiKeyLike(value: string): boolean {
  return value.startsWith('sb_') || value.startsWith('eyJ');
}

function tryExtractSupabaseUrlFromJwt(token: string): string | null {
  if (!token.startsWith('eyJ')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as {iss?: unknown; ref?: unknown};
    if (
      typeof payload.ref === 'string' &&
      /^[a-z0-9]{12,32}$/i.test(payload.ref) &&
      (payload.iss === undefined || String(payload.iss).toLowerCase().includes('supabase'))
    ) {
      return `https://${payload.ref}.supabase.co`;
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeSupabaseUrl(raw: string | undefined): string | null {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return null;

  if (isApiKeyLike(cleaned)) {
    return null;
  }

  const withProtocol =
    /^https?:\/\//i.test(cleaned)
      ? cleaned
      : cleaned.includes('.')
        ? `https://${cleaned}`
        : '';

  if (!withProtocol) return null;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function tryExtractJwtRole(token: string): string | null {
  if (!token.startsWith('eyJ')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as {role?: unknown};
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

function tryExtractSupabaseUrlFromDbString(dbUrl: string | undefined): string | null {
  const cleaned = cleanEnvValue(dbUrl);
  if (!cleaned) return null;
  const match = cleaned.match(/db\.([a-z0-9]{12,32})\.supabase\.co/i);
  return match ? `https://${match[1]}.supabase.co` : null;
}

function resolveSupabaseCredentials(): {url: string | null; serviceKey: string; issue: string | null} {
  let rawUrl = cleanEnvValue(process.env.SUPABASE_URL);
  let rawKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  // Recover automatically if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY were swapped
  if (isApiKeyLike(rawUrl) && normalizeSupabaseUrl(rawKey)) {
    const swappedUrl = rawKey;
    const swappedKey = rawUrl;
    rawUrl = swappedUrl;
    rawKey = swappedKey;
  }

  let url = normalizeSupabaseUrl(rawUrl);

  // Check common fallback URL env vars if SUPABASE_URL was mistakenly given an API key
  if (!url) {
    const fallbackUrlCandidates = [
      process.env.SUPABASE_PROJECT_URL,
      process.env.SUPABASE_API_URL,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.VITE_SUPABASE_URL,
      process.env.REACT_APP_SUPABASE_URL,
    ];
    for (const candidate of fallbackUrlCandidates) {
      const normalized = normalizeSupabaseUrl(candidate);
      if (normalized) {
        url = normalized;
        break;
      }
    }
  }

  if (!url) {
    url =
      tryExtractSupabaseUrlFromDbString(process.env.DATABASE_URL) ||
      tryExtractSupabaseUrlFromDbString(process.env.SUPABASE_DB_URL);
  }

  // Last-resort recovery: if a Supabase JWT was pasted in SUPABASE_URL, derive https://<ref>.supabase.co
  if (!url && rawUrl.startsWith('eyJ')) {
    url = tryExtractSupabaseUrlFromJwt(rawUrl);
  }
  if (!url && rawKey.startsWith('eyJ')) {
    url = tryExtractSupabaseUrlFromJwt(rawKey);
  }

  if (!rawUrl && !url) {
    return {
      url: null,
      serviceKey: rawKey,
      issue:
        'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server secrets.',
    };
  }

  if (!url && isApiKeyLike(rawUrl)) {
    return {
      url: null,
      serviceKey: rawKey,
      issue:
        'Invalid SUPABASE_URL: an API key was entered instead of your Supabase Project URL (expected https://<project-ref>.supabase.co). Please update SUPABASE_URL in Settings -> Secrets.',
    };
  }

  if (!url) {
    return {
      url: null,
      serviceKey: rawKey,
      issue: 'Invalid SUPABASE_URL format. Expected https://<project-ref>.supabase.co',
    };
  }

  if (!rawKey) {
    return {
      url,
      serviceKey: '',
      issue:
        'Supabase service role key is missing. Set SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets.',
    };
  }

  if (rawKey.startsWith('sb_publishable_') || tryExtractJwtRole(rawKey) === 'anon') {
    return {
      url,
      serviceKey: rawKey,
      issue:
        'Invalid SUPABASE_SERVICE_ROLE_KEY: a public/anon key was provided instead of the secret service_role key. Please update SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets.',
    };
  }

  return {url, serviceKey: rawKey, issue: null};
}

export function isSupabaseConfigured(): boolean {
  const {url, serviceKey, issue} = resolveSupabaseCredentials();
  return Boolean(url && serviceKey && !issue);
}

export function getSupabaseConfigStatus(): {configured: boolean; issue: string | null} {
  const {url, serviceKey, issue} = resolveSupabaseCredentials();
  return {
    configured: Boolean(url && serviceKey && !issue),
    issue,
  };
}

function requireSupabaseAdminClient(): SupabaseClient {
  const {url, serviceKey, issue} = resolveSupabaseCredentials();
  if (issue || !url || !serviceKey) {
    throw new DatabaseConfigurationError(
      issue ||
        'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server secrets.'
    );
  }

  const configKey = `${url}|${serviceKey.slice(0, 8)}`;
  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedConfigKey = configKey;
  }

  return cachedClient;
}

function isMissingRelationOrColumn(error: {code?: string; message?: string}): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === 'PGRST204' ||
    error.code === '42P01' ||
    error.code === '42703'
  );
}

function throwIfMissingTable(error: {code?: string; message: string}, tableName = 'orders') {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    throw new DatabaseConfigurationError(
      `The Supabase "${tableName}" table was not found. Please run supabase/schema.sql in your Supabase SQL Editor.`
    );
  }
  if (error.code === '42501') {
    throw new DatabaseConfigurationError(
      `Supabase denied access to "${tableName}" (RLS/permissions). Confirm SUPABASE_SERVICE_ROLE_KEY is your secret service_role key and run supabase/schema.sql.`
    );
  }
}

/**
 * Automatically saves or refreshes the customer's profile in `public.customers`
 * and recalculates their order count / lifetime spend from `public.orders`.
 * Gracefully no-ops if the optional `public.customers` table hasn't been migrated yet.
 */
async function syncCustomerRecordByEmail(
  client: SupabaseClient,
  customerEmail: string,
  latestDetails?: {
    customer_name: string;
    customer_phone: string;
    customer_address: string;
  }
): Promise<string | null> {
  const normalizedEmail = customerEmail.trim().toLowerCase();
  if (!normalizedEmail) return null;

  try {
    const {data: customerOrders, error: ordersError} = await client
      .from('orders')
      .select('customer_name, customer_phone, customer_address, total_amount, order_status, created_at')
      .ilike('customer_email', normalizedEmail)
      .order('created_at', {ascending: false});

    if (ordersError) return null;

    const orderList = customerOrders ?? [];
    const totalOrders = orderList.length;
    const totalSpent = orderList.reduce((sum, row) => {
      if (String(row.order_status) === 'Cancelled') return sum;
      return sum + Number(row.total_amount ?? 0);
    }, 0);
    const lastOrderAt = orderList[0]?.created_at ? String(orderList[0].created_at) : null;

    const profileSource = latestDetails ?? (orderList[0]
      ? {
          customer_name: String(orderList[0].customer_name),
          customer_phone: String(orderList[0].customer_phone),
          customer_address: String(orderList[0].customer_address),
        }
      : null);

    const {data: existingCustomer, error: lookupError} = await client
      .from('customers')
      .select('id')
      .ilike('customer_email', normalizedEmail)
      .maybeSingle();

    if (lookupError) {
      if (isMissingRelationOrColumn(lookupError)) return null;
      return null;
    }

    if (existingCustomer?.id) {
      const updatePayload: Record<string, unknown> = {
        total_orders: totalOrders,
        total_spent: totalSpent,
        last_order_at: lastOrderAt,
      };
      if (profileSource) {
        updatePayload.customer_name = profileSource.customer_name;
        updatePayload.customer_phone = profileSource.customer_phone;
        updatePayload.customer_address = profileSource.customer_address;
      }
      await client.from('customers').update(updatePayload).eq('id', existingCustomer.id);
      return String(existingCustomer.id);
    }

    if (!profileSource) return null;

    const {data: inserted, error: insertError} = await client
      .from('customers')
      .insert({
        customer_email: normalizedEmail,
        customer_name: profileSource.customer_name,
        customer_phone: profileSource.customer_phone,
        customer_address: profileSource.customer_address,
        total_orders: totalOrders,
        total_spent: totalSpent,
        last_order_at: lastOrderAt,
      })
      .select('id')
      .maybeSingle();

    if (insertError) return null;
    return inserted?.id ? String(inserted.id) : null;
  } catch {
    return null;
  }
}

export async function createOrderInDatabase(
  input: CreateOrderInput
): Promise<{order: StoredOrderRecord; storage: 'supabase'}> {
  const client = requireSupabaseAdminClient();

  const insertPayload: Record<string, unknown> = {
    order_number: input.order_number,
    idempotency_key: input.idempotency_key,
    customer_name: input.customer_name,
    customer_phone: input.customer_phone,
    customer_email: input.customer_email,
    customer_address: input.customer_address,
    customer_notes: input.customer_notes,
    order_items: input.order_items,
    total_amount: input.total_amount,
    order_status: 'Pending',
  };

  let {data, error} = await client
    .from('orders')
    .insert(insertPayload)
    .select(ORDER_SELECT_COLUMNS)
    .single();

  // Fallback for legacy orders tables missing order_number and/or idempotency_key columns
  if (error && (error.code === 'PGRST204' || error.code === '42703')) {
    const retryPayload = {...insertPayload};
    let shouldRetry = false;
    if (error.message.includes('idempotency_key')) {
      delete retryPayload.idempotency_key;
      shouldRetry = true;
    }
    if (error.message.includes('order_number')) {
      delete retryPayload.order_number;
      shouldRetry = true;
    }
    if (shouldRetry) {
      const retry = await client
        .from('orders')
        .insert(retryPayload)
        .select(ORDER_SELECT_COLUMNS)
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  // Handle unique constraint violation: idempotency replay OR rare order_number collision
  if (error && error.code === '23505') {
    const {data: existing, error: fetchError} = await client
      .from('orders')
      .select(ORDER_SELECT_COLUMNS)
      .eq('idempotency_key', input.idempotency_key)
      .maybeSingle();

    if (!fetchError && existing) {
      return {
        order: normalizeSupabaseRow(existing),
        storage: 'supabase',
      };
    }

    if (error.message.includes('order_number')) {
      const regeneratedPayload = {
        ...insertPayload,
        order_number: `IA-${crypto.randomInt(100000, 999999)}`,
      };
      const retry = await client
        .from('orders')
        .insert(regeneratedPayload)
        .select(ORDER_SELECT_COLUMNS)
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  if (error) {
    throwIfMissingTable(error);
    throw new Error(`Failed to persist order in Supabase: ${error.message}`);
  }

  if (!data || !data.id) {
    throw new Error('Supabase did not return the inserted order record.');
  }

  const createdOrder = normalizeSupabaseRow(data);

  // Sync customer profile in `public.customers` and attach `customer_id` when available
  const customerId = await syncCustomerRecordByEmail(client, input.customer_email, {
    customer_name: input.customer_name,
    customer_phone: input.customer_phone,
    customer_address: input.customer_address,
  });

  if (customerId) {
    await client
      .from('orders')
      .update({customer_id: customerId})
      .eq('id', createdOrder.id);
    createdOrder.customer_id = customerId;
  }

  return {
    order: createdOrder,
    storage: 'supabase',
  };
}

export async function listOrdersFromDatabase(options: {
  status?: OrderStatus;
  limit: number;
  offset: number;
}): Promise<{
  orders: StoredOrderRecord[];
  total: number;
  counts: OrderStatusCounts;
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();

  let query = client
    .from('orders')
    .select(ORDER_SELECT_COLUMNS, {count: 'exact'})
    .order('created_at', {ascending: false})
    .range(options.offset, options.offset + options.limit - 1);

  if (options.status) {
    query = query.eq('order_status', options.status);
  }

  const [{data, error, count}, {data: summaryRows, error: statusError}] = await Promise.all([
    query,
    client.from('orders').select('order_status, total_amount'),
  ]);

  if (error) {
    throwIfMissingTable(error);
    throw new Error(`Failed to retrieve orders from Supabase: ${error.message}`);
  }

  if (statusError) {
    throwIfMissingTable(statusError);
    throw new Error(`Failed to compute order counts from Supabase: ${statusError.message}`);
  }

  const counts: OrderStatusCounts = {
    total: 0,
    total_sales: 0,
    Pending: 0,
    Confirmed: 0,
    Processing: 0,
    Shipped: 0,
    Delivered: 0,
    Cancelled: 0,
  };

  for (const row of summaryRows ?? []) {
    const st = String(row.order_status) as OrderStatus;
    const amt = Number(row.total_amount ?? 0);
    counts.total += 1;
    if (st !== 'Cancelled' && Number.isFinite(amt)) {
      counts.total_sales += amt;
    }
    if (ORDER_STATUSES.includes(st)) {
      counts[st] += 1;
    }
  }

  return {
    orders: (data ?? []).map(normalizeSupabaseRow),
    total: count ?? 0,
    counts,
    storage: 'supabase',
  };
}

export async function getOrderWithCustomerHistory(orderId: string): Promise<{
  order: StoredOrderRecord | null;
  customer_orders: StoredOrderRecord[];
  customer_summary: {
    customer_id: string | null;
    total_orders: number;
    total_spent: number;
  };
}> {
  const client = requireSupabaseAdminClient();

  const {data, error} = await client
    .from('orders')
    .select(ORDER_SELECT_COLUMNS)
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    throwIfMissingTable(error);
    throw new Error(`Failed to fetch order details from Supabase: ${error.message}`);
  }

  if (!data) {
    return {
      order: null,
      customer_orders: [],
      customer_summary: {customer_id: null, total_orders: 0, total_spent: 0},
    };
  }

  const order = normalizeSupabaseRow(data);
  const normalizedEmail = order.customer_email.trim().toLowerCase();

  // Fetch all orders from this customer by matching email (or phone fallback)
  const {data: historyRows, error: historyError} = await client
    .from('orders')
    .select(ORDER_SELECT_COLUMNS)
    .ilike('customer_email', normalizedEmail)
    .order('created_at', {ascending: false});

  if (historyError) {
    throwIfMissingTable(historyError);
    throw new Error(`Failed to fetch customer order history: ${historyError.message}`);
  }

  const allCustomerOrders = (historyRows ?? []).map(normalizeSupabaseRow);
  const totalSpent = allCustomerOrders.reduce((sum, entry) => {
    if (entry.order_status === 'Cancelled') return sum;
    return sum + Number(entry.total_amount || 0);
  }, 0);

  let customerId: string | null = null;
  const {data: customerRow, error: customerErr} = await client
    .from('customers')
    .select('id')
    .ilike('customer_email', normalizedEmail)
    .maybeSingle();

  if (!customerErr && customerRow?.id) {
    customerId = String(customerRow.id);
  }

  return {
    order,
    customer_orders: allCustomerOrders.filter((entry) => entry.id !== order.id),
    customer_summary: {
      customer_id: customerId,
      total_orders: allCustomerOrders.length,
      total_spent: totalSpent,
    },
  };
}

export async function listCustomersFromDatabase(): Promise<{
  customers: CustomerRecord[];
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();

  // Read all orders so customer records are always complete and up to date
  // even for orders placed before `public.customers` existed.
  const {data: orderRows, error: ordersError} = await client
    .from('orders')
    .select(
      'customer_name, customer_phone, customer_email, customer_address, total_amount, order_status, created_at'
    )
    .order('created_at', {ascending: false});

  if (ordersError) {
    throwIfMissingTable(ordersError);
    throw new Error(`Failed to load customer records from Supabase: ${ordersError.message}`);
  }

  const {data: savedCustomers, error: savedError} = await client
    .from('customers')
    .select('id, customer_email, created_at');

  const savedMap = new Map<string, {id: string; created_at: string}>();
  if (!savedError && Array.isArray(savedCustomers)) {
    for (const row of savedCustomers) {
      savedMap.set(String(row.customer_email).trim().toLowerCase(), {
        id: String(row.id),
        created_at: String(row.created_at),
      });
    }
  }

  const grouped = new Map<string, CustomerRecord>();

  for (const row of orderRows ?? []) {
    const email = String(row.customer_email).trim().toLowerCase();
    const amount = Number(row.total_amount ?? 0);
    const isCancelled = String(row.order_status) === 'Cancelled';
    const createdAt = String(row.created_at);

    const existing = grouped.get(email);
    if (!existing) {
      const saved = savedMap.get(email);
      grouped.set(email, {
        id: saved?.id ?? email,
        customer_name: String(row.customer_name),
        customer_phone: String(row.customer_phone),
        customer_email: email,
        customer_address: String(row.customer_address),
        total_orders: 1,
        total_spent: isCancelled ? 0 : amount,
        last_order_at: createdAt,
        created_at: saved?.created_at ?? createdAt,
      });
    } else {
      existing.total_orders += 1;
      if (!isCancelled) {
        existing.total_spent += amount;
      }
      if (createdAt < existing.created_at && !savedMap.has(email)) {
        existing.created_at = createdAt;
      }
    }
  }

  return {
    customers: Array.from(grouped.values()),
    storage: 'supabase',
  };
}

export async function updateOrderStatusInDatabase(
  orderId: string,
  nextStatus: OrderStatus
): Promise<{order: StoredOrderRecord | null; storage: 'supabase'}> {
  const client = requireSupabaseAdminClient();

  const {data, error} = await client
    .from('orders')
    .update({order_status: nextStatus})
    .eq('id', orderId)
    .select(ORDER_SELECT_COLUMNS)
    .maybeSingle();

  if (error) {
    throwIfMissingTable(error);
    throw new Error(`Failed to update order status in Supabase: ${error.message}`);
  }

  const updatedOrder = data ? normalizeSupabaseRow(data) : null;
  if (updatedOrder) {
    await syncCustomerRecordByEmail(client, updatedOrder.customer_email);
  }

  return {
    order: updatedOrder,
    storage: 'supabase',
  };
}

export async function deleteOrderFromDatabase(
  orderId: string
): Promise<{deletedId: string | null; storage: 'supabase'}> {
  const client = requireSupabaseAdminClient();

  const {data, error} = await client
    .from('orders')
    .delete()
    .eq('id', orderId)
    .select('id, customer_email')
    .maybeSingle();

  if (error) {
    throwIfMissingTable(error);
    throw new Error(`Failed to delete order from Supabase: ${error.message}`);
  }

  if (data?.customer_email) {
    await syncCustomerRecordByEmail(client, String(data.customer_email));
  }

  return {
    deletedId: data ? String(data.id) : null,
    storage: 'supabase',
  };
}

function normalizeSupabaseRow(row: Record<string, unknown>): StoredOrderRecord {
  let parsedItems: OrderItemPayload[] = [];
  if (Array.isArray(row.order_items)) {
    parsedItems = row.order_items as OrderItemPayload[];
  } else if (typeof row.order_items === 'string') {
    try {
      const parsed = JSON.parse(row.order_items);
      if (Array.isArray(parsed)) {
        parsedItems = parsed as OrderItemPayload[];
      }
    } catch {
      parsedItems = [];
    }
  }

  const rawId = String(row.id);
  const rawOrderNumber = row.order_number
    ? String(row.order_number)
    : `IA-${rawId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

  return {
    id: rawId,
    order_number: rawOrderNumber,
    idempotency_key: row.idempotency_key ? String(row.idempotency_key) : rawId,
    customer_id: row.customer_id == null ? null : String(row.customer_id),
    customer_name: String(row.customer_name ?? ''),
    customer_phone: String(row.customer_phone ?? ''),
    customer_email: String(row.customer_email ?? ''),
    customer_address: String(row.customer_address ?? ''),
    customer_notes: row.customer_notes == null ? null : String(row.customer_notes),
    order_items: parsedItems,
    total_amount: Number(row.total_amount ?? 0),
    order_status: ORDER_STATUSES.includes(String(row.order_status) as OrderStatus)
      ? (String(row.order_status) as OrderStatus)
      : 'Pending',
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at == null ? undefined : String(row.updated_at),
  };
}

function normalizeProductRow(row: Record<string, unknown>): StoredProductRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    subtitle: row.subtitle ? String(row.subtitle) : 'Extrait de Parfum',
    concentration: row.concentration ? String(row.concentration) : '30% Pure Oil Concentration',
    olfactory_family: row.olfactory_family ? String(row.olfactory_family) : 'Signature Extrait',
    price: Number(row.price ?? 0),
    volume_label: row.volume_label ? String(row.volume_label) : '50 ml',
    volume_ml: Number(row.volume_ml ?? 50),
    sku: row.sku ? String(row.sku) : `IA-${String(row.slug ?? 'PRD').slice(0, 6).toUpperCase()}`,
    stock_count: Number(row.stock_count ?? 0),
    description: row.description == null ? '' : String(row.description),
    image_url: String(row.image_url ?? ''),
    image_storage_path: row.image_storage_path == null ? null : String(row.image_storage_path),
    surface_theme: row.surface_theme === 'dark' ? 'dark' : 'light',
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at == null ? undefined : String(row.updated_at),
  };
}

function slugifyProductName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'fragrance';
}

async function ensureProductImagesBucket(client: SupabaseClient): Promise<void> {
  const {data: existing, error: getError} = await client.storage.getBucket(PRODUCT_IMAGES_BUCKET);
  if (existing && !getError) {
    return;
  }

  const {error: createError} = await client.storage.createBucket(PRODUCT_IMAGES_BUCKET, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });

  if (createError && !createError.message.toLowerCase().includes('already exists')) {
    throw new Error(`Failed to prepare Supabase Storage bucket: ${createError.message}`);
  }
}

export async function uploadProductImageToStorage(params: {
  buffer: Buffer;
  mimeType: string;
}): Promise<{publicUrl: string; storagePath: string}> {
  const client = requireSupabaseAdminClient();
  await ensureProductImagesBucket(client);

  const ext =
    params.mimeType === 'image/png'
      ? 'png'
      : params.mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const storagePath = `products/${crypto.randomUUID()}.${ext}`;

  const {error: uploadError} = await client.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
      cacheControl: '31536000',
    });

  if (uploadError) {
    throw new Error(`Failed to upload product image to Supabase Storage: ${uploadError.message}`);
  }

  const {data: urlData} = client.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(storagePath);
  if (!urlData?.publicUrl) {
    throw new Error('Image uploaded, but unable to resolve public URL from Supabase Storage.');
  }

  return {
    publicUrl: urlData.publicUrl,
    storagePath,
  };
}

async function deleteProductImageFromStorage(
  client: SupabaseClient,
  storagePath: string | null | undefined
): Promise<void> {
  if (!storagePath || !storagePath.startsWith('products/')) return;
  try {
    await client.storage.from(PRODUCT_IMAGES_BUCKET).remove([storagePath]);
  } catch {
    // Non-fatal cleanup failure
  }
}

export async function listProductsFromDatabase(): Promise<{
  products: StoredProductRecord[];
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();
  const {data, error} = await client
    .from('products')
    .select('*')
    .order('created_at', {ascending: true});

  if (error) {
    throwIfMissingTable(error, 'products');
    throw new Error(`Failed to retrieve products from Supabase: ${error.message}`);
  }

  return {
    products: (data ?? []).map((row) => normalizeProductRow(row as Record<string, unknown>)),
    storage: 'supabase',
  };
}

export async function createProductInDatabase(input: CreateProductInput): Promise<{
  product: StoredProductRecord;
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();

  const baseSlug = slugifyProductName(input.name);
  const {data: existingSlug} = await client
    .from('products')
    .select('id')
    .eq('slug', baseSlug)
    .maybeSingle();

  const slug = existingSlug ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
  const skuCode = slug
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 4)
    .toUpperCase();
  const sku = `IA-${skuCode || 'PRD'}-${crypto.randomInt(100, 999)}`;

  const {data, error} = await client
    .from('products')
    .insert({
      slug,
      name: input.name,
      subtitle: 'Extrait de Parfum',
      concentration: '30% Pure Oil Concentration',
      olfactory_family: 'Signature Extrait',
      price: input.price,
      volume_label: '50 ml',
      volume_ml: 50,
      sku,
      stock_count: input.stock_count,
      description: input.description,
      image_url: input.image_url,
      image_storage_path: input.image_storage_path,
      surface_theme: 'light',
    })
    .select('*')
    .single();

  if (error) {
    throwIfMissingTable(error, 'products');
    throw new Error(`Failed to save product in Supabase: ${error.message}`);
  }

  return {
    product: normalizeProductRow(data as Record<string, unknown>),
    storage: 'supabase',
  };
}

export async function updateProductInDatabase(
  productId: string,
  input: UpdateProductInput
): Promise<{
  product: StoredProductRecord | null;
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();

  const {data: currentRow, error: fetchError} = await client
    .from('products')
    .select('*')
    .eq('id', productId)
    .maybeSingle();

  if (fetchError) {
    throwIfMissingTable(fetchError, 'products');
    throw new Error(`Failed to load product from Supabase: ${fetchError.message}`);
  }

  if (!currentRow) {
    return {product: null, storage: 'supabase'};
  }

  const updateFields: Record<string, unknown> = {};
  if (input.name !== undefined) updateFields.name = input.name;
  if (input.price !== undefined) updateFields.price = input.price;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.stock_count !== undefined) updateFields.stock_count = input.stock_count;
  if (input.image_url !== undefined) updateFields.image_url = input.image_url;
  if (input.image_storage_path !== undefined) {
    updateFields.image_storage_path = input.image_storage_path;
  }

  const {data: updatedRow, error: updateError} = await client
    .from('products')
    .update(updateFields)
    .eq('id', productId)
    .select('*')
    .maybeSingle();

  if (updateError) {
    throwIfMissingTable(updateError, 'products');
    throw new Error(`Failed to update product in Supabase: ${updateError.message}`);
  }

  if (
    updatedRow &&
    input.image_storage_path &&
    currentRow.image_storage_path &&
    String(currentRow.image_storage_path) !== input.image_storage_path
  ) {
    await deleteProductImageFromStorage(client, String(currentRow.image_storage_path));
  }

  return {
    product: updatedRow ? normalizeProductRow(updatedRow as Record<string, unknown>) : null,
    storage: 'supabase',
  };
}

export async function deleteProductFromDatabase(productId: string): Promise<{
  deletedId: string | null;
  storage: 'supabase';
}> {
  const client = requireSupabaseAdminClient();

  const {data, error} = await client
    .from('products')
    .delete()
    .eq('id', productId)
    .select('id, image_storage_path')
    .maybeSingle();

  if (error) {
    throwIfMissingTable(error, 'products');
    throw new Error(`Failed to delete product from Supabase: ${error.message}`);
  }

  if (data?.image_storage_path) {
    await deleteProductImageFromStorage(client, String(data.image_storage_path));
  }

  return {
    deletedId: data ? String(data.id) : null,
    storage: 'supabase',
  };
}

const ADMIN_PASSWORD_SETTING_KEY = 'admin_password_hash';

export async function getStoredAdminPasswordHash(): Promise<string | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }
  try {
    const client = requireSupabaseAdminClient();
    const {data, error} = await client
      .from('admin_settings')
      .select('value_hash')
      .eq('key', ADMIN_PASSWORD_SETTING_KEY)
      .maybeSingle();

    if (error || !data?.value_hash) {
      return null;
    }
    return String(data.value_hash);
  } catch {
    return null;
  }
}

export async function saveStoredAdminPasswordHashIfUnclaimed(
  valueHash: string
): Promise<'saved' | 'already_claimed' | 'memory_only'> {
  if (!isSupabaseConfigured()) {
    return 'memory_only';
  }
  try {
    const client = requireSupabaseAdminClient();
    const {error} = await client.from('admin_settings').insert({
      key: ADMIN_PASSWORD_SETTING_KEY,
      value_hash: valueHash,
    });

    if (!error) {
      return 'saved';
    }
    if (error.code === '23505') {
      return 'already_claimed';
    }
    if (isMissingRelationOrColumn(error) || error.code === '42501') {
      return 'memory_only';
    }
    return 'memory_only';
  } catch {
    return 'memory_only';
  }
}


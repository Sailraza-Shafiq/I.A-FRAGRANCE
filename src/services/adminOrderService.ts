import type {OrderItemRecord, OrderStatus} from './orderService';
import {getAdminAuthHeaders, notifyAdminUnauthorizedIfNeeded} from './adminAuthService';

export const ADMIN_ORDER_STATUSES: readonly OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export interface AdminOrderRecord {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  customer_notes: string | null;
  order_items: OrderItemRecord[];
  total_amount: number;
  order_status: OrderStatus;
  created_at: string;
  updated_at?: string;
}

export interface AdminCustomerRecord {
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

export interface AdminOrderCounts {
  total: number;
  total_sales: number;
  Pending: number;
  Confirmed: number;
  Processing: number;
  Shipped: number;
  Delivered: number;
  Cancelled: number;
}

export interface FetchAdminOrdersResponse {
  orders: AdminOrderRecord[];
  total: number;
  counts: AdminOrderCounts;
}

export interface AdminOrderDetailResponse {
  order: AdminOrderRecord;
  customer_orders: AdminOrderRecord[];
  customer_summary: {
    customer_id: string | null;
    total_orders: number;
    total_spent: number;
  };
}

async function readJsonSafely<T>(response: Response): Promise<Partial<T> & {error?: string}> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  if (contentType.includes('text/html') || /^<(?:!doctype|html)/i.test(trimmed)) {
    return {
      error: `Admin API returned HTML instead of JSON (HTTP ${response.status}). Ensure API routes reach the backend.`,
    } as Partial<T> & {error?: string};
  }
  try {
    return JSON.parse(trimmed) as Partial<T> & {error?: string};
  } catch {
    return {} as Partial<T> & {error?: string};
  }
}

export async function fetchAdminOrders(status?: OrderStatus): Promise<FetchAdminOrdersResponse> {
  const params = new URLSearchParams({limit: '200', offset: '0'});
  if (status) {
    params.set('status', status);
  }

  const response = await fetch(`/api/admin/orders?${params.toString()}`, {
    method: 'GET',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
    cache: 'no-store',
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await readJsonSafely<FetchAdminOrdersResponse>(response);

  if (!response.ok || !Array.isArray(data.orders)) {
    throw new Error(
      data.error || `Failed to load orders from the server (HTTP ${response.status}).`
    );
  }

  const fallbackTotalSales = data.orders.reduce((sum, o) => {
    if (o.order_status === 'Cancelled') return sum;
    return sum + Number(o.total_amount || 0);
  }, 0);

  return {
    orders: data.orders,
    total: data.total ?? data.orders.length,
    counts: data.counts ?? {
      total: data.orders.length,
      total_sales: fallbackTotalSales,
      Pending: data.orders.filter((o) => o.order_status === 'Pending').length,
      Confirmed: data.orders.filter((o) => o.order_status === 'Confirmed').length,
      Processing: data.orders.filter((o) => o.order_status === 'Processing').length,
      Shipped: data.orders.filter((o) => o.order_status === 'Shipped').length,
      Delivered: data.orders.filter((o) => o.order_status === 'Delivered').length,
      Cancelled: data.orders.filter((o) => o.order_status === 'Cancelled').length,
    },
  };
}

export async function fetchAdminOrderDetail(orderId: string): Promise<AdminOrderDetailResponse> {
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
    cache: 'no-store',
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await readJsonSafely<AdminOrderDetailResponse>(response);

  if (!response.ok || !data.order) {
    throw new Error(
      data.error || `Failed to load order details (HTTP ${response.status}).`
    );
  }

  return {
    order: data.order,
    customer_orders: Array.isArray(data.customer_orders) ? data.customer_orders : [],
    customer_summary: data.customer_summary ?? {
      customer_id: null,
      total_orders: 1,
      total_spent: Number(data.order.total_amount || 0),
    },
  };
}

export async function fetchAdminCustomers(): Promise<AdminCustomerRecord[]> {
  const response = await fetch('/api/admin/customers', {
    method: 'GET',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
    cache: 'no-store',
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await readJsonSafely<{customers?: AdminCustomerRecord[]}>(response);

  if (!response.ok || !Array.isArray(data.customers)) {
    throw new Error(
      data.error || `Failed to load customer records (HTTP ${response.status}).`
    );
  }

  return data.customers;
}

export async function updateAdminOrderStatus(
  orderId: string,
  orderStatus: OrderStatus
): Promise<AdminOrderRecord> {
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: getAdminAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify({order_status: orderStatus}),
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await readJsonSafely<{order?: AdminOrderRecord}>(response);

  if (!response.ok || !data.order) {
    throw new Error(
      data.error || `Unable to update order status (HTTP ${response.status}).`
    );
  }

  return data.order;
}

export async function deleteAdminOrder(orderId: string): Promise<string> {
  const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await readJsonSafely<{deletedId?: string}>(response);

  if (!response.ok || !data.deletedId) {
    throw new Error(data.error || `Unable to delete order (HTTP ${response.status}).`);
  }

  return data.deletedId;
}

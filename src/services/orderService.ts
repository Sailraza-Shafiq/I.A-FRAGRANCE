import type {CartItem} from '../components/CartDrawer';

export interface CheckoutFormValues {
  fullName: string;
  phone: string;
  email: string;
  deliveryAddress: string;
  customerNotes: string;
  paymentMethod: 'Cash on Delivery' | 'Card Invoice';
}

export interface CheckoutValidationErrors {
  fullName?: string;
  phone?: string;
  email?: string;
  deliveryAddress?: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface OrderItemRecord {
  product_id: string;
  product_name: string;
  variant_id: string;
  sku: string;
  volume_label: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  customer_address: string;
  customer_notes: string | null;
  order_items: OrderItemRecord[];
  total_amount: number;
  order_status: OrderStatus;
  created_at: string;
  payment_method: string;
  total_quantity: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_REGEX = /^\+?[\d\s\-().]{7,24}$/;
const submittedKeys = new Set<string>();

export function validateCheckoutForm(values: CheckoutFormValues): CheckoutValidationErrors {
  const errors: CheckoutValidationErrors = {};

  const trimmedName = values.fullName.trim();
  if (!trimmedName) {
    errors.fullName = 'Please enter your full name.';
  } else if (trimmedName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (trimmedName.length > 160) {
    errors.fullName = 'Full name must be 160 characters or fewer.';
  }

  const trimmedPhone = values.phone.trim();
  const digitsOnly = trimmedPhone.replace(/\D/g, '');
  if (!trimmedPhone) {
    errors.phone = 'Please enter your phone number.';
  } else if (
    !PHONE_ALLOWED_REGEX.test(trimmedPhone) ||
    digitsOnly.length < 7 ||
    digitsOnly.length > 15
  ) {
    errors.phone = 'Please enter a valid phone number (7–15 digits).';
  }

  const trimmedEmail = values.email.trim();
  if (!trimmedEmail) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
    errors.email = 'Please enter a valid email address (e.g. name@gmail.com).';
  }

  const trimmedAddress = values.deliveryAddress.trim();
  if (!trimmedAddress) {
    errors.deliveryAddress = 'Please enter your full delivery address.';
  } else if (trimmedAddress.length < 10) {
    errors.deliveryAddress = 'Please include street, city, and postal details (at least 10 characters).';
  } else if (trimmedAddress.length > 500) {
    errors.deliveryAddress = 'Delivery address must be 500 characters or fewer.';
  }

  return errors;
}

/**
 * Submits a guest order to the secured backend endpoint (`POST /api/orders`).
 * The backend recalculates prices from the authoritative catalog, enforces
 * idempotency, and persists to Supabase `public.orders` using server-side credentials.
 */
export async function submitGuestOrder(
  form: CheckoutFormValues,
  items: CartItem[],
  idempotencyKey: string
): Promise<OrderRecord> {
  if (items.length === 0) {
    throw new Error('Your shopping cart is empty.');
  }

  if (submittedKeys.has(idempotencyKey)) {
    throw new Error('This order has already been submitted.');
  }

  submittedKeys.add(idempotencyKey);

  try {
    const notesCombined = [
      form.customerNotes.trim(),
      form.paymentMethod ? `Payment Preference: ${form.paymentMethod}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        customer_name: form.fullName.trim(),
        customer_phone: form.phone.trim(),
        customer_email: form.email.trim().toLowerCase(),
        customer_address: form.deliveryAddress.trim(),
        customer_notes: notesCombined || null,
        idempotency_key: idempotencyKey,
        items: items.map((item) => ({
          variant_id: item.variant.id,
          quantity: item.quantity,
        })),
      }),
    });

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const rawText = await response.text();
    const trimmedText = rawText.trim();

    if (contentType.includes('text/html') || /^<(?:!doctype|html)/i.test(trimmedText)) {
      throw new Error(
        `The order API (/api/orders) returned an HTML page instead of JSON (HTTP ${response.status}). Make sure the backend server (server.ts) is running and handling /api/* requests.`
      );
    }

    type ApiOrderPayload = {
      id: string;
      order_number: string;
      customer_name: string;
      customer_phone: string;
      customer_email: string;
      customer_address: string;
      customer_notes: string | null;
      order_items: OrderItemRecord[] | string;
      total_amount: number;
      order_status: OrderStatus;
      created_at: string;
    };

    type ParsedResponseBody = {
      success?: boolean;
      ok?: boolean;
      order?: ApiOrderPayload;
      data?: {order?: ApiOrderPayload} | ApiOrderPayload;
      error?: string;
      message?: string;
    } & Partial<ApiOrderPayload>;

    let data: ParsedResponseBody = {};
    let parseFailed = false;

    if (trimmedText) {
      try {
        data = JSON.parse(trimmedText) as ParsedResponseBody;
      } catch {
        parseFailed = true;
      }
    }

    if (parseFailed) {
      throw new Error(
        `Unexpected non-JSON response from /api/orders (HTTP ${response.status}): ${trimmedText.slice(0, 140)}`
      );
    }

    const nestedData =
      data.data && typeof data.data === 'object' && 'order' in data.data
        ? data.data.order
        : data.data && typeof data.data === 'object' && 'id' in data.data
          ? (data.data as ApiOrderPayload)
          : undefined;

    const extractedOrder: ApiOrderPayload | undefined =
      data.order ??
      nestedData ??
      (data.id && data.customer_name ? (data as ApiOrderPayload) : undefined);

    const hasExplicitFailure =
      !response.ok || data.success === false || data.ok === false || Boolean(data.error);

    if (hasExplicitFailure || !extractedOrder || (!extractedOrder.id && !extractedOrder.order_number)) {
      throw new Error(
        data.error ||
          data.message ||
          `Unable to place your order (HTTP ${response.status}). Please verify backend configuration and try again.`
      );
    }

    let normalizedItems: OrderItemRecord[] = [];
    if (Array.isArray(extractedOrder.order_items)) {
      normalizedItems = extractedOrder.order_items;
    } else if (typeof extractedOrder.order_items === 'string') {
      try {
        const parsedItems = JSON.parse(extractedOrder.order_items);
        if (Array.isArray(parsedItems)) {
          normalizedItems = parsedItems as OrderItemRecord[];
        }
      } catch {
        normalizedItems = [];
      }
    }

    const totalQuantity = normalizedItems.reduce(
      (sum, item) => sum + Number(item.quantity || 0),
      0
    );

    return {
      ...extractedOrder,
      order_items: normalizedItems,
      payment_method: form.paymentMethod,
      total_quantity: totalQuantity,
    };
  } catch (err) {
    submittedKeys.delete(idempotencyKey);
    throw err;
  }
}

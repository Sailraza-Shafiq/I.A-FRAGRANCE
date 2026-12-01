import type {CartItem} from '../components/CartDrawer';
import {formatPKR} from '../data/fragrances';

export const CONTACT_PHONE_DISPLAY = '03143305627';
export const CONTACT_PHONE_HREF = 'tel:03143305627';
export const WHATSAPP_INTL_NUMBER = '923143305627';

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_INTL_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildGeneralInquiryMessage(): string {
  return 'Hello IA Fragrance, I would like assistance ordering Black Wanted or Pink Lattafa.';
}

export function buildProductOrderMessage(params: {
  productName: string;
  volumeLabel: string;
  quantity: number;
  unitPrice: number;
}): string {
  const total = params.unitPrice * params.quantity;
  return [
    'Hello IA Fragrance, I would like to order:',
    `• Perfume: ${params.productName} (${params.volumeLabel})`,
    `• Quantity: ${params.quantity}`,
    `• Total Price: ${formatPKR(total)}`,
    '',
    'Please share delivery confirmation details.',
  ].join('\n');
}

export function buildCartOrderMessage(
  items: CartItem[],
  totalQuantity: number,
  totalPrice: number,
  customerDetails?: {
    fullName?: string;
    phone?: string;
    email?: string;
    deliveryAddress?: string;
    customerNotes?: string;
  }
): string {
  const lines = [
    'Hello IA Fragrance, I would like to place an order via WhatsApp:',
    '',
    ...items.map(
      (item) =>
        `• ${item.product.name} (${item.variant.volumeLabel}) × ${item.quantity} — ${formatPKR(
          item.variant.price * item.quantity
        )}`
    ),
    '',
    `Total Quantity: ${totalQuantity}`,
    `Total Price: ${formatPKR(totalPrice)}`,
  ];

  if (customerDetails?.fullName?.trim()) {
    lines.push('', `Name: ${customerDetails.fullName.trim()}`);
  }
  if (customerDetails?.phone?.trim()) {
    lines.push(`Phone: ${customerDetails.phone.trim()}`);
  }
  if (customerDetails?.email?.trim()) {
    lines.push(`Email: ${customerDetails.email.trim()}`);
  }
  if (customerDetails?.deliveryAddress?.trim()) {
    lines.push(`Delivery Address: ${customerDetails.deliveryAddress.trim()}`);
  }
  if (customerDetails?.customerNotes?.trim()) {
    lines.push(`Notes: ${customerDetails.customerNotes.trim()}`);
  }

  return lines.join('\n');
}

import {FormEvent, useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertCircle,
  Check,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {formatPKR, FragranceProduct, FragranceVariant} from '../data/fragrances';
import {
  CheckoutFormValues,
  CheckoutValidationErrors,
  OrderRecord,
  submitGuestOrder,
  validateCheckoutForm,
} from '../services/orderService';
import {buildCartOrderMessage, buildWhatsAppUrl} from '../utils/whatsapp';
import {LuxuryImage} from './LuxuryImage';
import {WhatsAppIcon} from './WhatsAppIcon';

export interface CartItem {
  product: FragranceProduct;
  variant: FragranceVariant;
  quantity: number;
}

interface CartDrawerProps {
  isOpen: boolean;
  initialStep?: 'bag' | 'checkout';
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (variantId: string, delta: number) => void;
  onRemoveItem: (variantId: string) => void;
  onClearCart: () => void;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const INITIAL_FORM: CheckoutFormValues = {
  fullName: '',
  phone: '',
  email: '',
  deliveryAddress: '',
  customerNotes: '',
  paymentMethod: 'Cash on Delivery',
};

export function CartDrawer({
  isOpen,
  initialStep = 'bag',
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [form, setForm] = useState<CheckoutFormValues>(INITIAL_FORM);
  const [errors, setErrors] = useState<CheckoutValidationErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof CheckoutValidationErrors, boolean>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<OrderRecord | null>(null);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const errorBannerRef = useRef<HTMLDivElement>(null);

  const subtotal = items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    if (items.length > 0) {
      setConfirmation(null);
      setStep(initialStep);
      idempotencyKeyRef.current = createIdempotencyKey();
    } else {
      setStep('bag');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialStep]);

  const updateField = <K extends keyof CheckoutFormValues>(
    field: K,
    value: CheckoutFormValues[K]
  ) => {
    setForm((prev) => {
      const next = {...prev, [field]: value};
      if (field in touched && touched[field as keyof CheckoutValidationErrors]) {
        const nextErrors = validateCheckoutForm(next);
        setErrors((curr) => ({
          ...curr,
          [field]: nextErrors[field as keyof CheckoutValidationErrors],
        }));
      }
      return next;
    });
  };

  const handleFieldBlur = (field: keyof CheckoutValidationErrors) => {
    setTouched((prev) => ({...prev, [field]: true}));
    const nextErrors = validateCheckoutForm(form);
    setErrors((prev) => ({...prev, [field]: nextErrors[field]}));
  };

  useEffect(() => {
    if (submitError) {
      errorBannerRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    }
  }, [submitError]);

  const submitOrder = async () => {
    if (isSubmittingRef.current || isSubmitting) return;

    const validationErrors = validateCheckoutForm(form);
    setErrors(validationErrors);
    setTouched({
      fullName: true,
      phone: true,
      email: true,
      deliveryAddress: true,
    });

    if (Object.keys(validationErrors).length > 0) {
      setSubmitError('Please review the highlighted fields before placing your order.');
      return;
    }

    setSubmitError(null);
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const orderRecord = await submitGuestOrder(form, items, idempotencyKeyRef.current);
      setConfirmation(orderRecord);
      setStep('confirmed');
      setForm(INITIAL_FORM);
      setErrors({});
      setTouched({});
      idempotencyKeyRef.current = createIdempotencyKey();
      onClearCart();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to place your order. Please try again.'
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handlePlaceOrder = (e: FormEvent) => {
    e.preventDefault();
    void submitOrder();
  };

  const whatsappOrderUrl = buildWhatsAppUrl(
    buildCartOrderMessage(items, totalCount, subtotal, {
      fullName: form.fullName,
      phone: form.phone,
      email: form.email,
      deliveryAddress: form.deliveryAddress,
      customerNotes: form.customerNotes,
    })
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Cart and Checkout"
          className="fixed inset-0 z-50 flex justify-end"
        >
          {/* Backdrop */}
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            className="fixed inset-0 bg-[#2D141C]/65 backdrop-blur-sm"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{x: '100%'}}
            animate={{x: 0}}
            exit={{x: '100%'}}
            transition={{duration: 0.3, ease: [0.16, 1, 0.3, 1]}}
            className="relative z-10 flex h-[100dvh] w-full sm:max-w-lg flex-col bg-[#FFF8F6] text-[#3B1B24] border-l border-[#EED8DF] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#EED8DF] bg-[#FFFDFC] px-5 sm:px-7 py-4 sm:py-5 shrink-0">
              <div>
                <h2 className="font-serif text-2xl font-normal text-[#3B1B24]">
                  {step === 'bag' && 'Shopping Cart'}
                  {step === 'checkout' && 'Guest Checkout'}
                  {step === 'confirmed' && 'Order Confirmed'}
                </h2>
                {step === 'bag' && (
                  <p className="mt-0.5 text-xs text-[#784E5A] tabular-nums">
                    {totalCount} {totalCount === 1 ? 'Item' : 'Items'} · No Account Required
                  </p>
                )}
                {step === 'checkout' && (
                  <p className="mt-0.5 text-xs text-[#784E5A]">
                    Direct guest order · No registration required
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close shopping cart"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#3B1B24] transition-colors hover:bg-[#FDF0F3] disabled:opacity-40 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6">
              {step === 'confirmed' && confirmation ? (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#E3C1CB] bg-[#FDF0F3] p-6">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B5536B] text-white">
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                          Order Placed · Status: {confirmation.order_status}
                        </p>
                        <h3 className="mt-1 font-serif text-2xl text-[#3B1B24]">
                          Order #{confirmation.order_number}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#5C3641]">
                          Thank you, <span className="font-semibold text-[#3B1B24]">{confirmation.customer_name}</span>. Your order has been recorded for dispatch and a confirmation summary is ready for{' '}
                          <span className="font-medium text-[#3B1B24]">{confirmation.customer_email}</span>.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Order Items Summary */}
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#EED8DF] pb-3 text-xs font-semibold tracking-[0.12em] uppercase text-[#784E5A]">
                      <span>Order Items</span>
                      <span className="tabular-nums">Qty: {confirmation.total_quantity}</span>
                    </div>

                    <div className="space-y-3 text-sm">
                      {confirmation.order_items.map((item) => (
                        <div key={item.variant_id} className="flex items-baseline justify-between gap-4">
                          <div>
                            <p className="font-medium text-[#3B1B24]">{item.product_name}</p>
                            <p className="text-xs text-[#784E5A] tabular-nums">
                              {item.volume_label} · {formatPKR(item.unit_price)} × {item.quantity}
                            </p>
                          </div>
                          <span className="tabular-nums font-semibold text-[#3B1B24]">
                            {formatPKR(item.line_total)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-[#EED8DF] pt-3 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between text-xs text-[#784E5A]">
                        <span>Insured Courier Shipping</span>
                        <span>Complimentary</span>
                      </div>
                      <div className="flex items-baseline justify-between font-semibold text-[#3B1B24]">
                        <span>Total Price ({confirmation.payment_method})</span>
                        <span className="font-serif text-2xl text-[#B5536B] tabular-nums">
                          {formatPKR(confirmation.total_amount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Customer & Delivery Details */}
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FDF0F3] p-5 space-y-2.5 text-xs leading-relaxed text-[#5C3641]">
                    <p className="font-semibold tracking-[0.12em] uppercase text-[#3B1B24]">
                      Delivery Details
                    </p>
                    <p>
                      <span className="font-medium text-[#3B1B24]">Customer:</span>{' '}
                      {confirmation.customer_name}
                    </p>
                    <p>
                      <span className="font-medium text-[#3B1B24]">Phone:</span>{' '}
                      <span className="tabular-nums">{confirmation.customer_phone}</span>
                    </p>
                    <p>
                      <span className="font-medium text-[#3B1B24]">Email:</span>{' '}
                      {confirmation.customer_email}
                    </p>
                    <p>
                      <span className="font-medium text-[#3B1B24]">Address:</span>{' '}
                      {confirmation.customer_address}
                    </p>
                    {confirmation.customer_notes && (
                      <p>
                        <span className="font-medium text-[#3B1B24]">Notes:</span>{' '}
                        {confirmation.customer_notes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setStep('bag');
                      onClose();
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-[#B5536B] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors hover:bg-[#3B1B24] cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                  <ShoppingBag className="h-8 w-8 text-[#B5536B]" aria-hidden="true" />
                  <p className="mt-4 font-serif text-2xl text-[#3B1B24]">Your Cart Is Empty</p>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#784E5A]">
                    Explore Black Wanted and Pink Lattafa to select your 50 ml Extrait de Parfum.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      document.querySelector('#collection')?.scrollIntoView({behavior: 'smooth'});
                    }}
                    className="mt-7 inline-flex min-h-[44px] items-center rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-6 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-colors hover:bg-[#B5536B] hover:text-white cursor-pointer"
                  >
                    Explore the Two Creations
                  </button>
                </div>
              ) : step === 'bag' ? (
                <div className="space-y-6">
                  {items.map((item) => (
                    <div
                      key={item.variant.id}
                      className="flex gap-4 border-b border-[#EED8DF] pb-6"
                    >
                      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#FDF0F3] border border-[#EED8DF]">
                        <LuxuryImage
                          src={item.product.image}
                          alt={item.product.imageAlt}
                          fallbackTitle={item.product.name}
                          tone={item.product.surfaceTheme}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-xl text-[#3B1B24]">
                              {item.product.name}
                            </h3>
                            <span className="text-sm font-semibold tabular-nums text-[#B5536B]">
                              {formatPKR(item.variant.price * item.quantity)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#784E5A] tabular-nums">
                            {item.variant.volumeLabel} · {formatPKR(item.variant.price)} each
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="inline-flex items-center rounded-xl border border-[#EED8DF] bg-[#FFFDFC]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.product.name}`}
                              onClick={() => onUpdateQuantity(item.variant.id, -1)}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-l-xl text-[#3B1B24] hover:bg-[#FDF0F3] cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="px-3.5 text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.product.name}`}
                              onClick={() => onUpdateQuantity(item.variant.id, 1)}
                              disabled={item.quantity >= item.variant.stockCount}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-r-xl text-[#3B1B24] hover:bg-[#FDF0F3] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${item.product.name}`}
                            onClick={() => onRemoveItem(item.variant.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 px-2 text-xs text-[#784E5A] hover:text-[#B5536B] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="rounded-2xl bg-[#FDF0F3] border border-[#EED8DF] p-4 text-xs leading-relaxed text-[#5C3641]">
                    <span className="font-semibold text-[#3B1B24]">Included Automatically:</span>{' '}
                    Matching 2 ml trial atomizers + insured white-glove delivery in a keepsake coffret.
                  </div>
                </div>
              ) : (
                <form
                  id="luxury-checkout-form"
                  noValidate
                  onSubmit={handlePlaceOrder}
                  className="space-y-5"
                >
                  {/* Order Items & Totals Summary */}
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FDF0F3] p-4 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.12em] uppercase text-[#784E5A]">
                      <span>Order Items</span>
                      <span className="tabular-nums">Total Quantity: {totalCount}</span>
                    </div>

                    <div className="divide-y divide-[#EED8DF]">
                      {items.map((item) => (
                        <div
                          key={item.variant.id}
                          className="flex items-center justify-between gap-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#3B1B24]">{item.product.name}</p>
                            <p className="text-[#784E5A] tabular-nums">
                              {item.variant.volumeLabel} · Qty {item.quantity}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums text-[#3B1B24]">
                            {formatPKR(item.variant.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-baseline justify-between border-t border-[#EED8DF] pt-2.5 text-sm font-semibold text-[#3B1B24]">
                      <span>Total Price</span>
                      <span className="font-serif text-xl text-[#B5536B] tabular-nums">
                        {formatPKR(subtotal)}
                      </span>
                    </div>
                  </div>

                  {submitError && (
                    <div
                      ref={errorBannerRef}
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-red-800/30 bg-red-50 p-3.5 text-xs text-red-900"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* 1. Full Customer Name */}
                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                    >
                      Full Customer Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      autoComplete="name"
                      required
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={errors.fullName ? 'checkout-name-error' : undefined}
                      value={form.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      onBlur={() => handleFieldBlur('fullName')}
                      placeholder="e.g. Ayesha Khan"
                      className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-[#FFFDFC] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:outline-none ${
                        errors.fullName
                          ? 'border-red-700 focus:border-red-800'
                          : 'border-[#E3C1CB] focus:border-[#B5536B]'
                      }`}
                    />
                    {errors.fullName && (
                      <p id="checkout-name-error" className="mt-1 text-xs text-red-700">
                        {errors.fullName}
                      </p>
                    )}
                  </div>

                  {/* 2. Phone Number & 3. Email Address */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                      >
                        Phone Number <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? 'checkout-phone-error' : undefined}
                        value={form.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        onBlur={() => handleFieldBlur('phone')}
                        placeholder="03143305627"
                        className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-[#FFFDFC] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:outline-none ${
                          errors.phone
                            ? 'border-red-700 focus:border-red-800'
                            : 'border-[#E3C1CB] focus:border-[#B5536B]'
                        }`}
                      />
                      {errors.phone && (
                        <p id="checkout-phone-error" className="mt-1 text-xs text-red-700">
                          {errors.phone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-email"
                        className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                      >
                        Email Address <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'checkout-email-error' : undefined}
                        value={form.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        onBlur={() => handleFieldBlur('email')}
                        placeholder="you@gmail.com"
                        className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-[#FFFDFC] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:outline-none ${
                          errors.email
                            ? 'border-red-700 focus:border-red-800'
                            : 'border-[#E3C1CB] focus:border-[#B5536B]'
                        }`}
                      />
                      {errors.email && (
                        <p id="checkout-email-error" className="mt-1 text-xs text-red-700">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 4. Full Delivery Address */}
                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                    >
                      Full Delivery Address <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="checkout-address"
                      rows={2}
                      autoComplete="street-address"
                      required
                      aria-invalid={Boolean(errors.deliveryAddress)}
                      aria-describedby={errors.deliveryAddress ? 'checkout-address-error' : undefined}
                      value={form.deliveryAddress}
                      onChange={(e) => updateField('deliveryAddress', e.target.value)}
                      onBlur={() => handleFieldBlur('deliveryAddress')}
                      placeholder="House/Apartment, Street, City, Postal Code, Country"
                      className={`mt-1.5 w-full rounded-xl border bg-[#FFFDFC] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:outline-none ${
                        errors.deliveryAddress
                          ? 'border-red-700 focus:border-red-800'
                          : 'border-[#E3C1CB] focus:border-[#B5536B]'
                      }`}
                    />
                    {errors.deliveryAddress && (
                      <p id="checkout-address-error" className="mt-1 text-xs text-red-700">
                        {errors.deliveryAddress}
                      </p>
                    )}
                  </div>

                  {/* 8. Optional Customer Notes */}
                  <div>
                    <label
                      htmlFor="checkout-notes"
                      className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                    >
                      Optional Customer Notes
                    </label>
                    <textarea
                      id="checkout-notes"
                      rows={2}
                      value={form.customerNotes}
                      onChange={(e) => updateField('customerNotes', e.target.value)}
                      placeholder="Gift message, preferred delivery window, or gate instructions (optional)"
                      className="mt-1.5 w-full rounded-xl border border-[#E3C1CB] bg-[#FFFDFC] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:border-[#B5536B] focus:outline-none"
                    />
                  </div>

                  {/* Settlement Preference */}
                  <div>
                    <span className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]">
                      Payment Method
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">
                      {(['Cash on Delivery', 'Card Invoice'] as const).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => updateField('paymentMethod', method)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            form.paymentMethod === method
                              ? 'border-[#3B1B24] bg-[#3B1B24] text-[#FFF8F6]'
                              : 'border-[#E3C1CB] bg-[#FFFDFC] text-[#3B1B24] hover:border-[#B5536B]'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Footer Totals & Actions */}
            {items.length > 0 && step !== 'confirmed' && (
              <div className="border-t border-[#EED8DF] bg-[#FDF0F3] px-5 sm:px-7 py-4 sm:py-5 space-y-4 shrink-0">
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between text-xs text-[#6E4752] tabular-nums">
                    <span>Subtotal ({totalCount} {totalCount === 1 ? 'item' : 'items'})</span>
                    <span>{formatPKR(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#6E4752]">
                    <span>Insured Courier Delivery</span>
                    <span>Complimentary</span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#EED8DF] pt-2 font-semibold text-[#3B1B24]">
                    <span>Total Price</span>
                    <span className="font-serif text-2xl text-[#B5536B] tabular-nums">
                      {formatPKR(subtotal)}
                    </span>
                  </div>
                </div>

                {step === 'bag' ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setStep('checkout')}
                      className="w-full min-h-[48px] rounded-xl bg-[#B5536B] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors hover:bg-[#3B1B24] cursor-pointer"
                    >
                      Proceed to Checkout
                    </button>

                    <a
                      href={whatsappOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#E3C1CB] bg-[#FFFDFC] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] transition-colors hover:border-[#3E1D27] hover:bg-[#3E1D27] hover:text-white"
                    >
                      <WhatsAppIcon className="h-4 w-4 text-[#B5536B] transition-colors group-hover:text-[#E8B4BC]" />
                      <span>Order via WhatsApp</span>
                    </a>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {submitError && (
                      <p role="alert" className="text-xs font-medium text-red-800 leading-snug">
                        {submitError}
                      </p>
                    )}
                    <div className="flex gap-3">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setSubmitError(null);
                          setStep('bag');
                        }}
                        className="min-h-[48px] rounded-xl border border-[#D8B4BF] bg-[#FFFDFC] px-5 py-3 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:border-[#3B1B24] disabled:opacity-40 cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitOrder()}
                        disabled={isSubmitting}
                        className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B5536B] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors hover:bg-[#3B1B24] disabled:opacity-65 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Placing Order...</span>
                          </>
                        ) : (
                          <span>Place Order — {formatPKR(subtotal)}</span>
                        )}
                      </button>
                    </div>

                    <a
                      href={whatsappOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3C1CB] bg-[#FFFDFC] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] transition-colors hover:border-[#3E1D27] hover:bg-[#3E1D27] hover:text-white"
                    >
                      <WhatsAppIcon className="h-4 w-4 text-[#B5536B] transition-colors group-hover:text-[#E8B4BC]" />
                      <span>Or Order via WhatsApp</span>
                    </a>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

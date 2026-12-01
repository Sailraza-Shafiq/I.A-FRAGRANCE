import {useEffect, useState} from 'react';
import {motion} from 'motion/react';
import {ArrowLeft, ArrowRight, Check, Minus, Plus} from 'lucide-react';
import {
  ATELIER_STORY_IMAGE,
  formatPKR,
  FRAGRANCES,
  FragranceProduct,
  FragranceVariant,
  UNBOXING_EXPERIENCE_IMAGE,
} from '../data/fragrances';
import {buildProductOrderMessage, buildWhatsAppUrl} from '../utils/whatsapp';
import {LuxuryImage} from './LuxuryImage';
import {WhatsAppIcon} from './WhatsAppIcon';

interface ProductDetailPageProps {
  product: FragranceProduct;
  products?: FragranceProduct[];
  initialVariant: FragranceVariant | null;
  onBack: () => void;
  onSelectProduct: (product: FragranceProduct) => void;
  onAddToCart: (product: FragranceProduct, variant: FragranceVariant, quantity: number) => void;
  onBuyNow: (product: FragranceProduct, variant: FragranceVariant, quantity: number) => void;
}

export function ProductDetailPage({
  product,
  products = FRAGRANCES,
  initialVariant,
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
}: ProductDetailPageProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    initialVariant?.id ?? product.variants[0].id
  );
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    setSelectedVariantId(initialVariant?.id ?? product.variants[0].id);
    setQuantity(1);
    setAddedFeedback(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [product, initialVariant]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const isOutOfStock = activeVariant.stockCount <= 0;
  const clampedQty = isOutOfStock ? 1 : Math.min(quantity, activeVariant.stockCount);
  const totalPrice = activeVariant.price * clampedQty;

  const companionProduct = products.find((item) => item.id !== product.id);

  const handleAdd = () => {
    onAddToCart(product, activeVariant, clampedQty);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <div className="bg-[#FFF8F6] text-[#3B1B24] pt-24 md:pt-28 pb-20 sm:pb-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Breadcrumb & Back Control */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EED8DF] pb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase text-[#6E4752] transition-colors hover:text-[#B5536B] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Collection</span>
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#784E5A]">
            <button
              type="button"
              onClick={onBack}
              className="hover:text-[#B5536B] transition-colors cursor-pointer"
            >
              Collection
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#3B1B24]">{product.name}</span>
          </nav>
        </div>

        {/* Main PDP Split Grid */}
        <div className="mt-10 lg:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Product Gallery & Tactile Details */}
          <motion.div
            key={`${product.id}-gallery`}
            initial={{opacity: 0, y: 12}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.45, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-7 space-y-6"
          >
            <div className="aspect-square w-full overflow-hidden rounded-3xl bg-[#FDF0F3] border border-[#EED8DF] shadow-[0_20px_44px_-24px_rgba(145,70,92,0.18)]">
              <LuxuryImage
                src={product.image}
                alt={product.imageAlt}
                fallbackTitle={product.name}
                tone={product.surfaceTheme}
                loading="eager"
                className="h-full w-full object-cover object-center"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="overflow-hidden rounded-2xl bg-[#FDF0F3] aspect-[16/10] border border-[#EED8DF]">
                <LuxuryImage
                  src={UNBOXING_EXPERIENCE_IMAGE}
                  alt="IA Fragrance gift coffret presentation and 2 ml discovery sample"
                  fallbackTitle="Coffret Presentation"
                  tone="light"
                  loading="lazy"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div className="overflow-hidden rounded-2xl bg-[#FDF0F3] aspect-[16/10] border border-[#EED8DF]">
                <LuxuryImage
                  src={ATELIER_STORY_IMAGE}
                  alt="IA Fragrance sunlit rose and vanilla atelier workbench"
                  fallbackTitle="Atelier Formulation"
                  tone="light"
                  loading="lazy"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>

            {/* Technical & Craft Dossier */}
            <div className="rounded-2xl border border-[#EED8DF] bg-[#FDF0F3] p-6 grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                  Concentration
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#3B1B24]">
                  {product.concentration.replace(' Pure Oil Concentration', '')}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                  Maceration
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#3B1B24] tabular-nums">
                  {product.macerationDays} Days
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                  Longevity
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#3B1B24]">{product.longevity}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                  Projection
                </p>
                <p className="mt-1.5 text-sm font-medium text-[#3B1B24]">{product.sillage}</p>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Contiguous Sticky Purchase Module */}
          <motion.div
            key={`${product.id}-purchase`}
            initial={{opacity: 0, y: 12}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-5 lg:sticky lg:top-28 rounded-3xl bg-[#FFFDFC] border border-[#EED8DF] p-7 sm:p-9 shadow-[0_22px_48px_-24px_rgba(145,70,92,0.18)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
              <span>
                {product.number}. {product.subtitle}
              </span>
              <span>{product.olfactoryFamily}</span>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-4">
              <h1 className="font-serif text-4xl sm:text-[2.65rem] font-normal leading-[1.08] text-[#3B1B24]">
                {product.name}
              </h1>
              <span className="font-serif text-3xl text-[#B5536B] tabular-nums shrink-0">
                {formatPKR(activeVariant.price)}
              </span>
            </div>

            {/* Stock Availability Line */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#784E5A]">
              <span className="font-semibold text-[#3B1B24]">
                {product.availabilityLabel} · {activeVariant.stockCount} Flacons Available
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">SKU {activeVariant.sku}</span>
            </div>

            {/* Luxury Marketing Copy */}
            <div className="mt-6 space-y-3.5 text-[15px] leading-[1.7] text-[#5C3641]">
              <p>{product.description}</p>
              <p className="text-sm text-[#784E5A]">{product.editorialStory}</p>
            </div>

            {/* Volume & Quantity Controls */}
            <div className="mt-8 space-y-5 border-t border-[#EED8DF] pt-6">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold tracking-[0.14em] uppercase text-[#5C3641]">
                  Flacon Size
                </span>
                {product.variants.length > 1 ? (
                  <div className="inline-flex rounded-xl border border-[#EED8DF] bg-[#FDF0F3] p-1">
                    {product.variants.map((variant) => {
                      const isSelected = variant.id === activeVariant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setQuantity((prev) => Math.min(prev, variant.stockCount));
                          }}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#3B1B24] text-[#FFF8F6]'
                              : 'text-[#66414B] hover:text-[#3B1B24]'
                          }`}
                        >
                          {variant.volumeLabel}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="inline-flex min-h-[40px] items-center rounded-xl border border-[#EED8DF] bg-[#FDF0F3] px-4 py-2 text-xs font-semibold tabular-nums text-[#3B1B24]">
                    {activeVariant.volumeLabel}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold tracking-[0.14em] uppercase text-[#5C3641]">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-xl border border-[#EED8DF] bg-[#FDF0F3]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={clampedQty <= 1}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-l-xl text-[#3B1B24] transition-colors hover:bg-[#F5DCE3] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-11 text-center text-sm font-semibold tabular-nums text-[#3B1B24]">
                    {clampedQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(activeVariant.stockCount, q + 1))}
                    disabled={clampedQty >= activeVariant.stockCount}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-r-xl text-[#3B1B24] transition-colors hover:bg-[#F5DCE3] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Buy Now & Add to Bag Actions */}
            <div className="mt-7 space-y-3">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => onBuyNow(product, activeVariant, clampedQty)}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#B5536B] px-6 py-3.5 text-xs font-semibold tracking-[0.16em] uppercase text-white transition-colors duration-200 hover:bg-[#3B1B24] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>{isOutOfStock ? 'Out of Stock' : `Buy Now — ${formatPKR(totalPrice)}`}</span>
                {!isOutOfStock && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAdd}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D8B4BF] bg-[#FFF8F6] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-colors duration-200 hover:border-[#3B1B24] hover:bg-[#FDF0F3] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {isOutOfStock ? (
                  <span>Currently Unavailable</span>
                ) : addedFeedback ? (
                  <>
                    <Check className="h-4 w-4 text-[#B5536B]" aria-hidden="true" />
                    <span>Added {clampedQty} × {activeVariant.volumeLabel} to Cart</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppUrl(
                  buildProductOrderMessage({
                    productName: product.name,
                    volumeLabel: activeVariant.volumeLabel,
                    quantity: clampedQty,
                    unitPrice: activeVariant.price,
                  })
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="group w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#E3C1CB] bg-[#FDF0F3] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-all duration-200 hover:border-[#3E1D27] hover:bg-[#3E1D27] hover:text-white"
              >
                <WhatsAppIcon className="h-4 w-4 text-[#B5536B] transition-colors duration-200 group-hover:text-[#E8B4BC]" />
                <span>WhatsApp Order Now</span>
              </a>
            </div>

            {/* Full Olfactory Pyramid */}
            <div className="mt-8 border-t border-[#EED8DF] pt-6 space-y-4">
              <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5536B]">
                Olfactory Architecture
              </p>
              {[product.pyramid.top, product.pyramid.heart, product.pyramid.base].map((tier) => (
                <div key={tier.label} className="grid grid-cols-12 gap-3 text-sm">
                  <span className="col-span-4 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#784E5A] pt-0.5">
                    {tier.label}
                  </span>
                  <div className="col-span-8">
                    <p className="font-medium text-[#3B1B24]">{tier.notes}</p>
                    <p className="mt-0.5 text-xs text-[#784E5A]">Origin: {tier.origin}</p>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-6 border-t border-[#EED8DF] pt-5 text-xs leading-relaxed text-[#784E5A]">
              Includes a complimentary 2 ml trial atomizer and insured worldwide courier shipping in a velvet-lined keepsake coffret.
            </p>
          </motion.div>
        </div>

        {/* Companion Signature Fragrance Link (only the other 1 product) */}
        {companionProduct && (
          <div className="mt-20 border-t border-[#EED8DF] pt-14">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 rounded-3xl bg-[#FFFDFC] border border-[#EED8DF] p-7 sm:p-10 shadow-[0_18px_40px_-24px_rgba(145,70,92,0.16)]">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="h-24 w-28 shrink-0 overflow-hidden rounded-2xl bg-[#FDF0F3]">
                  <LuxuryImage
                    src={companionProduct.image}
                    alt={companionProduct.imageAlt}
                    fallbackTitle={companionProduct.name}
                    tone={companionProduct.surfaceTheme}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5536B]">
                    Discover the Companion Creation
                  </p>
                  <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-[#3B1B24]">
                    {companionProduct.name}
                  </h2>
                  <p className="mt-1.5 max-w-lg text-sm text-[#5C3641]">
                    {companionProduct.shortDescription}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectProduct(companionProduct)}
                className="inline-flex min-h-[46px] items-center gap-2.5 rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-colors hover:bg-[#B5536B] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore {companionProduct.name}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

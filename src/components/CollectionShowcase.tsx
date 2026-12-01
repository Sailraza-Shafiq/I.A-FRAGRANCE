import {useState} from 'react';
import {motion} from 'motion/react';
import {ArrowRight, Check, Minus, Plus, ShoppingBag} from 'lucide-react';
import {formatPKR, FRAGRANCES, FragranceProduct, FragranceVariant} from '../data/fragrances';
import {LuxuryImage} from './LuxuryImage';

interface CollectionShowcaseProps {
  products?: FragranceProduct[];
  onAddToCart: (product: FragranceProduct, variant: FragranceVariant, quantity: number) => void;
  onBuyNow: (product: FragranceProduct, variant: FragranceVariant, quantity: number) => void;
  onViewProduct: (product: FragranceProduct, activeVariant: FragranceVariant) => void;
}

export function CollectionShowcase({
  products = FRAGRANCES,
  onAddToCart,
  onBuyNow,
  onViewProduct,
}: CollectionShowcaseProps) {
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  const [quantities, setQuantities] = useState<Record<string, number>>({
    'black-wanted': 1,
    'pink-lattafa': 1,
  });

  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const updateQuantity = (productId: string, delta: number, maxStock: number) => {
    setQuantities((prev) => {
      const current = prev[productId] ?? 1;
      const next = Math.max(1, Math.min(maxStock, current + delta));
      return {...prev, [productId]: next};
    });
  };

  const handleAddClick = (product: FragranceProduct, variant: FragranceVariant, qty: number) => {
    onAddToCart(product, variant, qty);
    setJustAddedId(variant.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === variant.id ? null : curr));
    }, 1500);
  };

  return (
    <section
      id="collection"
      className="bg-[#FFF8F6] text-[#3B1B24] py-20 sm:py-28 lg:py-32 border-b border-[#EED8DF]"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-[#EED8DF]">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B5536B]">
              The Signature Collection
            </p>
            <h2 className="mt-3 font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-normal leading-[1.12] text-[#3B1B24]">
              {products.length === 2
                ? 'Two Singular Extraits de Parfum'
                : 'Signature Extraits de Parfum'}
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-[#6E4752]">
            {products.length === 2
              ? 'No seasonal clutter. IA Fragrance dedicates its entire atelier to two complementary creations—Black Wanted and Pink Lattafa.'
              : 'Small-batch Extraits de Parfum composed by IA Fragrance with ninety-day cold maceration and pure aromatic oils.'}
          </p>
        </div>

        {/* Product Architectural Showcase Grid */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12">
          {products.map((product, index) => {
            const activeVariantId = selectedVariants[product.id] ?? product.variants[0].id;
            const activeVariant =
              product.variants.find((v) => v.id === activeVariantId) ?? product.variants[0];
            const isOutOfStock = activeVariant.stockCount <= 0;
            const qty = isOutOfStock
              ? 1
              : Math.min(quantities[product.id] ?? 1, activeVariant.stockCount);
            const totalLinePrice = activeVariant.price * qty;
            const isAdded = justAddedId === activeVariant.id;

            return (
              <motion.article
                key={product.id}
                initial={{opacity: 0, y: 18}}
                whileInView={{opacity: 1, y: 0}}
                viewport={{once: true, margin: '-60px'}}
                transition={{duration: 0.6, delay: index * 0.1, ease: [0.16, 1, 0.3, 1]}}
                className="group flex flex-col justify-between rounded-3xl bg-[#FFFDFC] border border-[#EED8DF] p-4 sm:p-5 shadow-[0_20px_44px_-24px_rgba(145,70,92,0.18)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_28px_56px_-24px_rgba(145,70,92,0.26)]"
              >
                <div>
                  {/* Product Studio Frame */}
                  <button
                    type="button"
                    onClick={() => onViewProduct(product, activeVariant)}
                    aria-label={`View full details for ${product.name}`}
                    className="relative block w-full aspect-square overflow-hidden rounded-2xl bg-[#FDF0F3] cursor-pointer text-left"
                  >
                    <LuxuryImage
                      src={product.image}
                      alt={product.imageAlt}
                      fallbackTitle={product.name}
                      tone={product.surfaceTheme}
                      loading="eager"
                      className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </button>

                  {/* Product Typography & Metadata */}
                  <div className="px-3 pt-6 pb-4 sm:px-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tracking-[0.14em] uppercase text-[#8A5A67]">
                      <span>
                        {product.number}. {product.subtitle}
                      </span>
                      <span>{product.concentration}</span>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => onViewProduct(product, activeVariant)}
                        className="text-left font-serif text-3xl sm:text-[2.15rem] font-normal text-[#3B1B24] transition-colors hover:text-[#B5536B] cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <span className="font-serif text-2xl sm:text-[1.7rem] text-[#B5536B] tabular-nums shrink-0">
                        {formatPKR(activeVariant.price)}
                      </span>
                    </div>

                    {/* Clean Unboxed Stock Availability & Olfactory Family */}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#784E5A]">
                      <span className="font-semibold text-[#3B1B24]">
                        {product.availabilityLabel} ({activeVariant.stockCount} available)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.olfactoryFamily}</span>
                      <span aria-hidden="true">·</span>
                      <span>SKU {activeVariant.sku}</span>
                    </div>

                    <p className="mt-4 text-[15px] leading-[1.68] text-[#5C3641]">
                      {product.shortDescription}
                    </p>

                    <button
                      type="button"
                      onClick={() => onViewProduct(product, activeVariant)}
                      className="mt-4 inline-flex items-center gap-1.5 border-b border-[#E3C1CB] pb-0.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#B5536B] transition-colors hover:border-[#3B1B24] hover:text-[#3B1B24] cursor-pointer"
                    >
                      <span>View Fragrance Details</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {/* Olfactory Summary */}
                    <div className="mt-6 grid grid-cols-3 gap-4 border-t border-b border-[#EED8DF] py-5">
                      <div>
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                          Top
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#4E2B35]">
                          {product.pyramid.top.notes.split(',')[0]}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                          Heart
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#4E2B35]">
                          {product.pyramid.heart.notes.split(',')[0]}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#B5536B]">
                          Base
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#4E2B35]">
                          {product.pyramid.base.notes.split(',')[0]}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Controls Footer */}
                <div className="px-3 pb-3 sm:px-4 sm:pb-4 pt-1 flex flex-col gap-4">
                  {/* Volume & Quantity Row */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="block text-[11px] font-semibold tracking-[0.14em] uppercase text-[#784E5A] mb-1.5">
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
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [product.id]: variant.id,
                                  }));
                                  setQuantities((prev) => ({
                                    ...prev,
                                    [product.id]: Math.min(prev[product.id] ?? 1, variant.stockCount),
                                  }));
                                }}
                                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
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
                        <div className="inline-flex min-h-[38px] items-center rounded-xl border border-[#EED8DF] bg-[#FDF0F3] px-4 py-1.5 text-xs font-semibold tabular-nums text-[#3B1B24]">
                          {activeVariant.volumeLabel}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold tracking-[0.14em] uppercase text-[#784E5A] mb-1.5">
                        Quantity
                      </span>
                      <div className="inline-flex items-center rounded-xl border border-[#EED8DF] bg-[#FDF0F3]">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${product.name}`}
                          onClick={() => updateQuantity(product.id, -1, activeVariant.stockCount)}
                          disabled={qty <= 1}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-l-xl text-[#3B1B24] transition-colors hover:bg-[#F5DCE3] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-semibold tabular-nums text-[#3B1B24]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${product.name}`}
                          onClick={() => updateQuantity(product.id, 1, activeVariant.stockCount)}
                          disabled={qty >= activeVariant.stockCount}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-r-xl text-[#3B1B24] transition-colors hover:bg-[#F5DCE3] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons: Add to Cart + Buy Now */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleAddClick(product, activeVariant, qty)}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#B5536B] px-5 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors duration-200 hover:bg-[#3B1B24] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                    >
                      {isOutOfStock ? (
                        <span>Out of Stock</span>
                      ) : isAdded ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>Added to Cart</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add to Cart — {formatPKR(totalLinePrice)}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => onBuyNow(product, activeVariant, qty)}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D8B4BF] bg-[#FFF8F6] px-5 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-colors duration-200 hover:border-[#3B1B24] hover:bg-[#FDF0F3] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                    >
                      <span>{isOutOfStock ? 'Unavailable' : 'Buy Now'}</span>
                      {!isOutOfStock && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Olfactory Architecture Strip */}
        <div className="mt-14 rounded-3xl border border-[#EED8DF] bg-[#FDF0F3] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5536B]">
              Complimentary Trial Ritual
            </p>
            <p className="mt-2 leading-relaxed text-[#5C3641]">
              Every full-size flacon arrives accompanied by a matching 2 ml atomizer so you may wear the extrait on skin before opening the sealed coffret.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5536B]">
              Pure Extrait Strength
            </p>
            <p className="mt-2 leading-relaxed text-[#5C3641]">
              Blended at 28%–30% aromatic oil concentration with organic French beet alcohol—zero synthetic dyes, phthalates, or UV stabilizers.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5536B]">
              Insured White-Glove Dispatch
            </p>
            <p className="mt-2 leading-relaxed text-[#5C3641]">
              Complimentary tracked courier delivery worldwide on all orders, presented in our velvet-lined keepsake coffret.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

import {useEffect, useState} from 'react';
import {MotionConfig} from 'motion/react';
import {FRAGRANCES, FragranceProduct, FragranceVariant} from './data/fragrances';
import {fetchStorefrontProducts} from './services/productService';
import {Navbar} from './components/Navbar';
import {Hero} from './components/Hero';
import {CollectionShowcase} from './components/CollectionShowcase';
import {BrandStory} from './components/BrandStory';
import {WhyChooseUs} from './components/WhyChooseUs';
import {CustomerExperience} from './components/CustomerExperience';
import {Footer} from './components/Footer';
import {CartDrawer, CartItem} from './components/CartDrawer';
import {ProductDetailPage} from './components/ProductDetailPage';
import {AdminDashboard} from './components/AdminDashboard';
import {WhatsAppFloatingButton} from './components/WhatsAppFloatingButton';

const CART_STORAGE_KEY = 'ia_fragrance_cart';

function isAdminRoutePath(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/admin';
}

function getProductFromHash(products: FragranceProduct[]): FragranceProduct | null {
  const hash = window.location.hash;
  if (hash.startsWith('#product/')) {
    const slug = hash.replace('#product/', '');
    return products.find((item) => item.slug === slug) ?? null;
  }
  return null;
}

function loadSavedCart(products: FragranceProduct[]): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{variantId: string; quantity: number}>;
    if (!Array.isArray(parsed)) return [];

    const restored: CartItem[] = [];
    for (const entry of parsed) {
      for (const product of products) {
        const variant = product.variants.find((v) => v.id === entry.variantId);
        if (variant && entry.quantity > 0 && variant.stockCount > 0) {
          restored.push({
            product,
            variant,
            quantity: Math.min(variant.stockCount, entry.quantity),
          });
        }
      }
    }
    return restored;
  } catch {
    return [];
  }
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminRoutePath());
  const [products, setProducts] = useState<FragranceProduct[]>(FRAGRANCES);
  const [cartItems, setCartItems] = useState<CartItem[]>(() => loadSavedCart(FRAGRANCES));
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialStep, setCartInitialStep] = useState<'bag' | 'checkout'>('bag');
  const [activeProduct, setActiveProduct] = useState<FragranceProduct | null>(() =>
    getProductFromHash(FRAGRANCES)
  );
  const [activeInitialVariant, setActiveInitialVariant] = useState<FragranceVariant | null>(null);

  useEffect(() => {
    if (isAdminRoute) return;
    let active = true;
    void fetchStorefrontProducts().then((liveProducts) => {
      if (!active || liveProducts.length === 0) return;
      setProducts(liveProducts);
      setActiveProduct((prev) => {
        const fromHash = getProductFromHash(liveProducts);
        if (fromHash) return fromHash;
        return prev ? liveProducts.find((p) => p.slug === prev.slug) ?? null : null;
      });
      setCartItems((prev) => {
        if (prev.length === 0) {
          return loadSavedCart(liveProducts);
        }
        return prev
          .map((item) => {
            const matchedProduct = liveProducts.find((p) =>
              p.variants.some((v) => v.id === item.variant.id)
            );
            const matchedVariant = matchedProduct?.variants.find(
              (v) => v.id === item.variant.id
            );
            if (!matchedProduct || !matchedVariant || matchedVariant.stockCount <= 0) {
              return null;
            }
            return {
              product: matchedProduct,
              variant: matchedVariant,
              quantity: Math.min(matchedVariant.stockCount, item.quantity),
            };
          })
          .filter((entry): entry is CartItem => entry !== null);
      });
    });
    return () => {
      active = false;
    };
  }, [isAdminRoute]);

  useEffect(() => {
    const handleRouteChange = () => {
      setIsAdminRoute(isAdminRoutePath());
      setActiveProduct(getProductFromHash(products));
    };
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, [products]);

  useEffect(() => {
    try {
      const compact = cartItems.map((item) => ({
        variantId: item.variant.id,
        quantity: item.quantity,
      }));
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage errors
    }
  }, [cartItems]);

  const totalCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const upsertCartItem = (
    product: FragranceProduct,
    variant: FragranceVariant,
    quantity: number
  ) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => item.variant.id === variant.id);
      if (existing) {
        const nextQty = Math.min(variant.stockCount, existing.quantity + quantity);
        return prev.map((item) =>
          item.variant.id === variant.id ? {...item, quantity: nextQty} : item
        );
      }
      return [
        ...prev,
        {product, variant, quantity: Math.min(variant.stockCount, Math.max(1, quantity))},
      ];
    });
  };

  const handleAddToCart = (
    product: FragranceProduct,
    variant: FragranceVariant,
    quantity = 1
  ) => {
    upsertCartItem(product, variant, quantity);
    setCartInitialStep('bag');
    setCartOpen(true);
  };

  const handleBuyNow = (
    product: FragranceProduct,
    variant: FragranceVariant,
    quantity = 1
  ) => {
    upsertCartItem(product, variant, quantity);
    setCartInitialStep('checkout');
    setCartOpen(true);
  };

  const handleUpdateQuantity = (variantId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.variant.id !== variantId) return item;
          const nextQty = Math.min(item.variant.stockCount, item.quantity + delta);
          return {...item, quantity: nextQty};
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (variantId: string) => {
    setCartItems((prev) => prev.filter((item) => item.variant.id !== variantId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const openProductPage = (product: FragranceProduct, variant: FragranceVariant | null = null) => {
    setActiveInitialVariant(variant);
    setActiveProduct(product);
    window.history.pushState(null, '', `#product/${product.slug}`);
  };

  const returnToCollection = () => {
    setActiveProduct(null);
    setActiveInitialVariant(null);
    window.history.pushState(null, '', '#collection');
    window.setTimeout(() => {
      document.querySelector('#collection')?.scrollIntoView({behavior: 'smooth'});
    }, 40);
  };

  const handleNavigateSection = (href: string) => {
    if (href === '#contact') {
      document.querySelector('#contact')?.scrollIntoView({behavior: 'smooth'});
      return;
    }

    if (activeProduct) {
      setActiveProduct(null);
      setActiveInitialVariant(null);
      window.history.pushState(null, '', href);
      window.setTimeout(() => {
        document.querySelector(href)?.scrollIntoView({behavior: 'smooth'});
      }, 40);
      return;
    }

    document.querySelector(href)?.scrollIntoView({behavior: 'smooth'});
  };

  const scrollToCollection = () => {
    document.querySelector('#collection')?.scrollIntoView({behavior: 'smooth'});
  };

  if (isAdminRoute) {
    return (
      <MotionConfig reducedMotion="user">
        <AdminDashboard />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FFF8F6] text-[#3B1B24]">
        <Navbar
          cartCount={totalCount}
          solid={Boolean(activeProduct)}
          onOpenCart={() => {
            setCartInitialStep('bag');
            setCartOpen(true);
          }}
          onNavigateSection={handleNavigateSection}
        />

        <main>
          {activeProduct ? (
            <ProductDetailPage
              product={activeProduct}
              products={products}
              initialVariant={activeInitialVariant}
              onBack={returnToCollection}
              onSelectProduct={(next) => openProductPage(next, null)}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
            />
          ) : (
            <>
              <Hero onShopNow={scrollToCollection} />

              <CollectionShowcase
                products={products}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                onViewProduct={openProductPage}
              />

              <BrandStory />

              <WhyChooseUs />

              <CustomerExperience onExploreCollection={scrollToCollection} />
            </>
          )}
        </main>

        <Footer />

        <CartDrawer
          isOpen={cartOpen}
          initialStep={cartInitialStep}
          items={cartItems}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
        />

        {!cartOpen && <WhatsAppFloatingButton />}
      </div>
    </MotionConfig>
  );
}

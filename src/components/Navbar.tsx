import {useEffect, useState} from 'react';
import {Menu, ShoppingBag, X} from 'lucide-react';

interface NavbarProps {
  cartCount: number;
  solid?: boolean;
  onOpenCart: () => void;
  onNavigateSection: (href: string) => void;
}

const NAV_LINKS = [
  {label: 'Home', href: '#home'},
  {label: 'Collection', href: '#collection'},
  {label: 'About', href: '#about'},
  {label: 'Contact', href: '#contact'},
];

export function Navbar({cartCount, solid = false, onOpenCart, onNavigateSection}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (href: string) => {
    setMobileMenuOpen(false);
    onNavigateSection(href);
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        solid || scrolled || mobileMenuOpen
          ? 'bg-[#FFF8F6]/94 backdrop-blur-md border-b border-[#EED8DF] shadow-[0_8px_24px_-18px_rgba(145,70,92,0.22)]'
          : 'bg-[#FFF8F6]/70 backdrop-blur-sm border-b border-[#EED8DF]/45'
      }`}
    >
      <div className="mx-auto flex h-16 md:h-20 max-w-7xl items-center justify-between gap-8 px-5 sm:px-8 lg:px-12">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('#home');
          }}
          className="font-serif text-lg sm:text-xl font-semibold tracking-[0.2em] text-[#3B1B24] whitespace-nowrap shrink-0 transition-opacity duration-200 hover:opacity-80"
        >
          IA FRAGRANCE
        </a>

        {/* Zone 2: Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-8 lg:gap-10">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(item.href);
              }}
              className="group relative py-1 text-xs font-medium tracking-[0.15em] uppercase text-[#5C3641] transition-colors duration-200 hover:text-[#B5536B] whitespace-nowrap shrink-0"
            >
              {item.label}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[1.5px] origin-left scale-x-0 rounded-full bg-[#B5536B] transition-transform duration-200 ease-out group-hover:scale-x-100"
              />
            </a>
          ))}
        </nav>

        {/* Zone 3: Primary Action (Shopping Bag) + Mobile Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open shopping bag, ${cartCount} items`}
            className="inline-flex min-h-[42px] items-center gap-2.5 rounded-xl border border-[#E3C1CB] bg-[#FFFDFC] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] transition-all duration-200 hover:border-[#B5536B] hover:bg-[#B5536B] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#3B1B24] transition-colors hover:bg-[#FDF0F3] hover:text-[#B5536B] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-[#EED8DF] bg-[#FFF8F6] px-6 py-5 md:hidden"
        >
          <ul className="flex flex-col divide-y divide-[#EED8DF]">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.href);
                  }}
                  className="flex min-h-[48px] items-center justify-between text-sm font-medium tracking-[0.14em] uppercase text-[#3B1B24] transition-colors hover:text-[#B5536B]"
                >
                  <span>{item.label}</span>
                  <span className="text-[#B5536B]">→</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

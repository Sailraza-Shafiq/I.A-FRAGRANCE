import {motion} from 'motion/react';
import {ArrowRight} from 'lucide-react';
import {HERO_IMAGE} from '../data/fragrances';
import {LuxuryImage} from './LuxuryImage';

interface HeroProps {
  onShopNow: () => void;
}

export function Hero({onShopNow}: HeroProps) {
  return (
    <section
      id="home"
      className="relative overflow-hidden bg-gradient-to-b from-[#FDF0F3] via-[#FFF8F6] to-[#FFF8F6] pt-28 pb-16 sm:pt-32 sm:pb-24 lg:pt-36 lg:pb-28 border-b border-[#EED8DF]"
    >
      {/* Subtle warm radial blush ambiance */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[420px] rounded-full bg-[#F7D7E0]/45 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          {/* Left Editorial Column */}
          <motion.div
            initial={{opacity: 0, y: 18}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.75, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-6 flex flex-col justify-center py-2"
          >
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B5536B]">
              Haute Parfumerie · Small-Batch Extraits
            </p>

            <h1 className="mt-4 font-serif text-[clamp(2.65rem,5vw,4.35rem)] font-normal leading-[1.06] tracking-[-0.01em] text-[#3B1B24]">
              Softly Sculpted in{' '}
              <span className="italic text-[#B5536B]">Rose, Amber &amp; Silk</span>
            </h1>

            <p className="mt-6 max-w-xl text-base sm:text-[17px] leading-[1.7] text-[#66414B]">
              IA Fragrance distills tender Damask rose, Madagascar vanilla, and smoky oud into two enduring Extraits de Parfum—macerated ninety days for a warm, lingering sweetness on skin.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={onShopNow}
                className="group inline-flex min-h-[50px] items-center gap-3 rounded-xl bg-[#B5536B] px-8 py-3.5 text-xs font-semibold tracking-[0.16em] uppercase text-white shadow-[0_14px_28px_-12px_rgba(181,83,107,0.55)] transition-all duration-200 hover:bg-[#3B1B24] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Shop Now</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>

              <a
                href="#about"
                onClick={(e) => {
                  e.preventDefault();
                  document.querySelector('#about')?.scrollIntoView({behavior: 'smooth'});
                }}
                className="inline-flex min-h-[44px] items-center border-b border-[#C78C9B] pb-1 text-xs font-semibold tracking-[0.16em] uppercase text-[#5C3641] transition-colors duration-200 hover:border-[#B5536B] hover:text-[#B5536B] whitespace-nowrap shrink-0"
              >
                The House Story
              </a>
            </div>
          </motion.div>

          {/* Right Sunlit Campaign Frame */}
          <motion.div
            initial={{opacity: 0, y: 18}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.85, delay: 0.1, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-6"
          >
            <div className="aspect-square w-full overflow-hidden rounded-3xl border border-[#EED8DF] bg-[#FDF0F3] shadow-[0_28px_56px_-26px_rgba(145,70,92,0.28)]">
              <LuxuryImage
                src={HERO_IMAGE}
                alt="IA Fragrance Pink Lattafa 50 ml perfume bottle resting on gold-embroidered velvet"
                fallbackTitle="IA Fragrance"
                tone="light"
                loading="eager"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

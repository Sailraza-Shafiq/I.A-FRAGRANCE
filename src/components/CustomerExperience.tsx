import {motion} from 'motion/react';
import {CLIENT_TESTIMONIALS, UNBOXING_EXPERIENCE_IMAGE} from '../data/fragrances';
import {LuxuryImage} from './LuxuryImage';

interface CustomerExperienceProps {
  onExploreCollection: () => void;
}

export function CustomerExperience({onExploreCollection}: CustomerExperienceProps) {
  return (
    <section
      aria-labelledby="experience-heading"
      className="bg-[#FFF8F6] text-[#3B1B24] py-20 sm:py-28 lg:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Unboxing Ritual Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center pb-16 sm:pb-20 border-b border-[#EED8DF]">
          <motion.div
            initial={{opacity: 0, y: 16}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-60px'}}
            transition={{duration: 0.65, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-7 overflow-hidden rounded-3xl border border-[#EED8DF] bg-[#FDF0F3] aspect-[16/9] shadow-[0_22px_48px_-24px_rgba(145,70,92,0.2)]"
          >
            <LuxuryImage
              src={UNBOXING_EXPERIENCE_IMAGE}
              alt="IA Fragrance gift coffret lined with ivory suede and champagne gold sample atomizer"
              fallbackTitle="The Unboxing Ritual"
              tone="light"
              loading="lazy"
              className="h-full w-full object-cover object-center"
            />
          </motion.div>

          <motion.div
            initial={{opacity: 0, y: 16}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-60px'}}
            transition={{duration: 0.65, delay: 0.1, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-5"
          >
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B5536B]">
              The Client Experience
            </p>
            <h2
              id="experience-heading"
              className="mt-3 font-serif text-3xl sm:text-4xl font-normal leading-[1.15] text-[#3B1B24]"
            >
              A Sweet Sensory Ritual Before the Seal Breaks
            </h2>
            <p className="mt-5 text-[15px] leading-[1.72] text-[#5C3641]">
              Every order arrives in a weighted keepsake coffret lined with warm ivory suede. Seated beside your wax-sealed flacon is a complimentary 2 ml gold-capped trial vial—wear the fragrance over forty-eight hours with complete peace of mind.
            </p>

            <div className="mt-7 space-y-3 border-t border-[#EED8DF] pt-6 text-sm text-[#4E2B35]">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">Complimentary 2 ml Trial Atomizer</span>
                <span className="text-xs text-[#784E5A]">Included</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">30-Day Unsealed Flacon Return</span>
                <span className="text-xs text-[#784E5A]">Worldwide</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">Handwritten Batch Card &amp; Gift Note</span>
                <span className="text-xs text-[#784E5A]">On Request</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onExploreCollection}
              className="mt-8 inline-flex min-h-[48px] items-center rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-7 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#3B1B24] transition-colors duration-200 hover:bg-[#B5536B] hover:text-white cursor-pointer"
            >
              Select Your Fragrance
            </button>
          </motion.div>
        </div>

        {/* Client Reflections */}
        <div className="pt-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B5536B]">
                Client Impressions
              </p>
              <h3 className="mt-2 font-serif text-2xl sm:text-3xl font-normal text-[#3B1B24]">
                Worn Across Paris, London, and Milan
              </h3>
            </div>
            <p className="text-xs text-[#784E5A]">
              Verified Flacon Collectors · 2026 Batch Editions
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {CLIENT_TESTIMONIALS.map((item) => (
              <blockquote
                key={item.id}
                className="flex flex-col justify-between rounded-2xl bg-[#FFFDFC] border border-[#EED8DF] p-7 sm:p-8 shadow-[0_14px_34px_-22px_rgba(145,70,92,0.16)]"
              >
                <p className="font-serif text-lg sm:text-[19px] leading-[1.58] text-[#3B1B24] italic">
                  “{item.quote}”
                </p>

                <footer className="mt-7 border-t border-[#EED8DF] pt-5">
                  <p className="text-sm font-semibold text-[#3B1B24]">{item.author}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#784E5A]">
                    <span>{item.role}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.city}</span>
                  </div>
                  <p className="mt-2 text-xs font-semibold tracking-[0.08em] uppercase text-[#B5536B]">
                    {item.fragrance}
                  </p>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

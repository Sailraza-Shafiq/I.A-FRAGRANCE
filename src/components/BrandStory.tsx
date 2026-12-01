import {motion} from 'motion/react';
import {ATELIER_STORY_IMAGE} from '../data/fragrances';
import {LuxuryImage} from './LuxuryImage';

export function BrandStory() {
  return (
    <section
      id="about"
      className="bg-[#FDF0F3] text-[#3B1B24] py-20 sm:py-28 lg:py-32 border-b border-[#EED8DF]"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
          {/* Editorial Documentary Portrait */}
          <motion.div
            initial={{opacity: 0, y: 18}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-80px'}}
            transition={{duration: 0.7, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-5"
          >
            <div className="h-full min-h-[420px] lg:min-h-[580px] overflow-hidden rounded-3xl border border-[#EED8DF] bg-[#FFF8F6] shadow-[0_24px_48px_-24px_rgba(145,70,92,0.22)]">
              <LuxuryImage
                src={ATELIER_STORY_IMAGE}
                alt="IA Fragrance sunlit perfumery workbench with rose-glass essence bottles, fresh pink Damask roses, and Madagascar vanilla pods"
                fallbackTitle="IA Fragrance Atelier"
                tone="light"
                loading="lazy"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </motion.div>

          {/* Brand Story Copy */}
          <motion.div
            initial={{opacity: 0, y: 18}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-80px'}}
            transition={{duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-7 flex flex-col justify-between py-2"
          >
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B5536B]">
                The Maison Story
              </p>
              <h2 className="mt-4 font-serif text-3xl sm:text-4xl lg:text-[2.85rem] font-normal leading-[1.12] text-[#3B1B24]">
                Perfumery Stripped Back to Grace and Time
              </h2>

              <div className="mt-8 space-y-5 max-w-2xl text-[15px] sm:text-base leading-[1.78] text-[#5C3641]">
                <p>
                  IA Fragrance was founded on a quiet refusal: modern perfumery produces too many fleeting releases and too little patience. Rather than chasing seasonal trends, our house devotes its craft to two permanent Extraits de Parfum—each treated as a tender balance of petal, wood, and warmth.
                </p>
                <p>
                  Every batch begins with harvest-dated botanicals—three-year cured Florentine iris rhizomes, first-harvest Damask rose petals, aged Laotian oud, and Madagascar vanilla pods. Once blended, each creation rests undisturbed for ninety days before being hand-poured into heavy European crystal flacons.
                </p>
                <p>
                  Finished with brushed champagne-brass caps and ribbon-kissed linen coffrets, an IA Fragrance flacon is designed to grace your dressing table like a treasured keepsake—and linger softly on silk and skin long past dusk.
                </p>
              </div>
            </div>

            {/* Quantitative Craft Strip */}
            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-6 border-t border-[#E5C8D1] pt-8">
              <div>
                <p className="font-serif text-3xl text-[#B5536B] tabular-nums">90 Days</p>
                <p className="mt-1.5 text-xs leading-snug text-[#6E4752]">
                  Cold glass maceration per batch
                </p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[#B5536B] tabular-nums">28–30%</p>
                <p className="mt-1.5 text-xs leading-snug text-[#6E4752]">
                  Pure aromatic extrait concentration
                </p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[#B5536B] tabular-nums">250</p>
                <p className="mt-1.5 text-xs leading-snug text-[#6E4752]">
                  Hand-numbered flacons per bottling
                </p>
              </div>
              <div>
                <p className="font-serif text-3xl text-[#B5536B] tabular-nums">12+ Hrs</p>
                <p className="mt-1.5 text-xs leading-snug text-[#6E4752]">
                  Measured longevity on skin &amp; silk
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

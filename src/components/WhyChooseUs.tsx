import {motion} from 'motion/react';

const PILLARS = [
  {
    index: '01.',
    title: 'True Extrait Concentration',
    detail:
      'Formulated between 28% and 30% aromatic oil concentration—nearly double standard Eau de Parfum—so every drop unfolds softly across twelve hours without sharp alcohol burn.',
  },
  {
    index: '02.',
    title: 'Uncompromised Raw Botanicals',
    detail:
      'We source first-harvest Damask rose, Madagascar vanilla pods, and aged Laotian oud rather than hollow aroma-chemical shortcuts.',
  },
  {
    index: '03.',
    title: 'Curated Discipline of Two',
    detail:
      'By focusing exclusively on Black Wanted and Pink Lattafa, every milliliter receives obsessive batch-to-batch calibration and ninety-day maturation.',
  },
  {
    index: '04.',
    title: 'First-Wear Assurance',
    detail:
      'Each full flacon ships with a matching 2 ml glass trial atomizer outside the main seal, allowing you to live with the fragrance on skin before opening your numbered bottle.',
  },
];

export function WhyChooseUs() {
  return (
    <section
      aria-labelledby="why-ia-heading"
      className="bg-[#3E1D27] text-[#FFF8F6] py-20 sm:py-28 border-b border-[#E8B4BC]/20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-[#F9E4EA]/15">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[#E8B4BC]">
              Why Choose IA Fragrance
            </p>
            <h2
              id="why-ia-heading"
              className="mt-3 font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-normal leading-[1.14] text-[#FFFDFC]"
            >
              Measured Tenderness in Every Detail
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-[#F9E4EA]/78">
            Four standards that govern how every IA Fragrance extrait is sourced, aged, bottled, and delivered to your door.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((pillar, idx) => (
            <motion.div
              key={pillar.index}
              initial={{opacity: 0, y: 16}}
              whileInView={{opacity: 1, y: 0}}
              viewport={{once: true, margin: '-60px'}}
              transition={{duration: 0.55, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1]}}
              className="rounded-2xl border border-[#E8B4BC]/22 bg-[#4A232E]/55 p-6"
            >
              <span className="font-serif text-2xl text-[#E8B4BC] tabular-nums">
                {pillar.index}
              </span>
              <h3 className="mt-3.5 font-serif text-2xl font-normal text-[#FFFDFC]">
                {pillar.title}
              </h3>
              <p className="mt-3 text-sm leading-[1.7] text-[#F9E4EA]/80">
                {pillar.detail}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export interface FragranceVariant {
  id: string;
  volumeLabel: string;
  volumeMl: number;
  /** Price in PKR — edit directly here to update storefront pricing */
  price: number;
  sku: string;
  /** Live editable stock count for this bottle size */
  stockCount: number;
}

export function formatPKR(amount: number): string {
  const value = Number(amount || 0);
  return `PKR ${value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface OlfactoryTier {
  label: string;
  notes: string;
  origin: string;
}

export interface FragranceProduct {
  id: string;
  slug: string;
  number: string;
  name: string;
  subtitle: string;
  concentration: string;
  olfactoryFamily: string;
  shortDescription: string;
  description: string;
  editorialStory: string;
  storyNote: string;
  image: string;
  imageAlt: string;
  surfaceTheme: 'dark' | 'light';
  macerationDays: number;
  longevity: string;
  sillage: string;
  availabilityLabel: string;
  variants: FragranceVariant[];
  pyramid: {
    top: OlfactoryTier;
    heart: OlfactoryTier;
    base: OlfactoryTier;
  };
}

/**
 * Centralized Storefront Catalog
 * Only these two signature perfumes exist in IA Fragrance.
 * Update prices, stock counts, and marketing descriptions here.
 */
export const FRAGRANCES: FragranceProduct[] = [
  {
    id: 'black-wanted',
    slug: 'black-wanted',
    number: '01',
    name: 'Black Wanted',
    subtitle: 'Extrait de Parfum',
    concentration: '30% Pure Oil Concentration',
    olfactoryFamily: 'Smoky Woody Amber',
    shortDescription:
      'Charred cardamom, smoked oud wood, and burnished dark ambergris sculpted for commanding evening presence.',
    description:
      'Black Wanted opens with a sharp flash of roasted black cardamom and dry saffron threads before sinking into smoky Laotian oud, dark leather, and warm resinous ambergris. Built for magnetic after-dark poise, it wears like tailored obsidian wool.',
    editorialStory:
      'Composed as a study in nocturnal contrast, Black Wanted pairs dry mineral woods with molten amber resins. Ninety days of cold maceration in darkened glass vessels smooth every edge into an unbroken ribbon of velvet smoke.',
    storyNote: 'Macerated for 90 days in darkened glass amphorae to deepen its smoked-wood resonance.',
    image: '/assets/aistudio/Black_Wanted_Perfume_on_Golden_Marble_75541ccb.png',
    imageAlt: 'IA Fragrance Black Wanted 50 ml perfume bottle resting on black and golden marble',
    surfaceTheme: 'dark',
    macerationDays: 90,
    longevity: '12–14 Hours on Skin',
    sillage: 'Commanding & Architectural',
    availabilityLabel: 'In Stock',
    variants: [
      {
        id: 'black-wanted-50',
        volumeLabel: '50 ml',
        volumeMl: 50,
        price: 2199,
        sku: 'IA-BW-050',
        stockCount: 14,
      },
    ],
    pyramid: {
      top: {
        label: 'Top Notes',
        notes: 'Roasted Black Cardamom, Red Saffron, Bergamot Zest',
        origin: 'Guatemala & Khorasan',
      },
      heart: {
        label: 'Heart Notes',
        notes: 'Smoked Laotian Oud, Black Iris, Incense Resin',
        origin: 'Luang Prabang & Oman',
      },
      base: {
        label: 'Base Notes',
        notes: 'Dark Ambergris, Aged Mysore Sandalwood, Charred Vetiver',
        origin: 'Haiti & Grasse',
      },
    },
  },
  {
    id: 'pink-lattafa',
    slug: 'pink-lattafa',
    number: '02',
    name: 'Pink Lattafa',
    subtitle: 'Extrait de Parfum',
    concentration: '28% Pure Oil Concentration',
    olfactoryFamily: 'Velvet Floral Musk',
    shortDescription:
      'Damask rose petals, Florentine white iris, and sunlit silk musk resting over warm cashmere vanilla.',
    description:
      'Pink Lattafa captures the quiet glow of golden hour on warm stone. Crisp pink peppercorn and white lychee lift an opulent heart of Damask rose and powdery iris butter, settling into creamy cashmere wood, ambrette musk, and Madagascar vanilla.',
    editorialStory:
      'Designed with luminous restraint, Pink Lattafa avoids sugary cliché—anchoring tender rose absolutes in dry Florentine orris root and tactile skin musks so the trail feels effortless from morning light into late evening.',
    storyNote: 'Blended with first-harvest Damask rose petals and three-year aged iris rhizomes.',
    image: '/assets/aistudio/Pink_Lattafa_Perfume_on_Velvet_4b5ace88.png',
    imageAlt: 'IA Fragrance Pink Lattafa 50 ml perfume bottle resting on gold-embroidered burgundy velvet',
    surfaceTheme: 'light',
    macerationDays: 90,
    longevity: '10–12 Hours on Skin',
    sillage: 'Luminous & Intimate',
    availabilityLabel: 'In Stock',
    variants: [
      {
        id: 'pink-lattafa-50',
        volumeLabel: '50 ml',
        volumeMl: 50,
        price: 2199,
        sku: 'IA-PL-050',
        stockCount: 18,
      },
    ],
    pyramid: {
      top: {
        label: 'Top Notes',
        notes: 'Pink Peppercorn, Calabrian Bergamot, White Lychee',
        origin: 'Réunion & Reggio Calabria',
      },
      heart: {
        label: 'Heart Notes',
        notes: 'Damask Rose Absolute, Florentine Iris Pallida, Peony Silk',
        origin: 'Isparta & Tuscany',
      },
      base: {
        label: 'Base Notes',
        notes: 'Ambrette Seed Musk, Cashmere Cedar, Madagascar Vanilla Pod',
        origin: 'Peru & Sava',
      },
    },
  },
];

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  city: string;
  fragrance: string;
}

export const CLIENT_TESTIMONIALS: Testimonial[] = [
  {
    id: 'claire-beaumont',
    quote:
      'The complimentary 2 ml trial vial convinced me before I even broke the black wax seal on my 50 ml flacon. Black Wanted clings to wool coats for days—smoky cardamom and dark ambergris without a trace of synthetic sweetness.',
    author: 'Claire Beaumont',
    role: 'Art Advisor, Galerie Rive Gauche',
    city: 'Paris',
    fragrance: 'Black Wanted · 50 ml',
  },
  {
    id: 'tariq-al-mansoor',
    quote:
      'Rarely does a contemporary house commit to two creations with this level of discipline. Pink Lattafa feels like warm sunlit silk over bare skin—poised from morning gallery openings through late dinner.',
    author: 'Tariq Al-Mansoor',
    role: 'Principal Architect',
    city: 'London',
    fragrance: 'Pink Lattafa · 50 ml',
  },
  {
    id: 'elena-marchetti',
    quote:
      'From the weighted brushed-brass cap to the suede-lined coffret, every tactile millimeter feels intentional. I wear Pink Lattafa by day and layer Black Wanted at dusk.',
    author: 'Elena Marchetti',
    role: 'Editorial Director',
    city: 'Milan',
    fragrance: 'Black Wanted & Pink Lattafa · 50 ml',
  },
];

export const HERO_IMAGE = '/assets/aistudio/Pink_Lattafa_Perfume_on_Velvet_4b5ace88.png';
export const ATELIER_STORY_IMAGE = '/src/assets/images/story_sweet_atelier_1796064582528.jpg';
export const UNBOXING_EXPERIENCE_IMAGE = '/src/assets/images/ritual_unboxing_experience_1795960036016.jpg';

export interface StoredProductDTO {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  concentration?: string;
  olfactory_family?: string;
  price: number;
  volume_label?: string;
  volume_ml?: number;
  sku?: string;
  stock_count: number;
  description?: string;
  image_url: string;
  surface_theme?: 'dark' | 'light';
}

export function mapStoredProductToFragrance(
  record: StoredProductDTO,
  index: number
): FragranceProduct {
  const preset = FRAGRANCES.find((item) => item.slug === record.slug);
  const volumeMl = Number(record.volume_ml || 50);
  const volumeLabel = record.volume_label || `${volumeMl} ml`;
  const stockCount = Math.max(0, Number(record.stock_count ?? 0));
  const price = Math.max(1, Number(record.price ?? 2199));
  const description = (record.description ?? '').trim();

  const shortDescription = description
    ? description.length > 155
      ? `${description.slice(0, 152).trimEnd()}...`
      : description
    : preset?.shortDescription ??
      'Small-batch Extrait de Parfum crafted by IA Fragrance with ninety-day cold maceration for lasting skin radiance.';

  const fullDescription =
    description ||
    preset?.description ||
    'Composed in small numbered batches by IA Fragrance, this Extrait de Parfum balances rich natural botanicals and warm skin musks for an unforgettable, lingering signature.';

  return {
    id: record.id,
    slug: record.slug,
    number: String(index + 1).padStart(2, '0'),
    name: record.name,
    subtitle: record.subtitle || preset?.subtitle || 'Extrait de Parfum',
    concentration:
      record.concentration || preset?.concentration || '30% Pure Oil Concentration',
    olfactoryFamily:
      record.olfactory_family || preset?.olfactoryFamily || 'Signature Extrait',
    shortDescription,
    description: fullDescription,
    editorialStory:
      preset?.editorialStory ??
      'Macerated slowly in darkened glass vessels so every aromatic accord unfolds smoothly from the first mist to late evening.',
    storyNote:
      preset?.storyNote ??
      'Bottled by hand in 50 ml crystal flacons by IA Fragrance.',
    image: record.image_url || preset?.image || HERO_IMAGE,
    imageAlt: `IA Fragrance ${record.name} ${volumeLabel} perfume bottle`,
    surfaceTheme: record.surface_theme === 'dark' ? 'dark' : 'light',
    macerationDays: preset?.macerationDays ?? 90,
    longevity: preset?.longevity ?? '10–12 Hours on Skin',
    sillage: preset?.sillage ?? 'Luminous & Lasting',
    availabilityLabel: stockCount > 0 ? 'In Stock' : 'Out of Stock',
    variants: [
      {
        id: `${record.slug}-${volumeMl}`,
        volumeLabel,
        volumeMl,
        price,
        sku: record.sku || `IA-${record.slug.slice(0, 4).toUpperCase()}-050`,
        stockCount,
      },
    ],
    pyramid: preset?.pyramid ?? {
      top: {
        label: 'Top Notes',
        notes: 'Bergamot Zest, Pink Pepper, Spiced Mandarin',
        origin: 'Calabria & Grasse',
      },
      heart: {
        label: 'Heart Notes',
        notes: 'Damask Rose, White Iris, Warm Incense',
        origin: 'Isparta & Florence',
      },
      base: {
        label: 'Base Notes',
        notes: 'Madagascar Vanilla, Sandalwood, Silk Musk',
        origin: 'Sava & Mysore',
      },
    },
  };
}

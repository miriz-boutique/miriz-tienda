import type { ClothingSize, Product, ProductVariant } from '../types/index';

export const CATALOG_V2_MEDIA_BASE =
  'https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/products/catalogo/';

const img = (file: string) => `${CATALOG_V2_MEDIA_BASE}${file}`;

const BASE_SIZES: ClothingSize[] = ['XS', 'S', 'M', 'L'];
const SIZES: ClothingSize[] = ['XS', 'S', 'M', 'L', 'XL'];
const STOCK_BY_SIZE: Record<ClothingSize, number> = {
  XS: 7,
  S: 7,
  M: 7,
  L: 5,
  XL: 5,
  'Única': 0
};

interface ColorSpec {
  name: string;
  hex: string;
  code: string;
  photos: string[];
}

const buildVariants = (
  productId: string,
  num: string,
  price: number,
  colors: ColorSpec[]
): ProductVariant[] => [
  ...colors.flatMap((c, ci) =>
    BASE_SIZES.map((size, si) => ({
      id: `v-${num}-${ci * BASE_SIZES.length + si + 1}`,
      productId,
      colorName: c.name,
      colorHex: c.hex,
      size,
      price,
      stock: STOCK_BY_SIZE[size],
      sku: `MIRIZ-${num}-${c.code}-${size}`
    }))
  ),
  ...colors.map((c, ci) => ({
    id: `v-${num}-${colors.length * BASE_SIZES.length + ci + 1}`,
    productId,
    colorName: c.name,
    colorHex: c.hex,
    size: 'XL' as ClothingSize,
    price,
    stock: STOCK_BY_SIZE.XL,
    sku: `MIRIZ-${num}-${c.code}-XL`
  }))
];

const buildColorImages = (colors: ColorSpec[]): Record<string, string[]> =>
  Object.fromEntries(colors.map((c) => [c.name, c.photos]));

const P014_COLORS: ColorSpec[] = [
  {
    name: 'Azul Marino',
    hex: '#102B50',
    code: 'AZM',
    photos: [
      img('polo-basico_azul-marino_1.jpg'),
      img('polo-basico_azul-marino_2.jpg')
    ]
  },
  {
    name: 'Blanco',
    hex: '#FFFFFF',
    code: 'BLA',
    photos: [
      img('polo-basico_blanco_1.jpg'),
      img('polo-basico_blanco_2.jpg')
    ]
  },
  {
    name: 'Negro',
    hex: '#1C1B1F',
    code: 'NEG',
    photos: [
      img('polo-basico_negro_1.jpg'),
      img('polo-basico_negro_2.jpg')
    ]
  }
];

const P015_COLORS: ColorSpec[] = [
  {
    name: 'Negro',
    hex: '#1C1B1F',
    code: 'NEG',
    photos: [
      img('top-tirantes_negro_1.jpg'),
      img('top-tirantes_negro_2.jpg')
    ]
  },
  {
    name: 'Rosa Empolvado',
    hex: '#D9A3B0',
    code: 'ROS',
    photos: [
      img('top-tirantes_rosa-empolvado_1.jpg'),
      img('top-tirantes_rosa-empolvado_2.jpg')
    ]
  },
  {
    name: 'Verde Salvia',
    hex: '#9CAF88',
    code: 'VSA',
    photos: [
      img('top-tirantes_verde-salvia_1.jpg'),
      img('top-tirantes_verde-salvia_2.jpg')
    ]
  }
];

const P016_COLORS: ColorSpec[] = [
  {
    name: 'Crema',
    hex: '#F0E6D2',
    code: 'CRE',
    photos: [
      img('polo-rib_crema_1.jpg'),
      img('polo-rib_crema_2.jpg')
    ]
  },
  {
    name: 'Vino',
    hex: '#6B1F32',
    code: 'VIN',
    photos: [
      img('polo-rib_vino_1.jpg'),
      img('polo-rib_vino_2.jpg')
    ]
  },
  {
    name: 'Negro',
    hex: '#1C1B1F',
    code: 'NEG',
    photos: [
      img('polo-rib_negro_1.jpg'),
      img('polo-rib_negro_2.jpg')
    ]
  }
];

const P017_COLORS: ColorSpec[] = [
  {
    name: 'Denim',
    hex: '#3F5F8A',
    code: 'DEN',
    photos: [
      img('jean-recto_denim_1.jpg'),
      img('jean-recto_denim_2.jpg')
    ]
  }
];

const P018_COLORS: ColorSpec[] = [
  {
    name: 'Negro',
    hex: '#1C1B1F',
    code: 'NEG',
    photos: [
      img('falda-negra_negro_1.jpg'),
      img('falda-negra_negro_2.jpg')
    ]
  }
];

const P019_COLORS: ColorSpec[] = [
  {
    name: 'Blanco',
    hex: '#FAF8F5',
    code: 'BLA',
    photos: [
      img('short-blanco_blanco_1.jpg'),
      img('short-blanco_blanco_2.jpg')
    ]
  }
];

export const NEW_CATALOG_PRODUCTS: Product[] = [
  {
    id: 'prod-014',
    name: 'Polo Básico MIRIZ',
    category: 'Prendas',
    subcategory: 'Polos',
    description:
      'Polo básico femenino de cuello redondo y manga corta. Corte limpio y versátil para combinar en looks diarios.',
    mainFabric: 'Jersey de algodón suave',
    decorativeMaterials: [],
    basePrice: 39,
    images: P014_COLORS[0].photos,
    colorImages: buildColorImages(P014_COLORS),
    colors: P014_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-014', '014', 39, P014_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  },
  {
    id: 'prod-015',
    name: 'Top de Tirantes',
    category: 'Prendas',
    subcategory: 'Tops',
    description:
      'Top femenino de tirantes finos y silueta entallada. Ligero, cómodo y fácil de combinar solo o bajo capas.',
    mainFabric: 'Punto elástico suave',
    decorativeMaterials: [],
    basePrice: 35,
    images: P015_COLORS[0].photos,
    colorImages: buildColorImages(P015_COLORS),
    colors: P015_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-015', '015', 35, P015_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  },
  {
    id: 'prod-016',
    name: 'Polo Rib Cuello Alto',
    category: 'Prendas',
    subcategory: 'Tops',
    description:
      'Top acanalado sin mangas con cuello alto estilizado. Ajuste cómodo que aporta un acabado pulido a cualquier conjunto.',
    mainFabric: 'Rib acanalado con elastano',
    decorativeMaterials: [],
    basePrice: 45,
    images: P016_COLORS[0].photos,
    colorImages: buildColorImages(P016_COLORS),
    colors: P016_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-016', '016', 45, P016_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  },
  {
    id: 'prod-017',
    name: 'Jean Recto',
    category: 'Prendas',
    subcategory: 'Pantalones',
    description:
      'Jean de tiro medio y pierna recta en lavado clásico. Diseño atemporal con bolsillos funcionales para uso diario.',
    mainFabric: 'Denim de algodón',
    decorativeMaterials: [],
    basePrice: 89,
    images: P017_COLORS[0].photos,
    colorImages: buildColorImages(P017_COLORS),
    colors: P017_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-017', '017', 89, P017_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  },
  {
    id: 'prod-018',
    name: 'Falda Negra Plisada',
    category: 'Prendas',
    subcategory: 'Faldas',
    description:
      'Minifalda plisada de tiro medio con caída estructurada. Ideal para looks casuales o arreglados.',
    mainFabric: 'Sarga ligera con caída',
    decorativeMaterials: [],
    basePrice: 59,
    images: P018_COLORS[0].photos,
    colorImages: buildColorImages(P018_COLORS),
    colors: P018_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-018', '018', 59, P018_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  },
  {
    id: 'prod-019',
    name: 'Short Blanco',
    category: 'Prendas',
    subcategory: 'Shorts',
    description:
      'Short sastre de tiro medio en tono blanco marfil. Corte limpio y versátil para días cálidos y conjuntos frescos.',
    mainFabric: 'Mezcla sastrera ligera',
    decorativeMaterials: [],
    basePrice: 49,
    images: P019_COLORS[0].photos,
    colorImages: buildColorImages(P019_COLORS),
    colors: P019_COLORS.map(({ name, hex }) => ({ name, hex })),
    sizes: SIZES,
    variants: buildVariants('prod-019', '019', 49, P019_COLORS),
    status: 'activo',
    isFeatured: false,
    createdAt: ''
  }
];

const ACC_SIZE: ClothingSize[] = ['Única'];

const buildAccessory = (spec: {
  id: string;
  num: string;
  name: string;
  category: Product['category'];
  subcategory: Product['subcategory'];
  description: string;
  mainFabric?: string;
  decorativeMaterials?: string[];
  basePrice: number;
  colors: ColorSpec[];
}): Product => ({
  id: spec.id,
  name: spec.name,
  category: spec.category,
  subcategory: spec.subcategory,
  description: spec.description,
  mainFabric: spec.mainFabric ?? 'Por confirmar',
  decorativeMaterials: spec.decorativeMaterials ?? [],
  basePrice: spec.basePrice,
  images: spec.colors[0].photos,
  colorImages: buildColorImages(spec.colors),
  colors: spec.colors.map(({ name, hex }) => ({ name, hex })),
  sizes: ACC_SIZE,
  variants: spec.colors.map((c, ci) => ({
    id: `v-${spec.num}-${ci + 1}`,
    productId: spec.id,
    colorName: c.name,
    colorHex: c.hex,
    size: 'Única',
    price: spec.basePrice,
    stock: 10,
    sku: `MIRIZ-${spec.num}-${c.code}-UN`
  })),
  status: 'activo',
  isFeatured: false,
  createdAt: ''
});

export const NEW_ACCESSORIES_PRODUCTS: Product[] = [
  buildAccessory({
    id: 'prod-020',
    num: '020',
    name: 'Bolso Azul MIRIZ',
    category: 'Bolsos de tela',
    subcategory: 'Pequeños',
    description:
      'Bolso de cuerina compacto en tono azul marino con detalle de marca MIRIZ. Práctico y ligero para llevar tus esenciales.',
    mainFabric: 'Cuerina',
    basePrice: 79,
    colors: [
      {
        name: 'Azul Marino',
        hex: '#102B50',
        code: 'AZM',
        photos: [
          img('bolso-azul_azul-marino_1.jpg'),
          img('bolso-azul_azul-marino_2.jpg')
        ]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-021',
    num: '021',
    name: 'Aretes de Argolla Dorados',
    category: 'Bisutería',
    subcategory: 'Aretes',
    description:
      'Aretes de argolla en acabado clásico. Ligeros y versátiles para iluminar looks diarios o de ocasión.',
    basePrice: 20,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('aretes-argolla_dorado_1.jpg')]
      },
      {
        name: 'Plateado',
        hex: '#C0C0C0',
        code: 'PLA',
        photos: [img('aretes-argolla_plateado_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-022',
    num: '022',
    name: 'Collar con Perla',
    category: 'Bisutería',
    subcategory: 'Collares',
    description:
      'Collar fino en tono dorado con dije de perla central. Detalle delicado y atemporal fácil de combinar.',
    basePrice: 25,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('collar-perla_dorado_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-023',
    num: '023',
    name: 'Pulsera con Perlas y Corazón',
    category: 'Bisutería',
    subcategory: 'Pulseras',
    description:
      'Pulsera delicada en tono dorado con detalles de perlas y dije de corazón. Acabado femenino para uso diario.',
    basePrice: 18,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('pulsera-perlas-corazon_dorado_1.jpg')]
      }
    ]
  })
];

export const NEW_ACCESSORIES_V2_PRODUCTS: Product[] = [
  buildAccessory({
    id: 'prod-024',
    num: '024',
    name: 'Bolso Media Luna',
    category: 'Accesorios',
    subcategory: 'Bolsos',
    description:
      'Bolso de hombro en forma de media luna en cuerina lisa, con asa fina ajustable, cierre superior y herrajes dorados.',
    mainFabric: 'Cuerina lisa',
    decorativeMaterials: ['Herrajes dorados'],
    basePrice: 85,
    colors: [
      {
        name: 'Negro',
        hex: '#1C1B1F',
        code: 'NEG',
        photos: [
          img('bolso-media-luna_negro_1.jpg'),
          img('bolso-media-luna_negro_2.jpg')
        ]
      },
      {
        name: 'Chocolate',
        hex: '#5C3A28',
        code: 'CHO',
        photos: [img('bolso-media-luna_chocolate_1.jpg')]
      },
      {
        name: 'Vino',
        hex: '#6B1F32',
        code: 'VIN',
        photos: [img('bolso-media-luna_vino_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-025',
    num: '025',
    name: 'Bolso Baguette',
    category: 'Accesorios',
    subcategory: 'Bolsos',
    description:
      'Bolso baguette de hombro en cuerina lisa con solapa frontal y cierre dorado. Diseño compacto y atemporal.',
    mainFabric: 'Cuerina lisa',
    decorativeMaterials: ['Cierre metálico dorado'],
    basePrice: 95,
    colors: [
      {
        name: 'Chocolate',
        hex: '#5C3A28',
        code: 'CHO',
        photos: [
          img('bolso-baguette_chocolate_1.jpg'),
          img('bolso-baguette_chocolate_2.jpg')
        ]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-026',
    num: '026',
    name: 'Aretes Perla Barroca',
    category: 'Accesorios',
    subcategory: 'Aretes',
    description:
      'Aretes elegantes con perla barroca de brillo natural y montura dorada. Un toque luminoso y refinado.',
    mainFabric: 'Aleación metálica con acabado dorado',
    decorativeMaterials: ['Perla barroca de fantasía'],
    basePrice: 24,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('aretes-perla-barroca_dorado_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-027',
    num: '027',
    name: 'Aretes Gota',
    category: 'Accesorios',
    subcategory: 'Aretes',
    description:
      'Aretes de silueta gota en acabado dorado pulido. Ligeros, minimalistas y fáciles de combinar en toda ocasión.',
    mainFabric: 'Aleación metálica con acabado dorado',
    decorativeMaterials: ['Acabado metálico pulido'],
    basePrice: 28,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('aretes-gota_dorado_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-028',
    num: '028',
    name: 'Aretes Gotas Verdes',
    category: 'Accesorios',
    subcategory: 'Aretes',
    description:
      'Aretes con gota de vidrio verde traslúcido y montura dorada. Aportan frescura, color y un destello delicado.',
    mainFabric: 'Aleación metálica dorada y vidrio',
    decorativeMaterials: ['Gota de vidrio verde'],
    basePrice: 26,
    colors: [
      {
        name: 'Dorado',
        hex: '#D4AF37',
        code: 'DOR',
        photos: [img('aretes-gotas-verdes_dorado_1.jpg')]
      }
    ]
  }),
  buildAccessory({
    id: 'prod-029',
    num: '029',
    name: 'Pinzas de Pelo',
    category: 'Accesorios',
    subcategory: 'Pinzas',
    description:
      'Pinza tipo garra de sujeción firme y acabado brillante. Práctica para recoger el cabello con comodidad y estilo.',
    mainFabric: 'Acetato acrílico resistente',
    decorativeMaterials: ['Acabado pulido'],
    basePrice: 15,
    colors: [
      {
        name: 'Lunares',
        hex: '#2B2A29',
        code: 'LUN',
        photos: [img('pinzas-de-pelo_lunares_1.jpg')]
      },
      {
        name: 'Rayas',
        hex: '#D9CBB8',
        code: 'RAY',
        photos: [img('pinzas-de-pelo_rayas_1.jpg')]
      },
      {
        name: 'Carey',
        hex: '#7A4B2A',
        code: 'CAR',
        photos: [img('pinzas-de-pelo_carey_1.jpg')]
      }
    ]
  })
];

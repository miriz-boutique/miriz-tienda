import { Product } from '../types';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-001',
    name: 'Top Flor Rosada',
    category: 'Prendas',
    subcategory: 'Tops',
    description: 'Un top delicado y femenino que realza cualquier look. Confeccionado en rib de algodón suave y cómodo, destaca por su aplicación floral trabajada a mano con mostacillas, perlas y cristales, que le da un toque único y especial.',
    mainFabric: 'Rib de algodón peinado (95% algodón, 5% elastano)',
    decorativeMaterials: ['Mostacillas calibradas', 'Perlas de río de fantasía', 'Cristales facetados'],
    basePrice: 59.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg',
      '/src/assets/images/hero_fashion_editorial_1791854339591.jpg'
    ],
    colors: [
      { name: 'Rosa Pastel', hex: '#F5DCE5' },
      { name: 'Blanco Marfil', hex: '#FAF8F5' },
      { name: 'Negro Azabache', hex: '#1C1B1F' }
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-01',
    variants: [
      { id: 'v-001-1', productId: 'prod-001', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'XS', price: 59.90, stock: 8, sku: 'TOP-FLOR-ROSA-XS' },
      { id: 'v-001-2', productId: 'prod-001', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'S', price: 59.90, stock: 12, sku: 'TOP-FLOR-ROSA-S' },
      { id: 'v-001-3', productId: 'prod-001', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'M', price: 59.90, stock: 15, sku: 'TOP-FLOR-ROSA-M' },
      { id: 'v-001-4', productId: 'prod-001', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'L', price: 59.90, stock: 6, sku: 'TOP-FLOR-ROSA-L' },
      { id: 'v-001-5', productId: 'prod-001', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'S', price: 59.90, stock: 10, sku: 'TOP-FLOR-MARF-S' },
      { id: 'v-001-6', productId: 'prod-001', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'M', price: 59.90, stock: 14, sku: 'TOP-FLOR-MARF-M' },
      { id: 'v-001-7', productId: 'prod-001', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'S', price: 59.90, stock: 7, sku: 'TOP-FLOR-NEG-S' },
      { id: 'v-001-8', productId: 'prod-001', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'M', price: 59.90, stock: 9, sku: 'TOP-FLOR-NEG-M' },
      { id: 'v-001-9', productId: 'prod-001', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'XL', price: 59.90, stock: 5, sku: 'TOP-FLOR-ROSA-XL' },
      { id: 'v-001-10', productId: 'prod-001', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XL', price: 59.90, stock: 5, sku: 'TOP-FLOR-MARF-XL' },
      { id: 'v-001-11', productId: 'prod-001', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'XL', price: 59.90, stock: 5, sku: 'TOP-FLOR-NEG-XL' }
    ],
    measurements: {
      productId: 'prod-001',
      measurementMethod: 'contorno',
      fabricType: 'Rib elástico con memoria',
      elasticityNotes: 'Elasticidad media-alta. Cede de 4 a 8 cm en busto y cintura conservando la forma.',
      measurementsBySize: [
        { size: 'XS', bustCm: 76, waistCm: 64, shoulderCm: 32, totalLengthCm: 44 },
        { size: 'S', bustCm: 82, waistCm: 68, shoulderCm: 33, totalLengthCm: 46 },
        { size: 'M', bustCm: 88, waistCm: 74, shoulderCm: 35, totalLengthCm: 48 },
        { size: 'L', bustCm: 94, waistCm: 80, shoulderCm: 37, totalLengthCm: 50 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'compatible_3d',
      notes: 'Modelo con malla compatible para previsualización en torso femenino'
    }
  },
  {
    id: 'prod-002',
    name: 'Polo Básico Navy con Perlas',
    category: 'Prendas',
    subcategory: 'Polos',
    description: 'Un básico imprescindible, versátil y cómodo para tu día a día. Cuello redondo clásico embellecido con delicadas perlas de fantasía y mostacillas en tono marfil.',
    mainFabric: 'Algodón Pima peruano 100% 50/1',
    decorativeMaterials: ['Perlas miniatura marfil', 'Mostacillas perladas'],
    basePrice: 49.90,
    images: [
      '/src/assets/images/hero_fashion_editorial_1791854339591.jpg',
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Azul Marino', hex: '#102B50' },
      { name: 'Blanco Nieve', hex: '#FFFFFF' }
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-02',
    variants: [
      { id: 'v-002-1', productId: 'prod-002', colorName: 'Azul Marino', colorHex: '#102B50', size: 'XS', price: 49.90, stock: 5, sku: 'POLO-NAVY-XS' },
      { id: 'v-002-2', productId: 'prod-002', colorName: 'Azul Marino', colorHex: '#102B50', size: 'S', price: 49.90, stock: 15, sku: 'POLO-NAVY-S' },
      { id: 'v-002-3', productId: 'prod-002', colorName: 'Azul Marino', colorHex: '#102B50', size: 'M', price: 49.90, stock: 18, sku: 'POLO-NAVY-M' },
      { id: 'v-002-4', productId: 'prod-002', colorName: 'Azul Marino', colorHex: '#102B50', size: 'L', price: 49.90, stock: 10, sku: 'POLO-NAVY-L' },
      { id: 'v-002-5', productId: 'prod-002', colorName: 'Azul Marino', colorHex: '#102B50', size: 'XL', price: 49.90, stock: 5, sku: 'POLO-NAVY-XL' },
      { id: 'v-002-6', productId: 'prod-002', colorName: 'Blanco Nieve', colorHex: '#FFFFFF', size: 'XL', price: 49.90, stock: 5, sku: 'POLO-NAVY-BLA-XL' }
    ],
    measurements: {
      productId: 'prod-002',
      measurementMethod: 'contorno',
      fabricType: 'Jersey de algodón Pima',
      elasticityNotes: 'Tejido suave con caída natural y ligera elasticidad mecánica.',
      measurementsBySize: [
        { size: 'XS', bustCm: 84, waistCm: 76, shoulderCm: 35, totalLengthCm: 56, sleeveLengthCm: 16 },
        { size: 'S', bustCm: 90, waistCm: 82, shoulderCm: 37, totalLengthCm: 58, sleeveLengthCm: 17 },
        { size: 'M', bustCm: 96, waistCm: 88, shoulderCm: 39, totalLengthCm: 60, sleeveLengthCm: 18 },
        { size: 'L', bustCm: 102, waistCm: 94, shoulderCm: 41, totalLengthCm: 62, sleeveLengthCm: 19 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'base_color_approx',
      notes: 'Aproximación de silueta básica con textura navy'
    }
  },
  {
    id: 'prod-003',
    name: 'Top Lazos con Cristales',
    category: 'Prendas',
    subcategory: 'Tops',
    description: 'Diseño femenino con detalle de lazo frontal acentuado con cristales luminosos. Silueta entallada y fresca para ocasiones casuales o salidas especiales.',
    mainFabric: 'Rib suave acanalado (90% algodón, 10% spandex)',
    decorativeMaterials: ['Cristales facetados transparentes', 'Mostacillas plateadas'],
    basePrice: 55.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Blanco Marfil', hex: '#FAF8F5' },
      { name: 'Rosa Pastel', hex: '#F5DCE5' }
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-03',
    variants: [
      { id: 'v-003-1', productId: 'prod-003', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XS', price: 55.90, stock: 4, sku: 'TOP-LAZOS-XS' },
      { id: 'v-003-2', productId: 'prod-003', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'S', price: 55.90, stock: 11, sku: 'TOP-LAZOS-S' },
      { id: 'v-003-3', productId: 'prod-003', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'M', price: 55.90, stock: 12, sku: 'TOP-LAZOS-M' },
      { id: 'v-003-4', productId: 'prod-003', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'S', price: 55.90, stock: 9, sku: 'TOP-LAZOS-ROSA-S' },
      { id: 'v-003-5', productId: 'prod-003', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XL', price: 55.90, stock: 5, sku: 'TOP-LAZOS-XL' },
      { id: 'v-003-6', productId: 'prod-003', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'XL', price: 55.90, stock: 5, sku: 'TOP-LAZOS-ROSA-XL' }
    ],
    measurements: {
      productId: 'prod-003',
      measurementMethod: 'contorno',
      fabricType: 'Rib elástico',
      elasticityNotes: 'Corte ceñido al cuerpo con excelente ajuste.',
      measurementsBySize: [
        { size: 'XS', bustCm: 74, waistCm: 62, shoulderCm: 31, totalLengthCm: 43 },
        { size: 'S', bustCm: 80, waistCm: 66, shoulderCm: 33, totalLengthCm: 45 },
        { size: 'M', bustCm: 86, waistCm: 72, shoulderCm: 34, totalLengthCm: 47 },
        { size: 'L', bustCm: 92, waistCm: 78, shoulderCm: 36, totalLengthCm: 49 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'compatible_3d'
    }
  },
  {
    id: 'prod-004',
    name: 'Top Isabel Escote Cuadrado',
    category: 'Prendas',
    subcategory: 'Tops',
    description: 'Elegante escote cuadrado con detalles de perlas discretas a lo largo de las costuras. Estiliza el cuello y hombros aportando sofisticación sin esfuerzo.',
    mainFabric: 'Algodón peinado con lycra',
    decorativeMaterials: ['Perlas miniatura', 'Piedras de fantasía translúcidas'],
    basePrice: 49.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Rosa Empolvado', hex: '#F5DCE5' },
      { name: 'Azul Claro', hex: '#DCE7F4' }
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-04',
    variants: [
      { id: 'v-004-1', productId: 'prod-004', colorName: 'Rosa Empolvado', colorHex: '#F5DCE5', size: 'S', price: 49.90, stock: 8, sku: 'TOP-ISABEL-S' },
      { id: 'v-004-2', productId: 'prod-004', colorName: 'Rosa Empolvado', colorHex: '#F5DCE5', size: 'M', price: 49.90, stock: 10, sku: 'TOP-ISABEL-M' },
      { id: 'v-004-3', productId: 'prod-004', colorName: 'Azul Claro', colorHex: '#DCE7F4', size: 'S', price: 49.90, stock: 6, sku: 'TOP-ISABEL-AZUL-S' },
      { id: 'v-004-4', productId: 'prod-004', colorName: 'Rosa Empolvado', colorHex: '#F5DCE5', size: 'XL', price: 49.90, stock: 5, sku: 'TOP-ISABEL-XL' },
      { id: 'v-004-5', productId: 'prod-004', colorName: 'Azul Claro', colorHex: '#DCE7F4', size: 'XL', price: 49.90, stock: 5, sku: 'TOP-ISABEL-AZUL-XL' }
    ],
    measurements: {
      productId: 'prod-004',
      measurementMethod: 'contorno',
      fabricType: 'Punto elástico',
      elasticityNotes: 'Elasticidad media, ajuste cómodo al pecho.',
      measurementsBySize: [
        { size: 'S', bustCm: 82, waistCm: 68, shoulderCm: 34, totalLengthCm: 48 },
        { size: 'M', bustCm: 88, waistCm: 74, shoulderCm: 36, totalLengthCm: 50 },
        { size: 'L', bustCm: 94, waistCm: 80, shoulderCm: 38, totalLengthCm: 52 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'base_color_approx'
    }
  },
  {
    id: 'prod-005',
    name: 'Polo Flores Azules & Cristales',
    category: 'Prendas',
    subcategory: 'Polos',
    description: 'Polo clásico en tono marfil con delicadas flores de mostacillas celestes y perlas centrales aplicadas a mano sobre el pecho.',
    mainFabric: '100% Algodón Pima suave',
    decorativeMaterials: ['Mostacillas celestes y marinas', 'Perlas de río de fantasía'],
    basePrice: 64.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Blanco Marfil', hex: '#FAF8F5' },
      { name: 'Azul Claro', hex: '#DCE7F4' }
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-05',
    variants: [
      { id: 'v-005-1', productId: 'prod-005', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XS', price: 64.90, stock: 4, sku: 'POLO-FLORAZ-XS' },
      { id: 'v-005-2', productId: 'prod-005', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'S', price: 64.90, stock: 12, sku: 'POLO-FLORAZ-S' },
      { id: 'v-005-3', productId: 'prod-005', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'M', price: 64.90, stock: 14, sku: 'POLO-FLORAZ-M' },
      { id: 'v-005-4', productId: 'prod-005', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'L', price: 64.90, stock: 7, sku: 'POLO-FLORAZ-L' },
      { id: 'v-005-5', productId: 'prod-005', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XL', price: 64.90, stock: 5, sku: 'POLO-FLORAZ-XL' },
      { id: 'v-005-6', productId: 'prod-005', colorName: 'Azul Claro', colorHex: '#DCE7F4', size: 'XL', price: 64.90, stock: 5, sku: 'POLO-FLORAZ-AZUL-XL' }
    ],
    measurements: {
      productId: 'prod-005',
      measurementMethod: 'contorno',
      fabricType: 'Jersey de algodón',
      elasticityNotes: 'Corte holgado confortable.',
      measurementsBySize: [
        { size: 'XS', bustCm: 86, waistCm: 78, shoulderCm: 36, totalLengthCm: 56 },
        { size: 'S', bustCm: 92, waistCm: 84, shoulderCm: 38, totalLengthCm: 58 },
        { size: 'M', bustCm: 98, waistCm: 90, shoulderCm: 40, totalLengthCm: 60 },
        { size: 'L', bustCm: 104, waistCm: 96, shoulderCm: 42, totalLengthCm: 62 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'compatible_3d'
    }
  },
  {
    id: 'prod-006',
    name: 'Polo Estrellas con Lentejuelas y Perlas',
    category: 'Prendas',
    subcategory: 'Polos',
    description: 'Estrellas nocturnas compuestas por diminutas lentejuelas tornasoladas y perlas sobre algodón negro premium. Brillo discreto que destaca con elegancia.',
    mainFabric: 'Algodón Pima peinado',
    decorativeMaterials: ['Lentejuelas micro-facetadas', 'Perlas de fantasía', 'Mostacillas plata'],
    basePrice: 62.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Negro Azabache', hex: '#1C1B1F' },
      { name: 'Azul Marino', hex: '#102B50' }
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-06',
    variants: [
      { id: 'v-006-1', productId: 'prod-006', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'S', price: 62.90, stock: 10, sku: 'POLO-ESTR-NEG-S' },
      { id: 'v-006-2', productId: 'prod-006', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'M', price: 62.90, stock: 12, sku: 'POLO-ESTR-NEG-M' },
      { id: 'v-006-3', productId: 'prod-006', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'L', price: 62.90, stock: 5, sku: 'POLO-ESTR-NEG-L' },
      { id: 'v-006-4', productId: 'prod-006', colorName: 'Negro Azabache', colorHex: '#1C1B1F', size: 'XL', price: 62.90, stock: 5, sku: 'POLO-ESTR-NEG-XL' },
      { id: 'v-006-5', productId: 'prod-006', colorName: 'Azul Marino', colorHex: '#102B50', size: 'XL', price: 62.90, stock: 5, sku: 'POLO-ESTR-AZM-XL' }
    ],
    measurements: {
      productId: 'prod-006',
      measurementMethod: 'contorno',
      fabricType: 'Jersey 100% algodón',
      elasticityNotes: 'Corte regular estándar.',
      measurementsBySize: [
        { size: 'S', bustCm: 90, waistCm: 82, shoulderCm: 37, totalLengthCm: 58 },
        { size: 'M', bustCm: 96, waistCm: 88, shoulderCm: 39, totalLengthCm: 60 },
        { size: 'L', bustCm: 102, waistCm: 94, shoulderCm: 41, totalLengthCm: 62 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'base_color_approx'
    }
  },
  {
    id: 'prod-007',
    name: 'Tote Bag Flor Beaded Artesanal',
    category: 'Bolsos de tela',
    subcategory: 'Grandes',
    description: 'Bolso de tela en lona de algodón reforzada de gramaje alto, con un suntuoso diseño botánico realizado con perlas, canutillos y mostacillas. Ideal para laptop, agenda y tus imprescindibles.',
    mainFabric: 'Lona 100% algodón crudo 12 oz con forro interno',
    decorativeMaterials: ['Mostacillas calibradas', 'Perlas de fantasía', 'Piedras decorativas facetadas'],
    basePrice: 89.90,
    images: [
      '/src/assets/images/category_fabric_bags_1791854340425.jpg'
    ],
    colors: [
      { name: 'Beige Natural', hex: '#EDE6DD' },
      { name: 'Blanco Marfil', hex: '#FAF8F5' }
    ],
    sizes: ['Única'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-07',
    variants: [
      { id: 'v-007-1', productId: 'prod-007', colorName: 'Beige Natural', colorHex: '#EDE6DD', size: 'Única', price: 89.90, stock: 14, sku: 'BAG-TOTE-BEIGE' },
      { id: 'v-007-2', productId: 'prod-007', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'Única', price: 89.90, stock: 8, sku: 'BAG-TOTE-MARF' }
    ],
    asset3D: {
      available3D: false,
      visualizationMode: 'referential_photo',
      notes: 'Accesorio visualizado con fotografía referencial de alta fidelidad'
    }
  },
  {
    id: 'prod-008',
    name: 'Bolso Pequeño Margaritas de Cristal',
    category: 'Bolsos de tela',
    subcategory: 'Pequeños',
    description: 'Bolso compacto de tela con asa de mano y cierre seguro. Pequeñas margaritas formadas con cristales y perlas que aportan un destello adorable a tu conjunto.',
    mainFabric: 'Lona de algodón orgánico',
    decorativeMaterials: ['Cristales amarillos y transparentes', 'Perlas pequeñas'],
    basePrice: 49.90,
    images: [
      '/src/assets/images/category_fabric_bags_1791854340425.jpg'
    ],
    colors: [
      { name: 'Rosa Pastel', hex: '#F5DCE5' },
      { name: 'Beige Natural', hex: '#EDE6DD' }
    ],
    sizes: ['Única'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-08',
    variants: [
      { id: 'v-008-1', productId: 'prod-008', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'Única', price: 49.90, stock: 12, sku: 'BAG-MARG-ROSA' },
      { id: 'v-008-2', productId: 'prod-008', colorName: 'Beige Natural', colorHex: '#EDE6DD', size: 'Única', price: 49.90, stock: 9, sku: 'BAG-MARG-BEIGE' }
    ],
    asset3D: {
      available3D: false,
      visualizationMode: 'referential_photo'
    }
  },
  {
    id: 'prod-009',
    name: 'Gargantilla Perla Clara & Cristales',
    category: 'Bisutería',
    subcategory: 'Gargantillas',
    description: 'Una gargantilla delicada ensartada a mano con perlas seleccionadas, separadores dorados y cristales luminosos. Acabado fino y cierre regulable.',
    mainFabric: 'Alambre de acero flexible recubierto y broche hipoalergénico bañado en oro 18k',
    decorativeMaterials: ['Perlas naturales de río', 'Cristales austriacos facetados'],
    basePrice: 52.90,
    images: [
      '/src/assets/images/category_jewelry_pearl_1791854340737.jpg'
    ],
    colors: [
      { name: 'Dorado & Marfil', hex: '#F5E6CA' }
    ],
    sizes: ['Única'],
    status: 'activo',
    isFeatured: true,
    createdAt: '2026-10-09',
    variants: [
      { id: 'v-009-1', productId: 'prod-009', colorName: 'Dorado & Marfil', colorHex: '#F5E6CA', size: 'Única', price: 52.90, stock: 20, sku: 'JWL-GARG-PERLA' }
    ],
    asset3D: {
      available3D: false,
      visualizationMode: 'referential_photo'
    }
  },
  {
    id: 'prod-010',
    name: 'Collar Doble Cascada de Perlas',
    category: 'Bisutería',
    subcategory: 'Collares',
    description: 'Collar de doble hilo con degradé de perlas y destellos de mostacillas brillantes. Acompaña con sofisticación los escotes en V y tops halter.',
    mainFabric: 'Hilo de seda reforzado y fornituras libres de níquel',
    decorativeMaterials: ['Perlas de fantasía pulidas', 'Mostacillas traslúcidas'],
    basePrice: 58.90,
    images: [
      '/src/assets/images/category_jewelry_pearl_1791854340737.jpg'
    ],
    colors: [
      { name: 'Blanco Perlado', hex: '#FAF8F5' }
    ],
    sizes: ['Única'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-10',
    variants: [
      { id: 'v-010-1', productId: 'prod-010', colorName: 'Blanco Perlado', colorHex: '#FAF8F5', size: 'Única', price: 58.90, stock: 15, sku: 'JWL-COL-CASC' }
    ],
    asset3D: {
      available3D: false,
      visualizationMode: 'referential_photo'
    }
  },
  {
    id: 'prod-011',
    name: 'Pulsera Cuarzo Rosa y Mostacillas',
    category: 'Bisutería',
    subcategory: 'Pulseras',
    description: 'Pulsera elástica delicada con esferas de cuarzo rosa natural, cristales facetados y mostacillas doradas. Cómoda para uso diario.',
    mainFabric: 'Hilo elástico de alta resistencia de silicona',
    decorativeMaterials: ['Piedras de cuarzo rosa', 'Mostacillas doradas', 'Cristales de roca'],
    basePrice: 38.90,
    images: [
      '/src/assets/images/category_jewelry_pearl_1791854340737.jpg'
    ],
    colors: [
      { name: 'Rosa Pastel', hex: '#F5DCE5' }
    ],
    sizes: ['Única'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-11',
    variants: [
      { id: 'v-011-1', productId: 'prod-011', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'Única', price: 38.90, stock: 25, sku: 'JWL-PUL-CUARZO' }
    ],
    asset3D: {
      available3D: false,
      visualizationMode: 'referential_photo'
    }
  },
  {
    id: 'prod-012',
    name: 'Top Cherry con Cristales Rubí',
    category: 'Prendas',
    subcategory: 'Tops',
    description: 'Top corto juvenil con aplicación de cerezas construidas con piedras facetadas color rubí y canutillos verdes esmeralda.',
    mainFabric: 'Rib de algodón stretch',
    decorativeMaterials: ['Piedras facetadas rojo rubí', 'Canutillos verdes', 'Mostacillas brillantes'],
    basePrice: 52.90,
    images: [
      '/src/assets/images/category_clothing_tops_1791854340438.jpg'
    ],
    colors: [
      { name: 'Blanco Marfil', hex: '#FAF8F5' },
      { name: 'Rosa Pastel', hex: '#F5DCE5' }
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    status: 'activo',
    isFeatured: false,
    createdAt: '2026-10-12',
    variants: [
      { id: 'v-012-1', productId: 'prod-012', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XS', price: 52.90, stock: 6, sku: 'TOP-CHERRY-XS' },
      { id: 'v-012-2', productId: 'prod-012', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'S', price: 52.90, stock: 12, sku: 'TOP-CHERRY-S' },
      { id: 'v-012-3', productId: 'prod-012', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'M', price: 52.90, stock: 10, sku: 'TOP-CHERRY-M' },
      { id: 'v-012-4', productId: 'prod-012', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'L', price: 52.90, stock: 4, sku: 'TOP-CHERRY-L' },
      { id: 'v-012-5', productId: 'prod-012', colorName: 'Blanco Marfil', colorHex: '#FAF8F5', size: 'XL', price: 52.90, stock: 5, sku: 'TOP-CHERRY-XL' },
      { id: 'v-012-6', productId: 'prod-012', colorName: 'Rosa Pastel', colorHex: '#F5DCE5', size: 'XL', price: 52.90, stock: 5, sku: 'TOP-CHERRY-ROSA-XL' }
    ],
    measurements: {
      productId: 'prod-012',
      measurementMethod: 'contorno',
      fabricType: 'Rib elástico',
      elasticityNotes: 'Ajuste elástico que se adapta a la silueta.',
      measurementsBySize: [
        { size: 'XS', bustCm: 76, waistCm: 64, shoulderCm: 32, totalLengthCm: 42 },
        { size: 'S', bustCm: 82, waistCm: 68, shoulderCm: 33, totalLengthCm: 44 },
        { size: 'M', bustCm: 88, waistCm: 74, shoulderCm: 35, totalLengthCm: 46 },
        { size: 'L', bustCm: 94, waistCm: 80, shoulderCm: 37, totalLengthCm: 48 }
      ]
    },
    asset3D: {
      available3D: true,
      visualizationMode: 'compatible_3d'
    }
  }
];

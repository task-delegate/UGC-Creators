export interface CatalogVariant {
  product: string;
  color: string;
  size: string;
  styleCode: string;
}

export interface ProductGroup {
  product: string;
  styleCode: string;
  colors: string[];
  sizesByColor: Record<string, string[]>;
  allSizes: string[];
}

interface RawProductSpec {
  product: string;
  styleCode: string;
  colors: string[];
  sizes: string[];
}

const STANDARD_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

const RAW_PRODUCT_SPECS: RawProductSpec[] = [
  {
    product: 'Bubble Jacquard Polo',
    styleCode: 'OBP-1',
    colors: ['Dark Green', 'Smoke Gray', 'Jet Black', 'Sand Beige', 'Biscuit Brown', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Pique Polo',
    styleCode: 'OBP-2',
    colors: [
      'Carbon Ash',
      'Bean Purple',
      'Brown Coffee',
      'Dark Blue',
      'Black',
      'Rice White',
      'Light Gray',
      'Stone-Gray',
      'Military Green',
      'Rice Apricot',
    ],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Small Checks Polo',
    styleCode: 'HBP-1',
    colors: ['Carbon Ash', 'Off White', 'Navy', 'Army Green', 'Black'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Herring Bone Polo',
    styleCode: 'HBP-2',
    colors: ['Off White', 'Black', 'Gray Blue', 'Dark Gray', 'Dark Green', 'Suede Brown', 'Emerald Green'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Twill Polo',
    styleCode: 'HBP-3',
    colors: ['Desert Brown', 'Olive Green', 'Licorice Black', 'Dark Green', 'Stone-Gray', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Bubble Checks Polo',
    styleCode: 'HBP-4',
    colors: ['Midnight Blue', 'Raven Black', 'Olive Green', 'Waffle-Brown', 'Cloud Gray'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Thick Thin Jacquard Polo',
    styleCode: 'SBP-1',
    colors: ['Jet Black', 'Clay Red', 'Dark Green', 'Pine Green', 'Camel Brown', 'Army Green', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Big Checks Polo',
    styleCode: 'SBP-2',
    colors: ['Black', 'Sea-Blue', 'Dark Gray', 'Light Gray'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Bubble Jacquard Polo - SBP',
    styleCode: 'SBP-3',
    colors: ['Dark Green', 'Smoke Gray', 'Jet Black', 'Sand Beige', 'Biscuit Brown', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Herring Bone Shirt',
    styleCode: 'OBSSS-1',
    colors: ['Off White', 'Black', 'Gray Blue', 'Dark Gray', 'Dark Green', 'Suede Brown', 'Emerald Green'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Big Checks Shirt',
    styleCode: 'OBSSS-2',
    colors: ['Black', 'Sea-Blue', 'Dark Gray', 'Light Gray'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Thick Thin Jacquard Shirt',
    styleCode: 'OBSLS-1',
    colors: ['Jet Black', 'Clay Red', 'Dark Green', 'Pine Green', 'Camel Brown', 'Army Green', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Small Checks Shirt',
    styleCode: 'OBSLS-2',
    colors: ['Carbon Ash', 'Off White', 'Navy', 'Army Green', 'Black'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Twill Shirt',
    styleCode: 'HBSLS-1',
    colors: ['Desert Brown', 'Olive Green', 'Licorice Black', 'Dark Green', 'Stone-Gray', 'Gray Blue'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Bubble Checks Shirt',
    styleCode: 'HBSLS-2',
    colors: ['Midnight Blue', 'Raven Black', 'Olive Green', 'Waffle-Brown', 'Cloud Gray'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Nylon Modal Brief',
    styleCode: 'MBF-1',
    colors: ['Powder Blue', 'Steel Blue', 'Sage Olive', 'Mauve'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Nylon Brief',
    styleCode: 'MBF-2',
    colors: ['Smoke Gray', 'Prussian Blue', 'Magnetic Black'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Nylon Modal Boxers',
    styleCode: 'MBO-1',
    colors: ['Powder Blue', 'Steel Blue', 'Sage Olive', 'Mauve'],
    sizes: STANDARD_SIZES,
  },
  {
    product: 'Nylon Boxers',
    styleCode: 'MBO-2',
    colors: ['Smoke Gray', 'Prussian Blue', 'Magnetic Black'],
    sizes: STANDARD_SIZES,
  },
];

export const CATALOG_VARIANTS: CatalogVariant[] = RAW_PRODUCT_SPECS.flatMap((spec) =>
  spec.colors.flatMap((color) =>
    spec.sizes.map((size) => ({
      product: spec.product,
      color,
      size,
      styleCode: spec.styleCode,
    }))
  )
);

export const PRODUCT_GROUPS: ProductGroup[] = RAW_PRODUCT_SPECS.map((spec) => {
  const sizesByColor: Record<string, string[]> = {};
  for (const color of spec.colors) {
    sizesByColor[color] = [...spec.sizes];
  }
  return {
    product: spec.product,
    styleCode: spec.styleCode,
    colors: [...spec.colors],
    sizesByColor,
    allSizes: [...spec.sizes],
  };
});

export const PRODUCT_MAP: Record<string, ProductGroup> = Object.fromEntries(
  PRODUCT_GROUPS.map((group) => [group.product.toLowerCase(), group])
);

export function findProductGroup(productName: string): ProductGroup | undefined {
  return PRODUCT_MAP[productName.trim().toLowerCase()];
}

export function getColorsForProduct(productName: string): string[] {
  const group = findProductGroup(productName);
  return group ? group.colors : [];
}

export function getSizesForProductAndColor(productName: string, colorName: string): string[] {
  const group = findProductGroup(productName);
  if (!group) return [];
  if (!colorName.trim()) return group.allSizes;
  const matchedColor = group.colors.find(
    (c) => c.toLowerCase() === colorName.trim().toLowerCase()
  );
  return matchedColor ? group.sizesByColor[matchedColor] : group.allSizes;
}

export function searchProducts(query: string): ProductGroup[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return PRODUCT_GROUPS;

  const exactMatches: ProductGroup[] = [];
  const startsWithMatches: ProductGroup[] = [];
  const containsMatches: ProductGroup[] = [];

  for (const group of PRODUCT_GROUPS) {
    const nameLower = group.product.toLowerCase();
    const codeLower = group.styleCode.toLowerCase();
    if (nameLower === trimmed || codeLower === trimmed) {
      exactMatches.push(group);
    } else if (nameLower.startsWith(trimmed) || codeLower.startsWith(trimmed)) {
      startsWithMatches.push(group);
    } else if (nameLower.includes(trimmed) || codeLower.includes(trimmed)) {
      containsMatches.push(group);
    }
  }

  return [...exactMatches, ...startsWithMatches, ...containsMatches];
}

export const CONFIRMATION_OPTIONS = ['Yes', 'No'] as const;

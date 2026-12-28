import type { PlatformCategory, ProductItem, StoreVendor } from '../types/platform';
import { sanitizeSafeMediaUrl } from './siteContentEngine';

export const DEFAULT_CATEGORY_FALLBACK_IMAGE =
  '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';

export const CATEGORY_PRESET_IMAGES: {
  id: string;
  label: string;
  url: string;
}[] = [
  {
    id: 'coffee',
    label: 'البن والمشروبات',
    url: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
  },
  {
    id: 'honey',
    label: 'العسل والتموينات',
    url: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
  },
  {
    id: 'crafts',
    label: 'الحرف والصناعات',
    url: '/src/assets/images/store_tech_craft_1794956799799.jpg',
  },
  {
    id: 'solar',
    label: 'الإلكترونيات والطاقة',
    url: '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
  },
  {
    id: 'tech',
    label: 'الأجهزة والحاسوب',
    url: '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  },
  {
    id: 'home',
    label: 'الأثاث والمنزل',
    url: '/src/assets/images/haraj_wooden_sofa_1795634362983.jpg',
  },
  {
    id: 'fashion',
    label: 'الأزياء والملابس',
    url: '/src/assets/images/cat_yemen_fashion_1797884525081.jpg',
  },
  {
    id: 'restaurant',
    label: 'المطاعم والمأكولات',
    url: '/src/assets/images/cat_yemen_restaurant_1797884523549.jpg',
  },
  {
    id: 'perfume',
    label: 'العطور والعود والهدايا',
    url: '/src/assets/images/cat_yemen_perfume_1797884523899.jpg',
  },
  {
    id: 'grocery',
    label: 'السوبر ماركت والتموينات',
    url: '/src/assets/images/cat_yemen_grocery_1797884524113.jpg',
  },
  {
    id: 'market',
    label: 'السوق التراثي العام',
    url: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  },
];

const BUILTIN_CATEGORY_IMAGE_BY_ID: Record<string, string> = {
  'cat-coffee': '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
  'cat-honey-food': '/src/assets/images/store_sidr_honey_1794956799738.jpg',
  'cat-crafts': '/src/assets/images/store_tech_craft_1794956799799.jpg',
  'cat-electronics': '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
  'cat-computers': '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  'cat-accessories': '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  'cat-mobile': '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  'cat-home-kitchen': '/src/assets/images/haraj_wooden_sofa_1795634362983.jpg',
  'cat-kids': '/src/assets/images/store_tech_craft_1794956799799.jpg',
  'cat-gaming': '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
  'cat-headphones': '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
  'cat-cars': '/src/assets/images/haraj_sedan_car_1795634363287.jpg',
  'cat-sports': '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  'cat-clothing': '/src/assets/images/cat_yemen_fashion_1797884525081.jpg',
  'cat-restaurants': '/src/assets/images/cat_yemen_restaurant_1797884523549.jpg',
  'cat-perfumes': '/src/assets/images/cat_yemen_perfume_1797884523899.jpg',
  'cat-fashion': '/src/assets/images/cat_yemen_perfume_1797884523899.jpg',
  'cat-grocery': '/src/assets/images/cat_yemen_grocery_1797884524113.jpg',
  'cat-library': '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
};

export interface CategoryTaggedItem {
  category?: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
}

export function normalizeCategoryText(value?: string | null): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function sortCategories(
  categories: PlatformCategory[]
): PlatformCategory[] {
  const uniqueById = new Map<string, PlatformCategory>();
  for (const category of categories) {
    if (!uniqueById.has(category.id)) uniqueById.set(category.id, category);
  }
  return [...uniqueById.values()].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    const nameDiff = a.name.localeCompare(b.name, 'ar');
    if (nameDiff !== 0) return nameDiff;
    return a.id.localeCompare(b.id);
  });
}

export function getMainCategories(
  categories: PlatformCategory[],
  options: {
    activeOnly?: boolean;
    vendorType?: 'all' | 'store' | 'craftsman';
  } = {}
): PlatformCategory[] {
  const { activeOnly = true, vendorType = 'all' } = options;
  return sortCategories(
    categories.filter((c) => {
      if (c.parentId !== null && c.parentId !== undefined && c.parentId !== '') return false;
      if (activeOnly && !c.active) return false;
      if (
        vendorType !== 'all' &&
        c.vendorType &&
        c.vendorType !== 'all' &&
        c.vendorType !== vendorType
      ) {
        return false;
      }
      return true;
    })
  );
}

export function getSubCategories(
  categories: PlatformCategory[],
  mainCategoryId: string | null | undefined,
  options: { activeOnly?: boolean } = {}
): PlatformCategory[] {
  const { activeOnly = true } = options;
  if (!mainCategoryId || mainCategoryId === 'all') return [];
  if (activeOnly) {
    const parent = categories.find((c) => c.id === mainCategoryId);
    if (!parent || !parent.active) return [];
  }
  return sortCategories(
    categories.filter((c) => {
      if (c.parentId !== mainCategoryId) return false;
      if (activeOnly && !c.active) return false;
      return true;
    })
  );
}

export function resolveItemCategoryLabels(
  item: CategoryTaggedItem,
  categories: PlatformCategory[]
): { mainName: string; subName: string } {
  const mainById = item.categoryId
    ? categories.find((c) => c.id === item.categoryId)
    : undefined;
  const subById = item.subCategoryId
    ? categories.find((c) => c.id === item.subCategoryId)
    : undefined;

  const resolvedMainFromSub =
    !mainById && subById?.parentId
      ? categories.find((c) => c.id === subById.parentId)
      : undefined;

  const mainName =
    mainById?.name || resolvedMainFromSub?.name || item.category || 'عام';
  const subName = subById?.name || item.subCategory || '';
  return { mainName, subName };
}

function matchesMainCategoryOnly(
  item: CategoryTaggedItem,
  categories: PlatformCategory[],
  selectedMainId: string,
  fallbackStore?: StoreVendor
): boolean {
  if (item.categoryId) {
    if (item.categoryId === selectedMainId) return true;
    const catObj = categories.find((c) => c.id === item.categoryId);
    if (catObj && catObj.parentId === selectedMainId) {
      return true;
    }
    return false;
  }

  if (item.subCategoryId) {
    const sub = categories.find((c) => c.id === item.subCategoryId);
    if (sub) {
      return sub.parentId === selectedMainId;
    }
  }

  const mainCat = categories.find((c) => c.id === selectedMainId);
  const childSubs = categories.filter((c) => c.parentId === selectedMainId);
  const normItemCat = normalizeCategoryText(item.category);
  const normItemSub = normalizeCategoryText(item.subCategory);

  if (mainCat) {
    const normMainName = normalizeCategoryText(mainCat.name);
    if (
      normItemCat === normMainName ||
      (normItemCat &&
        normMainName &&
        (normItemCat.includes(normMainName) ||
          normMainName.includes(normItemCat)))
    ) {
      return true;
    }
  }

  if (
    childSubs.some((sc) => {
      const n = normalizeCategoryText(sc.name);
      return (
        n === normItemCat ||
        (normItemSub && n === normItemSub) ||
        (normItemCat &&
          n &&
          (normItemCat.includes(n) || n.includes(normItemCat))) ||
        (normItemSub &&
          n &&
          (normItemSub.includes(n) || n.includes(normItemSub)))
      );
    })
  ) {
    return true;
  }

  if (fallbackStore) {
    return matchesMainCategoryOnly(fallbackStore, categories, selectedMainId);
  }

  return false;
}

export function matchesCategorySelection(
  item: CategoryTaggedItem,
  categories: PlatformCategory[],
  selectedMainId: string | 'all',
  selectedSubId: string | 'all',
  fallbackStore?: StoreVendor
): boolean {
  if (!selectedMainId || selectedMainId === 'all') {
    return true;
  }

  if (!matchesMainCategoryOnly(item, categories, selectedMainId, fallbackStore)) {
    return false;
  }

  if (!selectedSubId || selectedSubId === 'all') {
    return true;
  }

  const subCat = categories.find((c) => c.id === selectedSubId);
  if (!subCat || subCat.parentId !== selectedMainId) {
    return false;
  }

  if (item.subCategoryId) {
    return item.subCategoryId === selectedSubId;
  }

  const normSubName = normalizeCategoryText(subCat.name);
  if (item.subCategory && normalizeCategoryText(item.subCategory) === normSubName) {
    return true;
  }
  if (normalizeCategoryText(item.category) === normSubName) {
    return true;
  }

  if (fallbackStore && !item.subCategory && !item.subCategoryId) {
    if (fallbackStore.subCategoryId === selectedSubId) return true;
    if (
      fallbackStore.subCategory &&
      normalizeCategoryText(fallbackStore.subCategory) === normSubName
    ) {
      return true;
    }
  }

  return false;
}

export function countMatchingItemsForCategory<T extends CategoryTaggedItem>(
  items: T[],
  categories: PlatformCategory[],
  categoryId: string,
  getFallbackStore?: (item: T) => StoreVendor | undefined
): number {
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return 0;
  if (!cat.parentId) {
    return items.filter((item) =>
      matchesCategorySelection(
        item,
        categories,
        cat.id,
        'all',
        getFallbackStore?.(item)
      )
    ).length;
  }
  return items.filter((item) =>
    matchesCategorySelection(
      item,
      categories,
      cat.parentId!,
      cat.id,
      getFallbackStore?.(item)
    )
  ).length;
}

export function hydrateItemCategories(
  categories: PlatformCategory[],
  input: CategoryTaggedItem
): {
  category: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
} {
  let categoryId = input.categoryId?.trim() || undefined;
  let subCategoryId = input.subCategoryId?.trim() || undefined;
  let category = input.category?.trim() || '';
  let subCategory = input.subCategory?.trim() || undefined;

  if (subCategoryId) {
    const sub = categories.find((c) => c.id === subCategoryId && c.parentId !== null);
    if (sub) {
      subCategory = sub.name;
      categoryId = sub.parentId || categoryId;
    } else {
      subCategoryId = undefined;
    }
  }

  if (categoryId) {
    const main = categories.find((c) => c.id === categoryId && !c.parentId);
    if (main) {
      category = main.name;
      if (subCategoryId) {
        const sub = categories.find(
          (c) => c.id === subCategoryId && c.parentId === main.id
        );
        if (!sub) {
          subCategoryId = undefined;
          subCategory = undefined;
        }
      }
    } else {
      categoryId = undefined;
    }
  }

  if (!category && !categoryId && subCategory) {
    category = subCategory;
  }

  return {
    category: category || 'عام',
    ...(subCategory ? { subCategory } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(subCategoryId ? { subCategoryId } : {}),
  };
}

export function validateCategoryPayload(
  categories: PlatformCategory[],
  payload: {
    name?: string;
    parentId?: string | null;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
  },
  editingId?: string
): { valid: boolean; error?: string; normalizedParentId: string | null } {
  const trimmedName = (payload.name || '').trim();
  if (trimmedName.length < 2) {
    return {
      valid: false,
      error: 'يجب أن يتكون اسم القسم من حرفين على الأقل.',
      normalizedParentId: null,
    };
  }

  const normalizedParentId =
    payload.parentId && payload.parentId.trim() ? payload.parentId.trim() : null;

  if (normalizedParentId) {
    if (editingId && normalizedParentId === editingId) {
      return {
        valid: false,
        error: 'لا يمكن جعل القسم أباً لنفسه.',
        normalizedParentId,
      };
    }
    const parent = categories.find((c) => c.id === normalizedParentId);
    if (!parent) {
      return {
        valid: false,
        error: 'القسم الرئيسي المختار غير موجود.',
        normalizedParentId,
      };
    }
    if (parent.parentId !== null) {
      return {
        valid: false,
        error: 'لا يمكن إضافة قسم فرعي داخل قسم فرعي آخر (يدعم النظام مستويين: رئيسي وفرعي).',
        normalizedParentId,
      };
    }
    if (editingId && categories.some((c) => c.parentId === editingId)) {
      return {
        valid: false,
        error: 'لا يمكن تحويل قسم رئيسي يحتوي على أقسام فرعية إلى قسم فرعي.',
        normalizedParentId,
      };
    }
  }

  const normTarget = normalizeCategoryText(trimmedName);
  const duplicate = categories.find(
    (c) =>
      c.id !== editingId &&
      (c.parentId || null) === normalizedParentId &&
      normalizeCategoryText(c.name) === normTarget
  );
  if (duplicate) {
    return {
      valid: false,
      error: normalizedParentId
        ? 'يوجد قسم فرعي بنفس الاسم ضمن هذا القسم الرئيسي.'
        : 'يوجد قسم رئيسي بنفس الاسم مسبقاً.',
      normalizedParentId,
    };
  }

  return { valid: true, normalizedParentId };
}

function resolveKeywordCategoryImage(name: string): string | undefined {
  const n = normalizeCategoryText(name);
  if (n.includes('مطعم') || n.includes('ماكول') || n.includes('مأكول') || n.includes('وجب') || n.includes('مندي')) {
    return '/src/assets/images/cat_yemen_restaurant_1797884523549.jpg';
  }
  if (n.includes('ازياء') || n.includes('أزياء') || n.includes('ملابس') || n.includes('عباي') || n.includes('ثوب') || n.includes('موض')) {
    return '/src/assets/images/cat_yemen_fashion_1797884525081.jpg';
  }
  if (n.includes('عطر') || n.includes('عطور') || n.includes('بخور') || n.includes('عود') || n.includes('هداي') || n.includes('هدي')) {
    return '/src/assets/images/cat_yemen_perfume_1797884523899.jpg';
  }
  if (n.includes('سوبر') || n.includes('ماركت') || n.includes('بقال') || n.includes('تموين') || n.includes('مواد غذ')) {
    return '/src/assets/images/cat_yemen_grocery_1797884524113.jpg';
  }
  if (n.includes('بن') || n.includes('قهو') || n.includes('قشر') || n.includes('مشروب')) {
    return '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
  }
  if (n.includes('عسل') || n.includes('غذ') || n.includes('بهار')) {
    return '/src/assets/images/store_sidr_honey_1794956799738.jpg';
  }
  if (n.includes('حرف') || n.includes('يدوي') || n.includes('فض') || n.includes('نسيج')) {
    return '/src/assets/images/store_tech_craft_1794956799799.jpg';
  }
  if (n.includes('إلكترون') || n.includes('الكترون') || n.includes('طاقة') || n.includes('كهرب') || n.includes('صيان')) {
    return '/src/assets/images/haraj_solar_inverter_1795634364843.jpg';
  }
  if (n.includes('لابتوب') || n.includes('حاسوب') || n.includes('جوال') || n.includes('تقني')) {
    return '/src/assets/images/haraj_laptop_pro_1795634363580.jpg';
  }
  if (n.includes('أثاث') || n.includes('اثاث') || n.includes('منزل') || n.includes('ديكور')) {
    return '/src/assets/images/haraj_wooden_sofa_1795634362983.jpg';
  }
  return undefined;
}

export function resolveCategoryLiveImage(
  category: PlatformCategory,
  stores: StoreVendor[] = [],
  products: ProductItem[] = [],
  allCategories: PlatformCategory[] = []
): string {
  const explicit = sanitizeSafeMediaUrl(category.imageUrl, '');
  if (explicit) return explicit;

  const byId = BUILTIN_CATEGORY_IMAGE_BY_ID[category.id];
  if (byId) return byId;

  const storeById = new Map(stores.map((s) => [s.id, s]));
  const catScope = allCategories.length > 0 ? allCategories : [category];
  const mainId = category.parentId ? category.parentId : category.id;
  const subId = category.parentId ? category.id : 'all';

  const byKeyword = resolveKeywordCategoryImage(category.name);
  if (byKeyword) return byKeyword;

  for (const prod of products) {
    if (matchesCategorySelection(prod, catScope, mainId, subId, storeById.get(prod.storeId))) {
      const safeProdImg = sanitizeSafeMediaUrl(prod.image, '');
      if (safeProdImg && safeProdImg !== DEFAULT_CATEGORY_FALLBACK_IMAGE) return safeProdImg;
    }
  }

  for (const st of stores) {
    if (matchesCategorySelection(st, catScope, mainId, subId)) {
      const safeStoreImg = sanitizeSafeMediaUrl(st.coverImage || st.image, '');
      if (safeStoreImg && safeStoreImg !== DEFAULT_CATEGORY_FALLBACK_IMAGE) return safeStoreImg;
    }
  }

  return DEFAULT_CATEGORY_FALLBACK_IMAGE;
}

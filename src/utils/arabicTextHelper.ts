/**
 * Pure display-time Arabic text normalization utilities.
 * Never used to mutate stored IDs, database values, or filter keys.
 */

/**
 * Normalizes spacing around slashes, collapses repeated whitespace, and removes
 * duplicate consecutive words (for example: "متجر متجر أصالة البن" -> "متجر أصالة البن").
 */
export function cleanDisplayText(value?: string | null): string {
  if (!value) return '';

  const normalized = String(value)
    .replace(/\u200f|\u200e/g, '')
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return '';

  const tokens = normalized.split(' ');
  const deduped: string[] = [];

  for (const token of tokens) {
    const prev = deduped[deduped.length - 1];
    if (prev && token !== '/' && prev === token) {
      continue;
    }
    deduped.push(token);
  }

  return deduped.join(' ').trim();
}

/**
 * Returns a clean Arabic store display name without accidental duplicated prefix words
 * like "متجر متجر" or "معرض معرض".
 */
export function formatStoreName(name?: string | null): string {
  const cleaned = cleanDisplayText(name);
  if (!cleaned) return 'متجر معتمد';
  return cleaned;
}

/**
 * Returns a clean, harmoniously typeset Arabic category label for display
 * while leaving underlying database names and filter keys intact.
 */
export function formatCategoryLabel(name?: string | null): string {
  const cleaned = cleanDisplayText(name);
  if (!cleaned) return '';

  return cleaned
    .replace(/(^|\s)و\s+(?=[\u0600-\u06FF])/g, '$1و')
    .replace(/(^|\s)ازياء(?=\s|$)/g, '$1أزياء')
    .replace(/(^|\s)الكترونيات(?=\s|$)/g, '$1إلكترونيات')
    .replace(/(^|\s)ادوات(?=\s|$)/g, '$1أدوات')
    .replace(/(^|\s)اجهزة(?=\s|$)/g, '$1أجهزة')
    .replace(/(^|\s)احذية(?=\s|$)/g, '$1أحذية')
    .replace(/(^|\s)اكسسوارات(?=\s|$)/g, '$1إكسسوارات')
    .replace(/(^|\s)الاثاث(?=\s|$)/g, '$1الأثاث')
    .replace(/(^|\s)الاطفال(?=\s|$)/g, '$1الأطفال')
    .replace(/(^|\s)اغذية(?=\s|$)/g, '$1أغذية');
}

/**
 * Unifies platform portal names across desktop, guest, and mobile navigation surfaces.
 */
export const PORTAL_LABELS = {
  storefront: { full: 'المتاجر والخدمات', short: 'المتاجر' },
  haraj: { full: 'بيع وشراء', short: 'بيع وشراء' },
  realEstate: { full: 'العقارات', short: 'العقارات' },
  healthcare: { full: 'المستشفيات والعيادات', short: 'الصحة' },
  medical: { full: 'بوابتي الطبية', short: 'الطبية' },
  doctor: { full: 'بوابة الطبيب', short: 'الطبيب' },
  jobs: { full: 'الوظائف', short: 'الوظائف' },
  transport: { full: 'النقل والتوصيل', short: 'النقل' },
  orders: { full: 'طلباتي', short: 'طلباتي' },
  merchant: { full: 'بوابة التاجر وكنز أعمال', short: 'التاجر' },
  business: { full: 'إدارة الأعمال', short: 'أعمالي' },
  craftsman: { full: 'إدارة مهنتي', short: 'مهنتي' },
  driver: { full: 'طلبات التوصيل', short: 'توصيلي' },
  admin: { full: 'لوحة التحكم', short: 'الإدارة' },
} as const;

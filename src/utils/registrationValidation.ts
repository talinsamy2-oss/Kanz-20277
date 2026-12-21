import type { StoreBusinessType, UserRole } from '../types/platform';
import { isValidYemeniMobile } from './commissionEngine';
import { isMedicalRole } from './medicalSubscriptionEngine';

export const MERCHANT_STORE_CATEGORIES: readonly string[] = [
  'مواد غذائية وسوبرماركت',
  'مطاعم وكافيهات',
  'ملابس وأزياء',
  'إلكترونيات وهواتف',
  'عطور وبخور وتجميل',
  'عسل وبن وتمور يمنية',
  'أدوات منزلية ومفروشات',
  'مستلزمات أطفال وألعاب',
  'كتب وقرطاسية',
  'مواد بناء وعدد',
  'قطع غيار سيارات',
  'تجارة عامة',
];

export const MERCHANT_STORE_TYPE_OPTIONS: ReadonlyArray<{
  value: StoreBusinessType;
  labelAr: string;
}> = [
  { value: 'retail_market', labelAr: 'تجزئة / متجر وسوبرماركت' },
  { value: 'wholesale_hub', labelAr: 'جملة وتوريد' },
  { value: 'restaurant_cafe', labelAr: 'مطعم / كافيه / مأكولات' },
  { value: 'boutique_luxury', labelAr: 'بوتيك / عطور وهدايا فاخرة' },
  { value: 'tech_hardware', labelAr: 'إلكترونيات وتقنية' },
  { value: 'fashion_style', labelAr: 'ملابس وأزياء وإكسسوارات' },
];

export const ALLOWED_MERCHANT_STORE_TYPES: readonly StoreBusinessType[] = [
  'retail_market',
  'wholesale_hub',
  'restaurant_cafe',
  'boutique_luxury',
  'tech_hardware',
  'fashion_style',
  'craft_services',
];

export const DRIVER_VEHICLE_PRESETS: readonly string[] = [
  'دراجة نارية سريعة',
  'سيارة صالون',
  'باص / ميكروباص',
  'توك توك',
  'دينا / شاحنة نقل',
  'بيك أب / شاص نقل',
];

export const CRAFTSMAN_SPECIALTY_PRESETS: readonly string[] = [
  'صيانة كهرباء وطاقة شمسية',
  'سباكة وتمديدات صحية',
  'تكييف وتبريد',
  'صيانة أجهزة إلكترونية وهواتف',
  'نجارة وديكور',
  'حدادة وألمنيوم',
  'بناء ودهانات',
  'ميكانيكا وكهرباء سيارات',
  'صيانة عامة',
];

export const WORKING_HOURS_PRESETS: readonly string[] = [
  '24 ساعة (يومياً)',
  '8:00 ص - 10:00 م',
  '8:00 ص - 4:00 م',
  '9:00 ص - 11:00 م',
  '4:00 م - 11:00 م',
  'فترتين: صباحي ومسائي',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidOptionalEmail(email?: string): boolean {
  const clean = typeof email === 'string' ? email.trim() : '';
  if (!clean) return true;
  if (clean.length > 160) return false;
  return EMAIL_REGEX.test(clean);
}

export function sanitizeRegistrationText(val: unknown, maxLen = 160): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().replace(/\s+/g, ' ');
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function sanitizeOptionalInt(
  val: unknown,
  min = 0,
  max = 100
): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeOptionalPhotoDataUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 2_500_000) return undefined;
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

export function sanitizeMerchantStoreType(
  val: unknown
): StoreBusinessType | undefined {
  if (typeof val !== 'string') return undefined;
  const clean = val.trim() as StoreBusinessType;
  return ALLOWED_MERCHANT_STORE_TYPES.includes(clean) ? clean : undefined;
}

export function parseCommaSeparatedSpecialties(raw?: string, maxItems = 12): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/[,،\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, maxItems);
}

export interface RoleRegistrationValidationInput {
  role: UserRole;
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  savedAddress?: string;
  // Merchant
  storeName?: string;
  storeCategory?: string;
  // Driver
  nationalIdNumber?: string;
  vehiclePlateNumber?: string;
  // Craftsman
  craftSpecialty?: string;
  craftExperienceYears?: number | string;
  // Medical
  medicalEntityPhone?: string;
  // Consent
  requireTerms?: boolean;
  termsAccepted?: boolean;
}

export function validateRoleRegistrationFields(
  input: RoleRegistrationValidationInput
): { valid: boolean; error?: string } {
  if (typeof input.name === 'string' && input.name.trim().length < 2) {
    return {
      valid: false,
      error: 'يرجى إدخال الاسم الكامل (حرفين على الأقل).',
    };
  }

  if (!isValidOptionalEmail(input.email)) {
    return {
      valid: false,
      error: 'صيغة البريد الإلكتروني غير صحيحة.',
    };
  }

  if (
    input.confirmPassword !== undefined &&
    input.password !== undefined &&
    input.confirmPassword !== input.password
  ) {
    return {
      valid: false,
      error: 'تأكيد كلمة المرور غير مطابق لكلمة المرور المدخلة.',
    };
  }

  if (input.role === 'merchant') {
    if (!input.storeName || input.storeName.trim().length < 2) {
      return {
        valid: false,
        error: 'يرجى إدخال اسم المتجر أو النشاط التجاري.',
      };
    }
    if (!input.storeCategory || input.storeCategory.trim().length < 2) {
      return {
        valid: false,
        error: 'يرجى اختيار تصنيف المتجر الرئيسي.',
      };
    }
    if (!input.savedAddress || input.savedAddress.trim().length < 4) {
      return {
        valid: false,
        error: 'يرجى إدخال العنوان التفصيلي لمقر المتجر لتسهيل وصول العملاء والسائقين.',
      };
    }
  }

  if (input.role === 'driver') {
    const cleanId = (input.nationalIdNumber || '').replace(/\s+/g, '');
    if (cleanId.length < 6) {
      return {
        valid: false,
        error: 'يرجى إدخال رقم البطاقة الشخصية للسائق (6 أرقام/أحرف على الأقل).',
      };
    }
    const cleanPlate = (input.vehiclePlateNumber || '').trim();
    if (cleanPlate.length < 2) {
      return {
        valid: false,
        error: 'يرجى إدخال رقم لوحة المركبة أو رمز الدراجة.',
      };
    }
  }

  if (input.role === 'craftsman') {
    if (!input.craftSpecialty || input.craftSpecialty.trim().length < 2) {
      return {
        valid: false,
        error: 'يرجى تحديد التخصص المهني للحرفي.',
      };
    }
    if (
      input.craftExperienceYears !== undefined &&
      input.craftExperienceYears !== '' &&
      Number(input.craftExperienceYears) < 0
    ) {
      return {
        valid: false,
        error: 'سنوات الخبرة يجب أن تكون صفراً أو أكثر.',
      };
    }
  }

  if (isMedicalRole(input.role)) {
    const entPhone = (input.medicalEntityPhone || '').trim();
    if (entPhone) {
      const digitsOnly = entPhone.replace(/\D/g, '');
      const validLandline = digitsOnly.length >= 6 && digitsOnly.length <= 15;
      if (!validLandline && !isValidYemeniMobile(entPhone)) {
        return {
          valid: false,
          error: 'رقم هاتف المنشأة أو الطوارئ غير صالح.',
        };
      }
    }
    if (!input.savedAddress || input.savedAddress.trim().length < 4) {
      return {
        valid: false,
        error: 'يرجى إدخال العنوان التفصيلي للمنشأة الطبية لسهولة وصول المرضى والتوريد.',
      };
    }
  }

  if (input.requireTerms && !input.termsAccepted) {
    return {
      valid: false,
      error: 'يرجى الموافقة على شروط الاستخدام وسياسة الخصوصية والضمان لإتمام التسجيل.',
    };
  }

  return { valid: true };
}

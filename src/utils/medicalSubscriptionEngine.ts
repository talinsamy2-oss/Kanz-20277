export type MedicalEntityRole =
  | 'hospital'
  | 'clinic'
  | 'pharmacy'
  | 'medical_wholesaler';

export type MedicalDocumentKey =
  | 'commercialRegisterPhoto'
  | 'healthMinistryLicensePhoto'
  | 'practicePermitPhoto'
  | 'ownerNationalIdPhoto';

export type MedicalSubscriptionStatus =
  | 'pending_docs'
  | 'under_review'
  | 'approved'
  | 'rejected';

export type WholesaleOrderStatus =
  | 'requested'
  | 'quoted'
  | 'approved'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export interface MedicalLegalDocuments {
  commercialRegisterPhoto?: string;
  healthMinistryLicensePhoto?: string;
  practicePermitPhoto?: string;
  ownerNationalIdPhoto?: string;
}

export interface MedicalWholesaleOrderItem {
  name: string;
  quantity: number;
  unit: string;
  targetPriceYer?: number | null;
}

export interface MedicalWholesaleOrder {
  id: string;
  orderCode: string;
  supplierUserId: string;
  supplierName: string;
  supplierStoreId?: string;
  buyerUserId: string;
  buyerName: string;
  buyerRole: MedicalEntityRole;
  buyerGovernorate: string;
  buyerPhone: string;
  items: MedicalWholesaleOrderItem[];
  totalEstimateYer: number;
  supplierQuoteYer?: number | null;
  notes?: string;
  status: WholesaleOrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalDocRequirement {
  key: MedicalDocumentKey;
  label: string;
  hint: string;
  required: boolean;
}

export const MEDICAL_ROLES: MedicalEntityRole[] = [
  'hospital',
  'clinic',
  'pharmacy',
  'medical_wholesaler',
];

export const MEDICAL_ROLE_LABELS: Record<MedicalEntityRole, string> = {
  hospital: 'مستشفى',
  clinic: 'عيادة / مركز طبي',
  pharmacy: 'صيدلية',
  medical_wholesaler: 'تاجر جملة أدوية ومستلزمات',
};

export const MEDICAL_ROLE_SHORT_LABELS: Record<MedicalEntityRole, string> = {
  hospital: 'مستشفى',
  clinic: 'عيادة',
  pharmacy: 'صيدلية',
  medical_wholesaler: 'جملة طبية',
};

export const MEDICAL_ROLE_DESCRIPTIONS: Record<MedicalEntityRole, string> = {
  hospital: 'إدارة الأقسام والأطباء وحجوزات المواعيد والمعاينات وطلب المستلزمات بالجملة',
  clinic: 'حجز المواعيد وإدارة الأطباء والمعاينات الطبية وطلب المستلزمات',
  pharmacy: 'عرض المنتجات والأدوية والبيع المباشر عبر المتجر وطلب التوريد بالجملة (بدون حجز أو معاينة)',
  medical_wholesaler: 'عرض كتالوج الأدوية والمستلزمات وبيعها بالجملة للصيدليات والمستشفيات (بدون حجز أو معاينة)',
};

export const MEDICAL_SUBSCRIPTION_STATUS_LABELS: Record<
  MedicalSubscriptionStatus,
  string
> = {
  pending_docs: 'بانتظار استكمال الوثائق',
  under_review: 'قيد المراجعة القانونية',
  approved: 'معتمد ومفعّل',
  rejected: 'مرفوض — يرجى المراجعة',
};

export const WHOLESALE_ORDER_STATUS_LABELS: Record<WholesaleOrderStatus, string> = {
  requested: 'طلب جديد',
  quoted: 'تم إرسال عرض سعر',
  approved: 'معتمد للتجهيز',
  dispatched: 'قيد التوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export function isMedicalRole(role: string | undefined | null): role is MedicalEntityRole {
  return (
    role === 'hospital' ||
    role === 'clinic' ||
    role === 'pharmacy' ||
    role === 'medical_wholesaler'
  );
}

/**
 * Care providers that offer clinical appointments, doctors, consultations, and medical facility booking.
 */
export function isMedicalCareProviderRole(
  role: string | undefined | null
): role is 'hospital' | 'clinic' {
  return role === 'hospital' || role === 'clinic';
}

/**
 * Commercial medical sellers focused on product catalogs, retail/wholesale selling, and ERP inventory (no appointments/consultations).
 */
export function isMedicalCommerceRole(
  role: string | undefined | null
): role is 'pharmacy' | 'medical_wholesaler' {
  return role === 'pharmacy' || role === 'medical_wholesaler';
}

export function getMedicalDocRequirements(
  role: MedicalEntityRole
): MedicalDocRequirement[] {
  if (role === 'hospital') {
    return [
      {
        key: 'commercialRegisterPhoto',
        label: 'السجل التجاري للمستشفى',
        hint: 'صورة واضحة أو ملف PDF ساري المفعول',
        required: true,
      },
      {
        key: 'healthMinistryLicensePhoto',
        label: 'ترخيص وزارة الصحة للمستشفى',
        hint: 'ترخيص مزاولة وتشغيل المنشأة الصحية',
        required: true,
      },
      {
        key: 'practicePermitPhoto',
        label: 'تصريح المدير الطبي',
        hint: 'إجازة مزاولة المهنة للمدير الطبي المسؤول',
        required: true,
      },
      {
        key: 'ownerNationalIdPhoto',
        label: 'الهوية الوطنية للمالك / المفوّض',
        hint: 'صورة واضحة للبطاقة الشخصية',
        required: true,
      },
    ];
  }

  if (role === 'clinic') {
    return [
      {
        key: 'commercialRegisterPhoto',
        label: 'السجل التجاري / القيد الضريبي',
        hint: 'صورة السجل التجاري أو القيد الرسمي للمركز',
        required: true,
      },
      {
        key: 'healthMinistryLicensePhoto',
        label: 'ترخيص فتح العيادة / المركز الطبي',
        hint: 'صادر من مكتب الصحة أو وزارة الصحة',
        required: true,
      },
      {
        key: 'practicePermitPhoto',
        label: 'إجازة مزاولة المهنة للطبيب المسؤول',
        hint: 'سارية المفعول ومطابقة للتخصص',
        required: true,
      },
      {
        key: 'ownerNationalIdPhoto',
        label: 'الهوية الوطنية للمالك / الطبيب',
        hint: 'صورة واضحة للبطاقة الشخصية',
        required: true,
      },
    ];
  }

  if (role === 'pharmacy') {
    return [
      {
        key: 'commercialRegisterPhoto',
        label: 'السجل التجاري للصيدلية',
        hint: 'سجل تجاري ساري المفعول',
        required: true,
      },
      {
        key: 'healthMinistryLicensePhoto',
        label: 'ترخيص فتح الصيدلية',
        hint: 'صادر من الهيئة العليا للأدوية / مكتب الصحة',
        required: true,
      },
      {
        key: 'practicePermitPhoto',
        label: 'تصريح مزاولة الصيدلي المسؤول',
        hint: 'إجازة مزاولة مهنة الصيدلة',
        required: true,
      },
      {
        key: 'ownerNationalIdPhoto',
        label: 'الهوية الوطنية للمالك / الصيدلي',
        hint: 'صورة واضحة للبطاقة الشخصية',
        required: true,
      },
    ];
  }

  // medical_wholesaler
  return [
    {
      key: 'commercialRegisterPhoto',
      label: 'السجل التجاري لتجارة الجملة',
      hint: 'شامل نشاط استيراد أو توزيع الأدوية والمستلزمات',
      required: true,
    },
    {
      key: 'healthMinistryLicensePhoto',
      label: 'ترخيص الهيئة العليا للأدوية (جملة / استيراد)',
      hint: 'تصريح التخزين والتوزيع بالجملة للأدوية أو المستلزمات',
      required: true,
    },
    {
      key: 'practicePermitPhoto',
      label: 'تصريح الصيدلي / المدير الفني للمستودع',
      hint: 'وثيقة الإشراف الفني على المستودع الدوائي',
      required: true,
    },
    {
      key: 'ownerNationalIdPhoto',
      label: 'الهوية الوطنية للمالك / المدير التنفيذي',
      hint: 'صورة واضحة للبطاقة الشخصية',
      required: true,
    },
  ];
}

export function isSafeMedicalDocRef(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 12) return false;
  if (trimmed.length > 3_500_000) return false;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:application/pdf;base64,')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeMedicalDocs(
  raw: Partial<Record<MedicalDocumentKey, unknown>> | undefined | null
): MedicalLegalDocuments {
  const out: MedicalLegalDocuments = {};
  if (!raw || typeof raw !== 'object') return out;
  const keys: MedicalDocumentKey[] = [
    'commercialRegisterPhoto',
    'healthMinistryLicensePhoto',
    'practicePermitPhoto',
    'ownerNationalIdPhoto',
  ];
  for (const key of keys) {
    const val = raw[key];
    if (isSafeMedicalDocRef(val)) {
      out[key] = val.trim();
    }
  }
  return out;
}

export function validateMedicalRegistrationDocs(params: {
  role: string;
  medicalEntityName?: string;
  medicalLicenseNumber?: string;
  medicalDirectorName?: string;
  medicalDocs?: Partial<Record<MedicalDocumentKey, unknown>> | null;
}): { valid: boolean; error?: string } {
  if (!isMedicalRole(params.role)) {
    return { valid: true };
  }

  const entityName = String(params.medicalEntityName || '').trim();
  if (entityName.length < 3) {
    return {
      valid: false,
      error: 'يرجى إدخال الاسم الرسمي للمنشأة أو شركة التوريد (3 أحرف على الأقل).',
    };
  }

  const licenseNumber = String(params.medicalLicenseNumber || '').trim();
  if (licenseNumber.length < 3) {
    return {
      valid: false,
      error: 'يرجى إدخال رقم الترخيص الرسمي الصادر من الجهة المختصة.',
    };
  }

  const directorName = String(params.medicalDirectorName || '').trim();
  if (directorName.length < 3) {
    return {
      valid: false,
      error: 'يرجى إدخال اسم المدير الطبي أو الصيدلي المسؤول.',
    };
  }

  const docs = sanitizeMedicalDocs(params.medicalDocs);
  const requirements = getMedicalDocRequirements(params.role);
  for (const req of requirements) {
    if (req.required && !docs[req.key]) {
      return {
        valid: false,
        error: `يرجى إرفاق ${req.label} لإكمال طلب الاشتراك القانوني.`,
      };
    }
  }

  return { valid: true };
}

export function computeMedicalDocCompletion(
  role: string,
  docs?: MedicalLegalDocuments | null
): { attached: number; required: number; complete: boolean } {
  if (!isMedicalRole(role)) {
    return { attached: 0, required: 0, complete: true };
  }
  const requirements = getMedicalDocRequirements(role).filter((r) => r.required);
  const attached = requirements.filter((r) => isSafeMedicalDocRef(docs?.[r.key])).length;
  return {
    attached,
    required: requirements.length,
    complete: attached >= requirements.length,
  };
}

export function getFacilityTypeForMedicalRole(
  role: MedicalEntityRole
): 'hospital' | 'clinic' | null {
  if (role === 'hospital') return 'hospital';
  if (role === 'clinic') return 'clinic';
  return null;
}

export function shouldCreateMarketplaceStoreForMedicalRole(
  role: MedicalEntityRole
): boolean {
  return isMedicalCommerceRole(role);
}

export function generateWholesaleOrderCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `MED-${num}`;
}

export function validateWholesaleOrderInput(raw: {
  supplierUserId?: unknown;
  items?: unknown;
  notes?: unknown;
}): {
  ok: boolean;
  error?: string;
  data?: {
    supplierUserId: string;
    items: MedicalWholesaleOrderItem[];
    totalEstimateYer: number;
    notes: string;
  };
} {
  const supplierUserId = String(raw.supplierUserId || '').trim();
  if (!supplierUserId) {
    return { ok: false, error: 'يرجى اختيار المورد أو تاجر الجملة.' };
  }

  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    return { ok: false, error: 'يرجى إضافة صنف واحد على الأقل إلى طلب التوريد.' };
  }

  const cleanItems: MedicalWholesaleOrderItem[] = [];
  for (const item of raw.items.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = String(rec.name || '').trim().slice(0, 120);
    const quantity = Math.max(1, Math.min(100_000, Math.floor(Number(rec.quantity) || 0)));
    const unit = String(rec.unit || 'عبوة').trim().slice(0, 40) || 'عبوة';
    const rawPrice = Number(rec.targetPriceYer);
    const targetPriceYer =
      Number.isFinite(rawPrice) && rawPrice > 0 ? Math.min(50_000_000, Math.round(rawPrice)) : null;

    if (name.length >= 2 && quantity >= 1) {
      cleanItems.push({ name, quantity, unit, targetPriceYer });
    }
  }

  if (cleanItems.length === 0) {
    return { ok: false, error: 'يرجى إدخال اسم الصنف والكمية بشكل صحيح.' };
  }

  const totalEstimateYer = cleanItems.reduce(
    (sum, item) => sum + (item.targetPriceYer ? item.targetPriceYer * item.quantity : 0),
    0
  );
  const notes = String(raw.notes || '').trim().slice(0, 500);

  return {
    ok: true,
    data: { supplierUserId, items: cleanItems, totalEstimateYer, notes },
  };
}

import type { PermissionKey, PlatformUser, StoreMember } from '../types/platform';

export type MedicalSubAccountPresetKey =
  | 'hospital_coordinator'
  | 'medical_records'
  | 'pharmacy_sales'
  | 'wholesale_coordinator'
  | 'hr_recruiter';

export interface MedicalSubAccountPreset {
  key: MedicalSubAccountPresetKey;
  label: string;
  description: string;
  applicableRoles: MedicalEntityRole[];
  defaultPermissions: PermissionKey[];
  storeRole?: 'manager' | 'cashier' | 'inventory_manager' | 'accountant';
}

export const MEDICAL_SUB_ACCOUNT_PRESETS: MedicalSubAccountPreset[] = [
  {
    key: 'hospital_coordinator',
    label: 'موظف استقبال ومواعيد',
    description: 'تأكيد حجوزات المرضى وتنظيم جدول العيادات والأقسام',
    applicableRoles: ['hospital', 'clinic'],
    defaultPermissions: ['medical_portal', 'healthcare_directory', 'jobs_board'],
  },
  {
    key: 'medical_records',
    label: 'مشرف عيادات وملفات طبية',
    description: 'متابعة ملفات المرضى والتنسيق مع أطباء المنشأة',
    applicableRoles: ['hospital', 'clinic'],
    defaultPermissions: ['medical_portal', 'healthcare_directory'],
  },
  {
    key: 'pharmacy_sales',
    label: 'صيدلي مبيعات ومخزون',
    description: 'إدارة منتجات الصيدلية وفواتير البيع والمخزون ERP',
    applicableRoles: ['pharmacy', 'medical_wholesaler'],
    defaultPermissions: ['merchant_portal', 'business_erp', 'view_storefront'],
    storeRole: 'cashier',
  },
  {
    key: 'wholesale_coordinator',
    label: 'مسؤول طلبات توريد وجملة',
    description: 'إدارة عروض الجملة والكتالوج واستلام طلبات التوريد',
    applicableRoles: ['medical_wholesaler', 'pharmacy'],
    defaultPermissions: ['merchant_portal', 'business_erp', 'medical_portal', 'view_storefront'],
    storeRole: 'manager',
  },
  {
    key: 'hr_recruiter',
    label: 'مسؤول توظيف وكوادر',
    description: 'نشر إعلانات الوظائف الطبية ومراجعة المتقدمين للمنشأة',
    applicableRoles: ['hospital', 'clinic', 'pharmacy', 'medical_wholesaler'],
    defaultPermissions: ['jobs_post', 'jobs_board', 'medical_portal'],
  },
];

const SAFE_MEDICAL_SUB_PERMISSIONS_BY_ROLE: Record<MedicalEntityRole, Set<PermissionKey>> = {
  hospital: new Set<PermissionKey>([
    'view_storefront',
    'medical_portal',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'edit_own_profile',
  ]),
  clinic: new Set<PermissionKey>([
    'view_storefront',
    'medical_portal',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'edit_own_profile',
  ]),
  pharmacy: new Set<PermissionKey>([
    'view_storefront',
    'merchant_portal',
    'business_erp',
    'medical_portal',
    'jobs_board',
    'jobs_post',
    'edit_own_profile',
  ]),
  medical_wholesaler: new Set<PermissionKey>([
    'view_storefront',
    'merchant_portal',
    'business_erp',
    'medical_portal',
    'jobs_board',
    'jobs_post',
    'edit_own_profile',
  ]),
};

export function resolveSafeMedicalSubPermissions(
  entityRole: MedicalEntityRole,
  requested?: unknown,
  presetKey?: unknown
): PermissionKey[] {
  const allowedSet = SAFE_MEDICAL_SUB_PERMISSIONS_BY_ROLE[entityRole];
  const preset = MEDICAL_SUB_ACCOUNT_PRESETS.find((p) => p.key === presetKey);
  const rawList = Array.isArray(requested) && requested.length > 0
    ? requested
    : preset
      ? preset.defaultPermissions
      : entityRole === 'hospital' || entityRole === 'clinic'
        ? (['medical_portal', 'healthcare_directory', 'jobs_board'] as PermissionKey[])
        : (['merchant_portal', 'business_erp', 'view_storefront'] as PermissionKey[]);

  const filtered = rawList.filter(
    (p): p is PermissionKey => typeof p === 'string' && allowedSet.has(p as PermissionKey)
  );
  return filtered.length > 0
    ? Array.from(new Set(filtered))
    : entityRole === 'hospital' || entityRole === 'clinic'
      ? ['medical_portal', 'healthcare_directory']
      : ['merchant_portal', 'business_erp'];
}

export interface MedicalSubAccountSummary {
  id: string;
  kind: 'doctor' | 'staff';
  name: string;
  phone: string;
  username?: string;
  role: string;
  titleLabel: string;
  accountStatus: 'active' | 'pending_approval' | 'suspended';
  permissions: PermissionKey[];
  doctorFacilityId?: string;
  doctorProfileId?: string;
  parentMedicalUserId?: string;
  storeRole?: string;
  createdAt: string;
}

export function buildMedicalSubAccountSummary(
  user: PlatformUser,
  storeMember?: StoreMember
): MedicalSubAccountSummary {
  return {
    id: user.id,
    kind: user.role === 'doctor' ? 'doctor' : 'staff',
    name: user.name,
    phone: user.phone,
    username: user.username,
    role: user.role,
    titleLabel:
      user.medicalSubAccountTitle ||
      user.staffTitle ||
      (user.role === 'doctor' ? 'طبيب بالمنشأة' : 'موظف تابع للمنشأة'),
    accountStatus: user.accountStatus,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    doctorFacilityId: user.doctorFacilityId,
    doctorProfileId: user.doctorProfileId,
    parentMedicalUserId: user.parentMedicalUserId,
    storeRole: storeMember?.storeRole,
    createdAt: user.createdAt,
  };
}


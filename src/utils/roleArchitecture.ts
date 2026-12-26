import type {
  PermissionKey,
  PlatformSectionId,
  PlatformUser,
  UserRole,
} from '../types/platform';

export type RoleCategoryId =
  | 'individual'
  | 'commerce_service'
  | 'medical'
  | 'staff_admin';

export interface RoleDefinition {
  id: UserRole;
  labelAr: string;
  shortLabelAr: string;
  workspaceLabelAr: string;
  category: RoleCategoryId;
  descriptionAr: string;
  homeSection: PlatformSectionId;
  registrationAllowed: boolean;
  requiresLegalDocs: boolean;
  requiresApprovalDefault: boolean;
  approvalBadgeAr: string;
  requiredDocsSummaryAr: string[];
  tasksAr: string[];
}

export interface PermissionGroupDefinition {
  id:
    | 'marketplace'
    | 'commerce_portals'
    | 'medical_sector'
    | 'admin_governance'
    | 'finance_system';
  labelAr: string;
  descriptionAr: string;
  permissions: PermissionKey[];
}

export interface SectionDefinition {
  id: PlatformSectionId;
  labelAr: string;
  shortLabelAr: string;
  descriptionAr: string;
  category: 'public_market' | 'dedicated_portal' | 'admin_ops';
}

export interface StaffRoleTemplate {
  id: string;
  title: string;
  descriptionAr: string;
  permissions: PermissionKey[];
}

export const ROLE_ORDER: readonly UserRole[] = [
  'customer',
  'driver',
  'merchant',
  'craftsman',
  'hospital',
  'clinic',
  'pharmacy',
  'medical_wholesaler',
  'doctor',
  'staff',
  'admin',
];

export const NON_ADMIN_ROLES: readonly UserRole[] = [
  'customer',
  'driver',
  'merchant',
  'craftsman',
  'hospital',
  'clinic',
  'pharmacy',
  'medical_wholesaler',
  'doctor',
  'staff',
];

export const SELF_SIGNUP_ROLES: readonly UserRole[] = [
  'customer',
  'driver',
  'merchant',
  'craftsman',
  'hospital',
  'clinic',
  'pharmacy',
  'medical_wholesaler',
];

export const ROLE_CATEGORY_LABELS: Record<RoleCategoryId, string> = {
  individual: 'الأفراد والعملاء والتوصيل',
  commerce_service: 'التجارة والمتاجر وأصحاب المهن',
  medical: 'القطاع الطبي والمستشفيات والصيدليات والجملة',
  staff_admin: 'فريق العمليات والإدارة',
};

export const ALL_PERMISSION_LABELS: Record<PermissionKey, string> = {
  view_storefront: 'تصفح السوق والمتاجر',
  place_orders: 'إنشاء الطلبات والدفع',
  track_orders: 'تتبع الطلبات والدردشة',
  direct_transport: 'خدمة التوصيل المباشر والشحن',
  haraj_market: 'سوق حراج العملاء (مستخدم وجديد)',
  real_estate_market: 'عقارات وإيجارات (شقق ومحلات ومزارع)',
  healthcare_directory: 'دليل المستشفيات والعيادات وحجز المواعيد',
  jobs_board: 'تصفح بوابة الوظائف والتقديم عليها',
  jobs_post: 'نشر وإدارة إعلانات الوظائف الشاغرة',
  driver_portal: 'بوابة السائق وقبول الطلبات',
  merchant_portal: 'بوابة التاجر وإدارة الأصناف',
  business_erp: 'بوابة إدارة الأعمال والمخزون والتقارير (ERP)',
  manage_merchant_categories: 'إضافة أقسام رئيسية وفرعية جديدة للتاجر',
  craftsman_portal: 'بوابة أصحاب المهن والفنيين',
  medical_portal: 'بوابة المنشآت الطبية والصيدليات والجملة',
  doctor_portal: 'بوابة الطبيب والاستشارات عن بعد',
  admin_dashboard: 'دخول لوحة التحكم الإدارية',
  approve_accounts: 'اعتماد وتجميد الحسابات والوثائق',
  edit_any_user: 'تعديل بيانات أي مستخدم بالنظام',
  manage_staff_rbac: 'إدارة الموظفين وتوزيع الصلاحيات',
  manage_catalog: 'تعديل ومراقبة المتاجر والمنتجات والمنشآت',
  manage_moderation: 'مراجعة البلاغات وحماية المحتوى والرقابة',
  manage_finance_wallets: 'إدارة المالية والمحافظ والتحويلات والتسويات',
  manage_commissions: 'تعديل نسب العمولات والتسعير والضوابط',
  manage_locations: 'إدارة المحافظات والمديريات',
  manage_ai_settings: 'إدارة المساعد الذكي والأصوات والمحتوى',
  manage_security: 'سياسات الأمان وسجل المراقبة',
  edit_own_profile: 'تعديل البيانات الشخصية والمحفظة',
};

export const PERMISSION_DESCRIPTIONS: Record<PermissionKey, string> = {
  view_storefront: 'تصفح المنتجات والعروض والتسوق عبر السوق الرئيسي',
  place_orders: 'إتمام سلة المشتريات وإرسال الطلبات للمتاجر',
  track_orders: 'متابعة حالة الطلبات والتواصل الفوري مع الأطراف',
  direct_transport: 'طلب شحن ونقل مباشر أو تقديم عروض نقل',
  haraj_market: 'عرض وشراء السلع المستعملة والجديدة عبر حراج الضمان',
  real_estate_market: 'تصفح ونشر إعلانات الشقق والأراضي والمحلات',
  healthcare_directory: 'استعراض المستشفيات والعيادات المعتمدة وحجز المواعيد',
  jobs_board: 'استعراض فرص العمل المتاحة وإرسال طلبات التوظيف',
  jobs_post: 'نشر إعلانات وظائف جديدة ومتابعة المتقدمين',
  driver_portal: 'استقبال طلبات التوصيل وإدارة رحلات التوصيل والمحفظة',
  merchant_portal: 'إدارة المتجر، إضافة المنتجات، وتأكيد طلبات العملاء',
  business_erp: 'نقطة البيع السريعة، الجرد، طلبات التوريد، والمستندات المالية',
  manage_merchant_categories: 'تخصيص أقسام رئيسية وفرعية لمتجر التاجر',
  craftsman_portal: 'استلام عروض الصيانة والأعمال الهندسية وإدارة المواعيد',
  medical_portal: 'إدارة المواعيد والأطباء (للمستشفيات والعيادات) أو التوريد بالجملة (للصيدليات والمستودعات)',
  doctor_portal: 'استقبال مواعيد المرضى وإتمام المعاينة والاستشارة عن بعد والردود والملفات',
  admin_dashboard: 'الدخول إلى مركز العمليات ولوحة التحكم الإدارية',
  approve_accounts: 'مراجعة الوثائق القانونية وتفعيل أو إيقاف الحسابات',
  edit_any_user: 'تحديث بيانات الحسابات وأرصدتها وحالاتها',
  manage_staff_rbac: 'تعيين الموظفين وضبط مصفوفة الصلاحيات للأدوار',
  manage_catalog: 'إدارة التصنيفات والمتاجر والمنتجات ودليل المنشآت',
  manage_moderation: 'اتخاذ إجراءات على بلاغات المحتوى وحظر الإعلانات المخالفة',
  manage_finance_wallets: 'مطابقة الحوالات، تأكيد الشحن، وتوزيع التسويات المالية',
  manage_commissions: 'تغيير عمولات التوصيل والتجارة والرسوم العامة',
  manage_locations: 'إضافة وتعديل المحافظات والمديريات المتاحة',
  manage_ai_settings: 'ضبط إعدادات المستشار الذكي والواجهات والأصوات',
  manage_security: 'الوصول إلى سجل المراقبة الأمنية والنزاعات الحساسة',
  edit_own_profile: 'تحديث الاسم، رقم الجوال، العنوان، والمحفظة الشخصية',
};

export const ALL_PERMISSIONS: PermissionKey[] = Object.keys(
  ALL_PERMISSION_LABELS
) as PermissionKey[];

export const PERMISSION_GROUPS: PermissionGroupDefinition[] = [
  {
    id: 'marketplace',
    labelAr: 'السوق والخدمات والتوظيف والصحة',
    descriptionAr: 'الأقسام العامة والخدمات اليومية المتاحة للوصول والتصفح والطلب',
    permissions: [
      'view_storefront',
      'place_orders',
      'track_orders',
      'direct_transport',
      'haraj_market',
      'real_estate_market',
      'healthcare_directory',
      'jobs_board',
    ],
  },
  {
    id: 'commerce_portals',
    labelAr: 'بوابات التجارة والمهن والتوصيل',
    descriptionAr: 'واجهات العمل المتخصصة للتجار وأصحاب المهن والسائقين وإدارة الأعمال',
    permissions: [
      'merchant_portal',
      'business_erp',
      'manage_merchant_categories',
      'craftsman_portal',
      'driver_portal',
    ],
  },
  {
    id: 'medical_sector',
    labelAr: 'القطاع الطبي وإعلانات الوظائف',
    descriptionAr: 'صلاحيات المنشآت الطبية والأطباء والمستشارين وشركات الجملة ونشر الوظائف',
    permissions: ['medical_portal', 'doctor_portal', 'jobs_post'],
  },
  {
    id: 'admin_governance',
    labelAr: 'الحوكمة والإدارة واعتماد الحسابات',
    descriptionAr: 'لوحة التحكم الإدارية واعتماد الوثائق وإدارة الأدوار والمحتوى والرقابة',
    permissions: [
      'admin_dashboard',
      'approve_accounts',
      'edit_any_user',
      'manage_staff_rbac',
      'manage_catalog',
      'manage_moderation',
    ],
  },
  {
    id: 'finance_system',
    labelAr: 'المالية والضبط التقني والأمان',
    descriptionAr: 'التحكم بالمحافظ والعمولات والمناطق والذكاء الاصطناعي والأمان والملف الشخصي',
    permissions: [
      'manage_finance_wallets',
      'manage_commissions',
      'manage_locations',
      'manage_ai_settings',
      'manage_security',
      'edit_own_profile',
    ],
  },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  customer: [
    'view_storefront',
    'place_orders',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'healthcare_directory',
    'jobs_board',
    'edit_own_profile',
  ],
  driver: [
    'driver_portal',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'healthcare_directory',
    'jobs_board',
    'edit_own_profile',
  ],
  merchant: [
    'merchant_portal',
    'business_erp',
    'manage_merchant_categories',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'edit_own_profile',
  ],
  craftsman: [
    'craftsman_portal',
    'merchant_portal',
    'manage_merchant_categories',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'healthcare_directory',
    'jobs_board',
    'edit_own_profile',
  ],
  hospital: [
    'medical_portal',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'view_storefront',
    'place_orders',
    'track_orders',
    'edit_own_profile',
  ],
  clinic: [
    'medical_portal',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'view_storefront',
    'place_orders',
    'track_orders',
    'edit_own_profile',
  ],
  pharmacy: [
    'medical_portal',
    'merchant_portal',
    'business_erp',
    'manage_merchant_categories',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'view_storefront',
    'place_orders',
    'track_orders',
    'direct_transport',
    'edit_own_profile',
  ],
  medical_wholesaler: [
    'medical_portal',
    'merchant_portal',
    'business_erp',
    'manage_merchant_categories',
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'view_storefront',
    'track_orders',
    'direct_transport',
    'edit_own_profile',
  ],
  doctor: [
    'doctor_portal',
    'healthcare_directory',
    'jobs_board',
    'edit_own_profile',
  ],
  staff: [
    'admin_dashboard',
    'approve_accounts',
    'manage_finance_wallets',
    'manage_catalog',
    'manage_moderation',
    'real_estate_market',
    'healthcare_directory',
    'jobs_board',
    'edit_own_profile',
  ],
  admin: [...ALL_PERMISSIONS],
};

export const ROLE_CATALOG: Record<UserRole, RoleDefinition> = {
  customer: {
    id: 'customer',
    labelAr: 'عميل ومتسوق',
    shortLabelAr: 'عميل',
    workspaceLabelAr: 'واجهة العميل',
    category: 'individual',
    descriptionAr:
      'تصفح المتاجر، الطلب المباشر، التوصيل، حراج، العقارات، وحجز المواعيد الطبية والوظائف.',
    homeSection: 'storefront',
    registrationAllowed: true,
    requiresLegalDocs: false,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'توثيق رقم الجوال + اعتماد الإدارة (حسب سياسة المنصة)',
    requiredDocsSummaryAr: ['رقم جوال يمني موثق', 'بيانات الموقع والمحفظة'],
    tasksAr: [
      'الشراء من المتاجر وتتبع الطلبات حياً',
      'حجز مواعيد المستشفيات والعيادات والتقديم للوظائف',
      'طلب توصيل مباشر أو التداول الآمن في حراج والعقارات',
    ],
  },
  driver: {
    id: 'driver',
    labelAr: 'سائق وكابتن توصيل',
    shortLabelAr: 'سائق توصيل',
    workspaceLabelAr: 'واجهة السائق',
    category: 'individual',
    descriptionAr:
      'استلام طلبات التوصيل المباشر وطلبات المتاجر وتقديم عروض النقل وكسب أرباح التوصيل.',
    homeSection: 'driver',
    registrationAllowed: true,
    requiresLegalDocs: true,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'إلزامي: صورة البطاقة + أوراق المركبة + اعتماد الإدارة',
    requiredDocsSummaryAr: [
      'صورة البطاقة الشخصية',
      'صورة أوراق المركبة / الدراجة',
      'تحديد نوع وسيلة التوصيل',
    ],
    tasksAr: [
      'قبول طلبات التوصيل وتحديث موقع التسليم المباشر',
      'تقديم عروض أسعار لرحلات النقل المباشر',
      'إدارة عهدة النقد وأرباح التوصيل وتصفيتها',
    ],
  },
  merchant: {
    id: 'merchant',
    labelAr: 'تاجر وصاحب متجر',
    shortLabelAr: 'تاجر / متجر',
    workspaceLabelAr: 'واجهة التاجر',
    category: 'commerce_service',
    descriptionAr:
      'إنشاء وإدارة المتجر والأصناف والطلبات، واستخدام بوابة الأعمال ERP ونشر الوظائف.',
    homeSection: 'merchant',
    registrationAllowed: true,
    requiresLegalDocs: false,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة واعتماد الإدارة لفتح المتجر بالسوق العام',
    requiredDocsSummaryAr: ['بيانات المتجر / التاجر', 'محفظة استلام المبيعات'],
    tasksAr: [
      'إدارة الكتالوج والأسعار والأقسام الرئيسية والفرعية',
      'تأكيد طلبات العملاء ومتابعة الشحن والتسليم',
      'إدارة الفواتير والمخزون عبر بوابة الأعمال ونشر الوظائف',
    ],
  },
  craftsman: {
    id: 'craftsman',
    labelAr: 'صاحب مهنة وفني متخصص',
    shortLabelAr: 'صاحب مهنة',
    workspaceLabelAr: 'واجهة أصحاب المهن',
    category: 'commerce_service',
    descriptionAr:
      'تقديم خدمات الصيانة والطاقة الشمسية والمقاولات مع تسعير الطلبات وعرض خدماتك.',
    homeSection: 'craftsman',
    registrationAllowed: true,
    requiresLegalDocs: false,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة التخصص المهني واعتماد الإدارة',
    requiredDocsSummaryAr: ['تحديد التخصص المهني', 'بيانات المنطقة والضمان'],
    tasksAr: [
      'استقبال طلبات الصيانة وتقديم عروض الأسعار للعملاء',
      'إدارة جدول الخدمات والضمان وساعات العمل',
      'عرض قطع الغيار أو الباقات المهنية المرتبطة بتخصصك',
    ],
  },
  hospital: {
    id: 'hospital',
    labelAr: 'مستشفى',
    shortLabelAr: 'مستشفى',
    workspaceLabelAr: 'بوابة المستشفى',
    category: 'medical',
    descriptionAr:
      'إدارة ملف المستشفى بدليل الصحة، استقبال حجوزات المواعيد، طلب توريدات الجملة، ونشر الوظائف.',
    homeSection: 'medical',
    registrationAllowed: true,
    requiresLegalDocs: true,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة إلزامية للترخيص الطبي وربط المستشفى بالدليل العام',
    requiredDocsSummaryAr: [
      'الاسم الرسمي للمستشفى ورقم ترخيص وزارة الصحة',
      'صورة الترخيص الطبي والسجل التجاري',
      'اسم المدير الطبي وتفاصيل التواصل',
    ],
    tasksAr: [
      'إدارة مواعيد المرضى وأقسام الطوارئ والعيادات الداخلية',
      'إرسال طلبات توريد أدوية ومستلزمات من تجار الجملة',
      'نشر إعلانات الوظائف الطبية والتمريضية وتحديث الدليل العام',
    ],
  },
  clinic: {
    id: 'clinic',
    labelAr: 'عيادة / مركز طبي',
    shortLabelAr: 'عيادة / مركز طبي',
    workspaceLabelAr: 'بوابة العيادة',
    category: 'medical',
    descriptionAr:
      'ظهور العيادة في الدليل الصحي العام مع حجز المواعيد وإدارة التخصصات وطلب المستلزمات.',
    homeSection: 'medical',
    registrationAllowed: true,
    requiresLegalDocs: true,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة إلزامية لترخيص مزاولة المهنة وربط العيادة بالدليل',
    requiredDocsSummaryAr: [
      'ترخيص العيادة / المركز الطبي',
      'بطاقة أو إجازة الطبيب المسؤول',
      'رقم الترخيص الرسمي',
    ],
    tasksAr: [
      'تأكيد وجدولة حجوزات المرضى وتحديد رسوم الكشفية',
      'تحديث التخصصات وساعات الدوام للعيادة في السوق العام',
      'طلب المستلزمات من تجار الجملة ونشر الوظائف',
    ],
  },
  pharmacy: {
    id: 'pharmacy',
    labelAr: 'صيدلية مرخصة',
    shortLabelAr: 'صيدلية',
    workspaceLabelAr: 'بوابة الصيدلية والمبيعات',
    category: 'medical',
    descriptionAr:
      'عرض المنتجات والأدوية والبيع المباشر عبر المتجر وبوابة الأعمال (ERP) وطلب التوريد بالجملة دون حجز مواعيد أو معاينة.',
    homeSection: 'medical',
    registrationAllowed: true,
    requiresLegalDocs: true,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة إلزامية لترخيص الصيدلة والصيدلي المسؤول',
    requiredDocsSummaryAr: [
      'ترخيص مزاولة مهنة الصيدلة',
      'السجل التجاري وهوية الصيدلي المسؤول',
      'رقم الترخيص الرسمي',
    ],
    tasksAr: [
      'عرض الأدوية والمستحضرات في المتجر وإدارة المبيعات والطلبات',
      'إدارة المخزون والفواتير عبر بوابة الأعمال وإرسال طلبات التوريد (B2B) لتجار الجملة',
      'نشر وظائف صيادلة ومساعدين وإدارة ملف الصيدلية التجاري',
    ],
  },
  medical_wholesaler: {
    id: 'medical_wholesaler',
    labelAr: 'تاجر جملة للأدوية والمستلزمات الطبية',
    shortLabelAr: 'تاجر جملة طبية',
    workspaceLabelAr: 'بوابة الجملة الطبية',
    category: 'medical',
    descriptionAr:
      'عرض كتالوج الأدوية والمستلزمات وبيعها بالجملة للمستشفيات والعيادات والصيدليات مع ربط بوابة الأعمال (بدون حجز أو معاينة).',
    homeSection: 'medical',
    registrationAllowed: true,
    requiresLegalDocs: true,
    requiresApprovalDefault: true,
    approvalBadgeAr: 'مراجعة إلزامية لإذن الاستيراد/التوزيع الطبي والسجل التجاري',
    requiredDocsSummaryAr: [
      'ترخيص مستودع / توزيع طبي أو إذن استيراد',
      'السجل التجاري وهوية المسؤول المعتمد',
      'رقم الترخيص الرسمي',
    ],
    tasksAr: [
      'عرض منتجات الجملة واستلام وتسعير طلبات التوريد (B2B) للمستشفيات والصيدليات',
      'إدارة المبيعات والمخزون والتسليم اللوجستي عبر بوابة الأعمال',
      'اعتماد فواتير الجملة ونشر وظائف المندوبين والمخازن',
    ],
  },
  doctor: {
    id: 'doctor',
    labelAr: 'طبيب ومستشار طبي',
    shortLabelAr: 'طبيب / مستشار',
    workspaceLabelAr: 'بوابة الطبيب',
    category: 'medical',
    descriptionAr:
      'واجهة خاصة للأطباء والمستشارين لاستقبال مواعيد المرضى، مراجعة الملفات والصور، إجراء الاستشارات المرئية وإتمام المعاينة.',
    homeSection: 'doctor',
    registrationAllowed: false,
    requiresLegalDocs: false,
    requiresApprovalDefault: false,
    approvalBadgeAr: 'يُضاف ويُفعل من إدارة المستشفى أو العيادة',
    requiredDocsSummaryAr: ['تفعيل مباشر من إدارة المنشأة الطبية', 'ربط بالتخصص ورسوم المعاينة'],
    tasksAr: [
      'استقبال ومراجعة مواعيد المرضى الحضورية وعن بُعد',
      'استعراض ملفات وصور الفحوصات ومراسلة المرضى واتصال الفيديو المباشر',
      'تدوين التشخيص والوصفة وإتمام المعاينة والاستشارة',
    ],
  },
  staff: {
    id: 'staff',
    labelAr: 'موظف عمليات ومراقبة',
    shortLabelAr: 'موظف عمليات',
    workspaceLabelAr: 'لوحة الإدارة',
    category: 'staff_admin',
    descriptionAr:
      'صلاحيات إدارية مفصلة يحددها المدير العام لإدارة الاعتماد، المالية، الرقابة، أو المحتوى.',
    homeSection: 'admin',
    registrationAllowed: false,
    requiresLegalDocs: false,
    requiresApprovalDefault: false,
    approvalBadgeAr: 'يُنشأ ويُعيَّن من داخل لوحة المدير العام فقط',
    requiredDocsSummaryAr: ['تعيين مباشر من المدير العام', 'مصفوفة صلاحيات مخصصة'],
    tasksAr: [
      'مراجعة طلبات الانضمام والوثائق القانونية حسب الصلاحية',
      'مطابقة الحوالات والرقابة على البلاغات والمتاجر',
      'إدارة المهام الموكلة ضمن نطاق لوحة التحكم',
    ],
  },
  admin: {
    id: 'admin',
    labelAr: 'المدير العام والمالك',
    shortLabelAr: 'مدير عام',
    workspaceLabelAr: 'لوحة الإدارة',
    category: 'staff_admin',
    descriptionAr:
      'صلاحيات كاملة لإدارة المنصة، الأدوار، الموظفين، المالية، الإعدادات، والأمان.',
    homeSection: 'admin',
    registrationAllowed: false,
    requiresLegalDocs: false,
    requiresApprovalDefault: false,
    approvalBadgeAr: 'حساب إداري رئيسي غير قابل للتسجيل العام',
    requiredDocsSummaryAr: ['تهيئة وتوثيق إداري مباشر'],
    tasksAr: [
      'ضبط مصفوفة الصلاحيات للأدوار وتعيين الموظفين',
      'التحكم بالعمولات، السياسات، والمحتوى، والمالية الشاملة',
      'مراقبة الأمان وتقارير الأداء العام للمنصة',
    ],
  },
};

export const ROLE_LABELS: Record<UserRole, string> = Object.fromEntries(
  ROLE_ORDER.map((r) => [r, ROLE_CATALOG[r].shortLabelAr])
) as Record<UserRole, string>;

export const SECTION_CATALOG: SectionDefinition[] = [
  {
    id: 'storefront',
    labelAr: 'المتاجر والخدمات',
    shortLabelAr: 'المتاجر',
    descriptionAr: 'تصفح المتاجر والعروض والطلب الإلكتروني',
    category: 'public_market',
  },
  {
    id: 'transport',
    labelAr: 'النقل والتوصيل',
    shortLabelAr: 'النقل',
    descriptionAr: 'طلبات النقل المباشر والشحن بين المحافظات',
    category: 'public_market',
  },
  {
    id: 'haraj',
    labelAr: 'بيع وشراء (حراج)',
    shortLabelAr: 'بيع وشراء',
    descriptionAr: 'إعلانات حراج الآمنة والوساطة',
    category: 'public_market',
  },
  {
    id: 'real_estate',
    labelAr: 'العقارات',
    shortLabelAr: 'العقارات',
    descriptionAr: 'شقق، منازل، أراضي، ومحلات للإيجار والبيع',
    category: 'public_market',
  },
  {
    id: 'healthcare',
    labelAr: 'المستشفيات والعيادات',
    shortLabelAr: 'الصحة',
    descriptionAr: 'دليل المنشآت الصحية وحجز المواعيد الطبية',
    category: 'public_market',
  },
  {
    id: 'jobs',
    labelAr: 'الوظائف',
    shortLabelAr: 'الوظائف',
    descriptionAr: 'استكشاف فرص العمل والتقديم أو النشر',
    category: 'public_market',
  },
  {
    id: 'tracking',
    labelAr: 'طلباتي',
    shortLabelAr: 'طلباتي',
    descriptionAr: 'متابعة حالة الطلبات والدردشة المباشرة',
    category: 'public_market',
  },
  {
    id: 'driver',
    labelAr: 'بوابة السائق والتوصيل',
    shortLabelAr: 'توصيلي',
    descriptionAr: 'استلام الطلبات والرحلات وإدارة محفظة السائق',
    category: 'dedicated_portal',
  },
  {
    id: 'merchant',
    labelAr: 'إدارة متجري',
    shortLabelAr: 'متجري',
    descriptionAr: 'إدارة المنتجات والأقسام والطلبات للتاجر',
    category: 'dedicated_portal',
  },
  {
    id: 'business',
    labelAr: 'إدارة الأعمال (ERP)',
    shortLabelAr: 'أعمالي',
    descriptionAr: 'نقاط البيع، الجرد، التوريد، والمستندات التجارية',
    category: 'dedicated_portal',
  },
  {
    id: 'craftsman',
    labelAr: 'إدارة مهنتي',
    shortLabelAr: 'مهنتي',
    descriptionAr: 'طلبات الصيانة وعروض الأسعار والجدول المهني',
    category: 'dedicated_portal',
  },
  {
    id: 'medical',
    labelAr: 'بوابتي الطبية',
    shortLabelAr: 'الطبية',
    descriptionAr: 'إدارة المنشأة الطبية والمواعيد والأطباء وطلبات الجملة (B2B)',
    category: 'dedicated_portal',
  },
  {
    id: 'doctor',
    labelAr: 'بوابة الطبيب والمستشار',
    shortLabelAr: 'الطبيب',
    descriptionAr: 'إدارة الاستشارات الطبية الحضورية وعن بُعد والتواصل المباشر مع المرضى',
    category: 'dedicated_portal',
  },
  {
    id: 'admin',
    labelAr: 'لوحة التحكم الإدارية',
    shortLabelAr: 'الإدارة',
    descriptionAr: 'إدارة المستخدمين، الصلاحيات، المالية، والرقابة الشاملة',
    category: 'admin_ops',
  },
];

export const STAFF_ROLE_TEMPLATES: StaffRoleTemplate[] = [
  {
    id: 'ops_finance',
    title: 'مشرف عمليات ومطابقة مالية',
    descriptionAr: 'إدارة لوحة التحكم ومطابقة الحوالات ومراجعة الحسابات والتسويات.',
    permissions: [
      'admin_dashboard',
      'approve_accounts',
      'manage_finance_wallets',
      'manage_catalog',
      'edit_own_profile',
    ],
  },
  {
    id: 'accounts_auditor',
    title: 'مدقق حسابات ووثائق ومصادقة',
    descriptionAr: 'تفعيل حسابات السائقين والمنشآت الطبية ومراجعة الوثائق الرسمية وتعديل المستخدمين.',
    permissions: [
      'admin_dashboard',
      'approve_accounts',
      'edit_any_user',
      'manage_catalog',
      'edit_own_profile',
    ],
  },
  {
    id: 'content_moderator',
    title: 'مراقب محتوى ومتاجر وبلاغات',
    descriptionAr: 'إدارة المتاجر والأقسام ومراجعة البلاغات وحماية المحتوى وتنسيق الواجهات.',
    permissions: [
      'admin_dashboard',
      'manage_catalog',
      'manage_moderation',
      'manage_ai_settings',
      'haraj_market',
      'real_estate_market',
      'edit_own_profile',
    ],
  },
  {
    id: 'medical_jobs_officer',
    title: 'مسؤول قطاع طبي ووظائف',
    descriptionAr: 'اعتماد المستشفيات والعيادات والصيدليات ومراقبة دليل الصحة وإعلانات الوظائف.',
    permissions: [
      'admin_dashboard',
      'approve_accounts',
      'manage_catalog',
      'healthcare_directory',
      'jobs_board',
      'jobs_post',
      'edit_own_profile',
    ],
  },
  {
    id: 'support_specialist',
    title: 'موظف دعم فني ومحافظ',
    descriptionAr: 'متابعة الطلبات وحل استفسارات العملاء ومطابقة الحوالات الأولية.',
    permissions: [
      'admin_dashboard',
      'track_orders',
      'manage_finance_wallets',
      'healthcare_directory',
      'jobs_board',
      'edit_own_profile',
    ],
  },
];

export function sanitizePermissionList(input: unknown): PermissionKey[] {
  if (!Array.isArray(input)) return [];
  const validSet = new Set<PermissionKey>(ALL_PERMISSIONS);
  const seen = new Set<PermissionKey>();
  const result: PermissionKey[] = [];
  for (const item of input) {
    if (typeof item === 'string' && validSet.has(item as PermissionKey)) {
      const key = item as PermissionKey;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(key);
      }
    }
  }
  return result;
}

export function buildCompleteRoleMatrix(
  overrides?: Partial<Record<UserRole, PermissionKey[]>>
): Record<UserRole, PermissionKey[]> {
  const result = {} as Record<UserRole, PermissionKey[]>;
  for (const role of ROLE_ORDER) {
    if (role === 'admin') {
      result.admin = [...ALL_PERMISSIONS];
      continue;
    }
    const raw = overrides?.[role];
    const clean = sanitizePermissionList(raw);
    result[role] =
      clean.length > 0 ? clean : [...DEFAULT_ROLE_PERMISSIONS[role]];
  }
  return result;
}

export function mergeMissingBaselinePermissions(
  existingPerms: PermissionKey[] | undefined,
  role: UserRole,
  keysToAdd: PermissionKey[]
): PermissionKey[] {
  const base = sanitizePermissionList(existingPerms);
  const merged = new Set<PermissionKey>(
    base.length > 0 ? base : DEFAULT_ROLE_PERMISSIONS[role] || []
  );
  const roleDefaults = new Set<PermissionKey>(DEFAULT_ROLE_PERMISSIONS[role] || []);
  for (const key of keysToAdd) {
    if (roleDefaults.has(key)) {
      merged.add(key);
    }
  }
  return Array.from(merged);
}

function isUserActive(user: PlatformUser | null | undefined): boolean {
  return Boolean(user && user.accountStatus === 'active');
}

function getEffectivePermsQuick(
  user: PlatformUser | null | undefined,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): PermissionKey[] {
  if (!isUserActive(user) || !user) return [];
  if (user.role === 'admin') return [...ALL_PERMISSIONS];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  const override = roleEntryOverrides?.[user.role];
  if (Array.isArray(override) && override.length > 0) {
    return override;
  }
  return DEFAULT_ROLE_PERMISSIONS[user.role] || DEFAULT_ROLE_PERMISSIONS.customer;
}

export function userHasPermission(
  user: PlatformUser | null | undefined,
  perm: PermissionKey,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): boolean {
  return getEffectivePermsQuick(user, roleEntryOverrides).includes(perm);
}

export function resolvePrimaryPortalTarget(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): {
  allowed: boolean;
  section: PlatformSectionId;
  labelAr: string;
  shortLabelAr: string;
} {
  if (!isUserActive(user) || !user) {
    return {
      allowed: false,
      section: 'storefront',
      labelAr: 'حسابي',
      shortLabelAr: 'حسابي',
    };
  }
  if (userHasPermission(user, 'admin_dashboard')) {
    return {
      allowed: true,
      section: 'admin',
      labelAr: 'لوحة التحكم',
      shortLabelAr: 'الإدارة',
    };
  }
  if (userHasPermission(user, 'medical_portal')) {
    return {
      allowed: true,
      section: 'medical',
      labelAr: ROLE_CATALOG[user.role]?.workspaceLabelAr || 'بوابتي الطبية',
      shortLabelAr: 'الطبية',
    };
  }
  if (userHasPermission(user, 'doctor_portal')) {
    return {
      allowed: true,
      section: 'doctor',
      labelAr: 'بوابة الطبيب والمستشار',
      shortLabelAr: 'الطبيب',
    };
  }
  if (userHasPermission(user, 'driver_portal')) {
    return {
      allowed: true,
      section: 'driver',
      labelAr: 'بوابة السائق والتوصيل',
      shortLabelAr: 'توصيلي',
    };
  }
  if (userHasPermission(user, 'craftsman_portal')) {
    return {
      allowed: true,
      section: 'craftsman',
      labelAr: 'إدارة مهنتي',
      shortLabelAr: 'مهنتي',
    };
  }
  if (userHasPermission(user, 'merchant_portal')) {
    return {
      allowed: true,
      section: 'merchant',
      labelAr: 'بوابة التاجر وكنز أعمال',
      shortLabelAr: 'التاجر',
    };
  }
  if (userHasPermission(user, 'business_erp') || hasBusinessAccess) {
    return {
      allowed: true,
      section: 'merchant',
      labelAr: 'بوابة التاجر وكنز أعمال',
      shortLabelAr: 'التاجر',
    };
  }
  return {
    allowed: false,
    section: 'storefront',
    labelAr: 'حسابي',
    shortLabelAr: 'حسابي',
  };
}

export function resolveDefaultSectionForUser(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): PlatformSectionId {
  if (!isUserActive(user) || !user) return 'storefront';
  const portal = resolvePrimaryPortalTarget(user, hasBusinessAccess);
  if (portal.allowed) return portal.section;
  if (userHasPermission(user, 'view_storefront')) return 'storefront';
  if (userHasPermission(user, 'healthcare_directory')) return 'healthcare';
  if (userHasPermission(user, 'jobs_board')) return 'jobs';
  return 'storefront';
}

export function canUserAccessSection(
  user: PlatformUser | null | undefined,
  section: PlatformSectionId,
  hasBusinessAccess = false
): boolean {
  if (!user) {
    return (
      section === 'storefront' ||
      section === 'haraj' ||
      section === 'real_estate' ||
      section === 'healthcare' ||
      section === 'jobs'
    );
  }
  if (!isUserActive(user)) return false;

  switch (section) {
    case 'storefront':
      return userHasPermission(user, 'view_storefront');
    case 'transport':
      return userHasPermission(user, 'direct_transport');
    case 'haraj':
      return userHasPermission(user, 'haraj_market');
    case 'real_estate':
      return userHasPermission(user, 'real_estate_market');
    case 'healthcare':
      return (
        userHasPermission(user, 'healthcare_directory') ||
        userHasPermission(user, 'medical_portal') ||
        userHasPermission(user, 'doctor_portal')
      );
    case 'jobs':
      return (
        userHasPermission(user, 'jobs_board') ||
        userHasPermission(user, 'jobs_post')
      );
    case 'tracking':
      return userHasPermission(user, 'track_orders');
    case 'driver':
      return userHasPermission(user, 'driver_portal');
    case 'craftsman':
      return userHasPermission(user, 'craftsman_portal');
    case 'medical':
      return userHasPermission(user, 'medical_portal');
    case 'doctor':
      return userHasPermission(user, 'doctor_portal');
    case 'merchant':
      return (
        userHasPermission(user, 'merchant_portal') ||
        ((userHasPermission(user, 'business_erp') || hasBusinessAccess) &&
          user.role !== 'craftsman')
      );
    case 'business':
      return userHasPermission(user, 'business_erp') || hasBusinessAccess;
    case 'admin':
      return userHasPermission(user, 'admin_dashboard');
    default:
      return false;
  }
}

export function getAccessibleSectionsForUser(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): SectionDefinition[] {
  return SECTION_CATALOG.filter((sec) => {
    if (sec.id === 'merchant' && user?.role === 'craftsman' && !userHasPermission(user, 'business_erp')) {
      // Allow craftsman access when explicitly navigated, or keep visible only if not duplicating craftsman workspace unless business/admin
      return canUserAccessSection(user, 'merchant', hasBusinessAccess);
    }
    return canUserAccessSection(user, sec.id, hasBusinessAccess);
  });
}

export function getUserTaskSummary(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): string[] {
  if (!user) return ROLE_CATALOG.customer.tasksAr;
  const perms = new Set(getEffectivePermsQuick(user));
  const tasks: string[] = [];

  if (perms.has('admin_dashboard')) {
    if (user.role === 'admin') {
      tasks.push('الإشراف العام وإدارة الصلاحيات والمالية والأمان عبر لوحة التحكم');
    } else {
      tasks.push('العمل على التبويبات الإدارية المفعّلة في صلاحيات حسابك فقط');
    }
  }
  if (perms.has('approve_accounts')) {
    tasks.push('مراجعة الوثائق القانونية واعتماد أو تجميد حسابات المستخدمين');
  }
  if (user.role !== 'admin') {
    if (perms.has('manage_finance_wallets')) {
      tasks.push('مطابقة الحوالات البنكية وإدارة التسويات والمحافظ المالية');
    }
    if (perms.has('manage_catalog')) {
      tasks.push('إدارة ومراقبة المتاجر والمنتجات والأقسام والمنشآت المعتمدة');
    }
    if (perms.has('manage_moderation')) {
      tasks.push('مراجعة البلاغات وحماية المحتوى وضبط الإعلانات المخالفة');
    }
    if (perms.has('manage_staff_rbac')) {
      tasks.push('إدارة حسابات الموظفين وتوزيع الصلاحيات للأدوار');
    }
    if (perms.has('manage_security')) {
      tasks.push('مراجعة سجل المراقبة الأمنية وحالات النزاع الحساسة');
    }
  }
  if (perms.has('medical_portal')) {
    if (user.role === 'pharmacy' || user.role === 'medical_wholesaler') {
      tasks.push('عرض منتجات الأدوية والمستلزمات وإدارة طلبات البيع والتوريد بالجملة (B2B)');
    } else {
      tasks.push('إدارة المنشأة الطبية والمواعيد والأطباء وطلبات التوريد الدوائي (B2B)');
    }
  }
  if (perms.has('doctor_portal')) {
    tasks.push('استقبال مواعيد المرضى وإجراء الاستشارات المرئية وإتمام المعاينة');
  }
  if (perms.has('driver_portal')) {
    tasks.push('استقبال وتنفيذ طلبات التوصيل المباشر وإدارة عهدة السائق');
  }
  if (perms.has('craftsman_portal')) {
    tasks.push('استلام طلبات الصيانة وتقديم عروض الأسعار المهنية');
  }
  if (perms.has('merchant_portal')) {
    tasks.push('إدارة المتجر والأصناف والأقسام واستقبال طلبات المشترين');
  }
  if (perms.has('business_erp') || hasBusinessAccess) {
    tasks.push('تشغيل نقطة البيع وإدارة المخزون والفواتير والتقارير');
  }
  if (perms.has('jobs_post')) {
    tasks.push('نشر إعلانات الوظائف الشاغرة واستقبال طلبات المتقدمين');
  }
  if (perms.has('view_storefront') && perms.has('place_orders')) {
    tasks.push('تصفح المتاجر وإتمام المشتريات وحجز الخدمات');
  }
  if (perms.has('healthcare_directory')) {
    tasks.push('البحث في دليل المستشفيات والعيادات وحجز المواعيد الطبية');
  }
  if (perms.has('jobs_board')) {
    tasks.push('تصفح بوابة الوظائف والتقديم المباشر على الفرص');
  }

  return tasks.length > 0 ? tasks : ROLE_CATALOG[user.role]?.tasksAr || [];
}

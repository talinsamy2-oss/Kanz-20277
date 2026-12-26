import type {
  PlatformSectionId,
  PlatformUser,
  UserRole,
} from '../types/platform';
import {
  ROLE_CATALOG,
  canUserAccessSection,
  getUserTaskSummary,
  resolveDefaultSectionForUser,
  userHasPermission,
} from './roleArchitecture';

export type GuideRoleId = 'guest' | UserRole;
export type GuideTabId = 'current' | 'role' | 'all';

export interface SectionGuideEntry {
  id: PlatformSectionId;
  titleAr: string;
  shortTitleAr: string;
  category: 'public_market' | 'my_workspace' | 'management';
  categoryLabelAr: string;
  summaryAr: string;
  quickStepsAr: [string, string, string];
  tipAr: string;
  relatedSections: PlatformSectionId[];
  recommendedRoles: GuideRoleId[];
  requiresAuth: boolean;
}

export interface RoleJourneyStep {
  id: string;
  titleAr: string;
  descriptionAr: string;
  targetSection: PlatformSectionId;
  ctaLabelAr: string;
}

export interface RoleGuidePlaybook {
  role: GuideRoleId;
  titleAr: string;
  subtitleAr: string;
  homeSection: PlatformSectionId;
  highlightsAr: string[];
  journeySteps: RoleJourneyStep[];
  checklistAr: string[];
}

export const GUIDE_ROLE_ORDER: readonly GuideRoleId[] = [
  'guest',
  'customer',
  'merchant',
  'driver',
  'craftsman',
  'hospital',
  'clinic',
  'pharmacy',
  'medical_wholesaler',
  'doctor',
  'staff',
  'admin',
];

export const GUIDE_ROLE_LABELS: Record<GuideRoleId, string> = {
  guest: 'زائر السوق',
  customer: ROLE_CATALOG.customer.labelAr,
  merchant: ROLE_CATALOG.merchant.labelAr,
  driver: ROLE_CATALOG.driver.labelAr,
  craftsman: ROLE_CATALOG.craftsman.labelAr,
  hospital: ROLE_CATALOG.hospital.labelAr,
  clinic: ROLE_CATALOG.clinic.labelAr,
  pharmacy: ROLE_CATALOG.pharmacy.labelAr,
  medical_wholesaler: ROLE_CATALOG.medical_wholesaler.labelAr,
  doctor: ROLE_CATALOG.doctor.labelAr,
  staff: ROLE_CATALOG.staff.labelAr,
  admin: ROLE_CATALOG.admin.labelAr,
};

export const SECTION_GUIDES: Record<PlatformSectionId, SectionGuideEntry> = {
  storefront: {
    id: 'storefront',
    titleAr: 'المتاجر والخدمات',
    shortTitleAr: 'المتاجر',
    category: 'public_market',
    categoryLabelAr: 'سوق عام',
    summaryAr: 'تصفح المتاجر المعتمدة والمنتجات والمهنيين، قارن الأسعار وأضف للسلة مع حماية الضمان.',
    quickStepsAr: [
      'اختر القسم أو ابحث باسم المنتج أو المتجر، ويمكنك استخدام الخريطة لمعرفة الأقرب إليك.',
      'افتح أي متجر أو منتج للاطلاع على التقييمات والصور والتفاصيل ثم أضفه إلى السلة.',
      'أكمل الطلب واختر المحافظة وطريقة الدفع ثم تابعه فوراً من قسم طلباتي.',
    ],
    tipAr: 'اضغط زر "3 في الصف" أو "4 في الصف" أو فعّل "الوضع الميسّر" أعلى الشاشة لتجربة تصفح أريح.',
    relatedSections: ['tracking', 'transport', 'haraj'],
    recommendedRoles: ['guest', 'customer', 'merchant', 'admin'],
    requiresAuth: false,
  },
  haraj: {
    id: 'haraj',
    titleAr: 'بيع وشراء (الحراج)',
    shortTitleAr: 'الحراج',
    category: 'public_market',
    categoryLabelAr: 'سوق عام',
    summaryAr: 'اعرض واشترِ السلع الجديدة والمستعملة بين الأفراد مع تواصل واضح وضمان مالي عند الحاجة.',
    quickStepsAr: [
      'تصفح الإعلانات حسب المحافظة أو التصنيف أو ابحث بالكلمة المفتاحية.',
      'اضغط على أي إعلان لمعاينة الصور والحالة والتواصل أو التفاوض مع البائع.',
      'لبيع غرضك، اضغط إضافة إعلان وأرفق صوراً واضحة وسعراً مناسباً.',
    ],
    tipAr: 'يمكنك حجز سيارة نقل مباشرة لشحن القطع الكبيرة من قسم النقل والتوصيل.',
    relatedSections: ['transport', 'storefront', 'real_estate'],
    recommendedRoles: ['guest', 'customer', 'driver', 'admin'],
    requiresAuth: false,
  },
  real_estate: {
    id: 'real_estate',
    titleAr: 'العقارات والإيجارات',
    shortTitleAr: 'العقارات',
    category: 'public_market',
    categoryLabelAr: 'سوق عام',
    summaryAr: 'استكشف الشقق والأراضي والفلل والمحلات للبيع أو الإيجار مع الموقع والمساحة.',
    quickStepsAr: [
      'فلتر العقارات حسب النوع (شقة، أرض، فيلا، محل) أو المحافظة والمديرية.',
      'افتح تفاصيل العقار لمراجعة المساحة والمواصفات والصور ومعاينة الموقع.',
      'تواصل مباشرة أو انشر عقارك في دقائق ليظهر لجميع الباحثين.',
    ],
    tipAr: 'عند استئجار أو شراء عقار، استخدم قسم النقل والتوصيل لتقدير تكلفة نقل الأثاث فوراً.',
    relatedSections: ['transport', 'haraj', 'jobs'],
    recommendedRoles: ['guest', 'customer', 'driver', 'admin'],
    requiresAuth: false,
  },
  healthcare: {
    id: 'healthcare',
    titleAr: 'المستشفيات والعيادات',
    shortTitleAr: 'الصحة',
    category: 'public_market',
    categoryLabelAr: 'سوق عام',
    summaryAr: 'ابحث عن المستشفيات والعيادات والصيدليات القريبة، احجز موعدك أو اطلب استشارة عن بعد.',
    quickStepsAr: [
      'ابحث باسم المنشأة أو التخصص أو المحافظة للعثور على الجهة الطبية المناسبة.',
      'اختر حجز حضورياً أو استشارة عن بعد، وحدد الطبيب والموعد المناسب.',
      'أرفق التقارير أو الصور للطبيب وتابع المحادثة ورابط الاتصال المباشر عند الموعد.',
    ],
    tipAr: 'الرسوم تُعرض بوضوح قبل تأكيد الحجز، وتصلك تفاصيل الموعد ضمن قائمة طلباتي.',
    relatedSections: ['doctor', 'medical', 'tracking'],
    recommendedRoles: ['guest', 'customer', 'doctor', 'hospital', 'clinic'],
    requiresAuth: false,
  },
  jobs: {
    id: 'jobs',
    titleAr: 'بوابة الوظائف',
    shortTitleAr: 'الوظائف',
    category: 'public_market',
    categoryLabelAr: 'سوق عام',
    summaryAr: 'تصفح الفرص الوظيفية المتاحة في المتاجر والشركات والمنشآت الطبية وقدّم مباشرة.',
    quickStepsAr: [
      'ابحث بالمسـمى الوظيفي أو المحافظة أو نوع الدوام المناسب لك.',
      'اقرأ المتطلبات والراتب المعروض وجهة التوظيف بعناية قبل التقديم.',
      'أرسل طلبك ومعلومات التواصل، وإذا كنت صاحب عمل انشر شاغراً جديداً.',
    ],
    tipAr: 'المنشآت الطبية والتجار والمشرفون يمكنهم نشر الوظائف وإدارة المتقدمين من نفس البوابة.',
    relatedSections: ['storefront', 'healthcare', 'merchant'],
    recommendedRoles: ['guest', 'customer', 'merchant', 'hospital', 'clinic', 'admin'],
    requiresAuth: false,
  },
  transport: {
    id: 'transport',
    titleAr: 'النقل والتوصيل المباشر',
    shortTitleAr: 'النقل',
    category: 'public_market',
    categoryLabelAr: 'خدمة عامة',
    summaryAr: 'اطلب شحن طرد أو بضاعة أو نقل أثاث بين الأحياء والمحافظات بتسعيرة واضحة.',
    quickStepsAr: [
      'حدد موقع الاستلام وموقع التسليم ونوع المركبة المناسبة للشحنة.',
      'راجع السعر التقديري وأرسل الطلب لاستقبال الكباتن المتاحين.',
      'تابع حالة الشحنة ومسار السائق وتواصل معه مباشرة من طلباتي.',
    ],
    tipAr: 'كل رحلة نقل مرتبطة مباشرة بسجل طلباتك لتسهيل المتابعة والتأكيد عند الوصول.',
    relatedSections: ['tracking', 'driver', 'haraj'],
    recommendedRoles: ['customer', 'driver', 'merchant', 'admin'],
    requiresAuth: true,
  },
  tracking: {
    id: 'tracking',
    titleAr: 'طلباتي وتتبع الشحنات',
    shortTitleAr: 'طلباتي',
    category: 'my_workspace',
    categoryLabelAr: 'مساحتي',
    summaryAr: 'مركز واحد لمتابعة كل مشترياتك وطلبات النقل والمحادثات وتأكيد الاستلام.',
    quickStepsAr: [
      'استعرض الطلبات الحالية والمكتملة مع فلترة سريعة حسب الحالة.',
      'افتح أي طلب لرؤية تفاصيل الفاتورة والدفع والمحادثة مع المتجر أو الكابتن.',
      'اضغط تأكيد الاستلام فور وصول طلبك لإغلاق الضمان المالي وتقييم الخدمة.',
    ],
    tipAr: 'احتفظ برقم الطلب وملاحظات الدردشة داخل النظام لأنها تحفظ حقوقك في الضمان المالي.',
    relatedSections: ['storefront', 'transport', 'healthcare'],
    recommendedRoles: ['customer', 'merchant', 'driver', 'admin'],
    requiresAuth: true,
  },
  merchant: {
    id: 'merchant',
    titleAr: 'بوابة التاجر وكنز أعمال (ERP)',
    shortTitleAr: 'التاجر والأعمال',
    category: 'my_workspace',
    categoryLabelAr: 'بوابة عمل',
    summaryAr: 'أدر متجرك وأصنافك وطلباتك مع نظام كنز أعمال ونقطة البيع والمحاسبة المتكاملة في واجهة واحدة.',
    quickStepsAr: [
      'حدّث بيانات المتجر وأقسامه وحالة الفتح والإغلاق وأضف منتجاتك مع صور وأسعار محدثة.',
      'راجع الطلبات الواردة، أكّد التجهيز، وتابع المخزون وطلبات التخزين من التبويب الموحد.',
      'افتح تبويب «كنز أعمال والنظام المحاسبي» لتشغيل نقطة البيع والفواتير والسندات والتقارير.',
    ],
    tipAr: 'نظام كنز أعمال والمحاسبة مدمج بالكامل داخل بوابة التاجر لمزامنة المبيعات والمخزون لحظياً.',
    relatedSections: ['tracking', 'storefront'],
    recommendedRoles: ['merchant', 'staff', 'admin'],
    requiresAuth: true,
  },
  business: {
    id: 'business',
    titleAr: 'إدارة الأعمال والمحاسبة (ERP)',
    shortTitleAr: 'الأعمال',
    category: 'my_workspace',
    categoryLabelAr: 'بوابة عمل',
    summaryAr: 'نظام متكامل لنقطة البيع السريعة، الجرد، الفواتير، الموردين، العروض والتقارير المالية.',
    quickStepsAr: [
      'استخدم نقطة البيع (POS) لتسجيل المبيعات السريعة وإصدار الفواتير الفورية.',
      'راقب المخزون وأجرِ الجرد الدوري وسجّل السندات والمصروفات بانتظام.',
      'صدّر التقارير المالية وتابع طلبات الجملة والعروض الترويجية من نفس اللوحة.',
    ],
    tipAr: 'العمليات المسجّلة أثناء ضعف الاتصال تُحفظ محلياً وتُزامَن تلقائياً فور عودة الإنترنت.',
    relatedSections: ['merchant', 'tracking', 'jobs'],
    recommendedRoles: ['merchant', 'staff', 'admin'],
    requiresAuth: true,
  },
  craftsman: {
    id: 'craftsman',
    titleAr: 'بوابة أصحاب المهن والفنيين',
    shortTitleAr: 'مهنتي',
    category: 'my_workspace',
    categoryLabelAr: 'بوابة عمل',
    summaryAr: 'استقبل طلبات الصيانة وعروض الأسعار، نظّم جدول أعمالك وتواصل مع العملاء.',
    quickStepsAr: [
      'أكمل ملفك المهني بتحديد التخصص والمديريات التي تغطيها وصور أعمالك.',
      'راجع طلبات الصيانة الواردة وقدّم عرض سعر واضح يشمل الوقت والتكلفة.',
      'حدّث حالة العمل حتى الإنجاز وتأكيد الاستلام من العميل.',
    ],
    tipAr: 'الرد السريع على عروض الأسعار يزيد فرص قبول طلباتك وتحسين تقييمك في السوق.',
    relatedSections: ['storefront', 'tracking', 'transport'],
    recommendedRoles: ['craftsman', 'admin'],
    requiresAuth: true,
  },
  driver: {
    id: 'driver',
    titleAr: 'بوابة الكابتن وطلبات التوصيل',
    shortTitleAr: 'التوصيل',
    category: 'my_workspace',
    categoryLabelAr: 'بوابة عمل',
    summaryAr: 'استعرض طلبات التوصيل والشحن القريبة، اقبل الرحلات وتابع أرباحك ومحفظتك.',
    quickStepsAr: [
      'تحقق من الطلبات المتاحة حسب منطقتك ونوع المركبة والأجرة المعروضة.',
      'اقبل الطلب وتواصل مع المرسل والمستلم لتأكيد نقطة الاستلام الدقيقة.',
      'حدّث حالة الرحلة خطوة بخطوة حتى التسليم لإيداع الأجرة في محفظتك.',
    ],
    tipAr: 'الاطلاع على قسم النقل المباشر يتيح لك متابعة طلبات الشحن الكبيرة بين المحافظات.',
    relatedSections: ['transport', 'tracking', 'haraj'],
    recommendedRoles: ['driver', 'admin'],
    requiresAuth: true,
  },
  medical: {
    id: 'medical',
    titleAr: 'بوابة المنشأة الطبية',
    shortTitleAr: 'المنشأة الطبية',
    category: 'my_workspace',
    categoryLabelAr: 'قطاع طبي',
    summaryAr: 'إدارة المستشفى أو العيادة أو الصيدلية، المواعيد، الأطباء ورسوم الاستشارات عن بعد.',
    quickStepsAr: [
      'حدّث بيانات المنشأة والتخصصات وأوقات الدوام والاشتراك الطبي.',
      'أضف الأطباء والمستشارين بصلاحية دخول مستقلة وحدّد رسوم الاستشارة عن بعد.',
      'تابع حجوزات المرضى أو طلبات الجملة الدوائية وأدر الشواغر الطبية.',
    ],
    tipAr: 'بعد إضافة الطبيب من هذه البوابة، يمكنه الدخول مباشرة عبر بوابة الطبيب للتواصل مع المرضى.',
    relatedSections: ['doctor', 'healthcare', 'jobs'],
    recommendedRoles: ['hospital', 'clinic', 'pharmacy', 'medical_wholesaler', 'admin'],
    requiresAuth: true,
  },
  doctor: {
    id: 'doctor',
    titleAr: 'بوابة الطبيب والاستشارات',
    shortTitleAr: 'الطبيب',
    category: 'my_workspace',
    categoryLabelAr: 'قطاع طبي',
    summaryAr: 'استقبل مواعيد الاستشارات عن بعد، راجع ملفات وصور المرضى وابدأ مكالمات الفيديو المباشرة.',
    quickStepsAr: [
      'افتح قائمة مواعيدك واستعرض حالة كل استشارة وبيانات المريض.',
      'اضغط على المحادثة لمراجعة الصور والملفات المرفقة وإرسال الردود والإرشادات.',
      'ابدأ نافذة الاتصال المباشر عند حلول الموعد ثم أغلق الاستشارة كمكتملة.',
    ],
    tipAr: 'إتمام الاستشارة بشكل منظم داخل البوابة يحفظ سجل المحادثة والتوصيات للمريض والمنشأة.',
    relatedSections: ['healthcare', 'medical', 'tracking'],
    recommendedRoles: ['doctor', 'hospital', 'clinic', 'admin'],
    requiresAuth: true,
  },
  admin: {
    id: 'admin',
    titleAr: 'لوحة التحكم الإدارية',
    shortTitleAr: 'الإدارة',
    category: 'management',
    categoryLabelAr: 'إدارة عليا',
    summaryAr: 'الإشراف الكامل على الحسابات والصلاحيات والضمان المالي والمحتوى والمنشآت والتقارير.',
    quickStepsAr: [
      'ابدأ بملخص العمليات والمهام العاجلة لمراجعة الحسابات المعلّقة والنزاعات.',
      'استخدم التبويبات للوصول إلى المالية والرقابة والمنشآت الطبية وإعدادات المحتوى.',
      'اضبط صلاحيات الموظفين والأدوار وراجع تقارير المبيعات والمطابقة الدورية.',
    ],
    tipAr: 'يتم تحميل كل تبويب إداري عند فتحه فقط للحفاظ على سرعة واستقرار لوحة التحكم.',
    relatedSections: ['medical', 'business', 'storefront'],
    recommendedRoles: ['admin', 'staff'],
    requiresAuth: true,
  },
};

export const ROLE_GUIDE_PLAYBOOKS: Record<GuideRoleId, RoleGuidePlaybook> = {
  guest: {
    role: 'guest',
    titleAr: 'دليل الزائر لتصفح كنز اليمن',
    subtitleAr: 'استكشف كل أقسام السوق مجاناً قبل إنشاء حسابك.',
    homeSection: 'storefront',
    highlightsAr: [
      'تصفح المتاجر والحراج والعقارات والمستشفيات والوظائف مباشرة بدون تسجيل.',
      'استخدم البحث والخريطة لعرض الأقرب إليك في محافظتك.',
      'سجّل دخولك عندما تريد الطلب أو الحجز أو نشر إعلان أو فتح بوابة عمل.',
    ],
    journeySteps: [
      {
        id: 'g-storefront',
        titleAr: 'اكتشف المتاجر والمنتجات',
        descriptionAr: 'تصفّح الأقسام الرئيسية والعروض اليومية وقارن الأسعار بسهولة.',
        targetSection: 'storefront',
        ctaLabelAr: 'افتح المتاجر',
      },
      {
        id: 'g-haraj',
        titleAr: 'تفقّد سوق بيع وشراء',
        descriptionAr: 'سلع جديدة ومستعملة من الأفراد في جميع المحافظات.',
        targetSection: 'haraj',
        ctaLabelAr: 'افتح الحراج',
      },
      {
        id: 'g-realestate',
        titleAr: 'استعرض العقارات',
        descriptionAr: 'شقق وأراضٍ ومحلات للبيع أو الإيجار بمعلومات واضحة.',
        targetSection: 'real_estate',
        ctaLabelAr: 'افتح العقارات',
      },
      {
        id: 'g-healthcare',
        titleAr: 'المستشفيات والاستشارات',
        descriptionAr: 'ابحث عن المنشآت الطبية أو احجز استشارة عن بعد.',
        targetSection: 'healthcare',
        ctaLabelAr: 'افتح الصحة',
      },
      {
        id: 'g-jobs',
        titleAr: 'تصفّح الوظائف المتاحة',
        descriptionAr: 'اكتشف الشواغر الحديثة وقدّم عليها بعد تسجيل الدخول.',
        targetSection: 'jobs',
        ctaLabelAr: 'افتح الوظائف',
      },
    ],
    checklistAr: [
      'جرب البحث باسم منتج أو محافظة',
      'افتح خريطة الأقرب إليك',
      'استكشف قسم الحراج أو العقارات',
      'تعرّف على الاستشارات الطبية عن بعد',
    ],
  },
  customer: {
    role: 'customer',
    titleAr: 'دليل العميل والمشتري',
    subtitleAr: 'من التسوق والحجز الطبي حتى تتبع الطلبات وتأكيد الاستلام.',
    homeSection: 'storefront',
    highlightsAr: [
      'اشترِ من المتاجر المعتمدة وتابع كل طلباتك في مكان واحد.',
      'اطلب النقل المباشر أو تفاوض في الحراج والعقارات.',
      'احجز موعدك الطبي أو استشارتك عن بعد وأرفق ملفاتك للطبيب.',
    ],
    journeySteps: [
      {
        id: 'c-shop',
        titleAr: 'التسوّق من المتاجر',
        descriptionAr: 'اختر المنتجات وأضفها للسلة وأتمم الطلب بأمان.',
        targetSection: 'storefront',
        ctaLabelAr: 'المتاجر والخدمات',
      },
      {
        id: 'c-track',
        titleAr: 'متابعة الطلبات والدردشة',
        descriptionAr: 'راقب حالة طلباتك وأكّد الاستلام لإغلاق الضمان.',
        targetSection: 'tracking',
        ctaLabelAr: 'طلباتي',
      },
      {
        id: 'c-transport',
        titleAr: 'طلب نقل أو شحن',
        descriptionAr: 'اشحن طردك أو أثاثك لأي منطقة بتسعيرة واضحة.',
        targetSection: 'transport',
        ctaLabelAr: 'النقل والتوصيل',
      },
      {
        id: 'c-health',
        titleAr: 'الحجز والاستشارة الطبية',
        descriptionAr: 'اختر العيادة أو الطبيب وتواصل بالرسائل أو الفيديو.',
        targetSection: 'healthcare',
        ctaLabelAr: 'الصحة',
      },
    ],
    checklistAr: [
      'أضف عنوانك ومحافظتك الافتراضية',
      'تفقّد شاشة طلباتي لتتبع الشحنات',
      'جرّب الوضع الميسّر إن أردت واجهة أبسط',
    ],
  },
  merchant: {
    role: 'merchant',
    titleAr: 'دليل التاجر وصاحب المتجر',
    subtitleAr: 'اربط إدارة متجرك مع نقطة البيع والجرد والفواتير والتقارير.',
    homeSection: 'merchant',
    highlightsAr: [
      'اعرض منتجاتك مع صور محدثة وتصنيفات واضحة.',
      'نفّذ المبيعات السريعة وأصدر الفواتير من نظام إدارة الأعمال.',
      'تابع الطلبات الواردة وطلبات الشحن والتوظيف من حساب واحد.',
    ],
    journeySteps: [
      {
        id: 'm-portal',
        titleAr: 'تجهيز المتجر والمنتجات',
        descriptionAr: 'أضف الأصناف واضبط الأسعار وحالة التوفر.',
        targetSection: 'merchant',
        ctaLabelAr: 'بوابة متجري',
      },
      {
        id: 'm-erp',
        titleAr: 'نقطة البيع والجرد والمحاسبة',
        descriptionAr: 'سجّل المبيعات اليومية وراقب المخزون والتقارير المالية.',
        targetSection: 'business',
        ctaLabelAr: 'إدارة الأعمال',
      },
      {
        id: 'm-orders',
        titleAr: 'تجهيز الطلبات والتسليم',
        descriptionAr: 'تواصل مع العميل والكابتن حتى تأكيد الاستلام.',
        targetSection: 'tracking',
        ctaLabelAr: 'الطلبات',
      },
      {
        id: 'm-jobs',
        titleAr: 'نشر وظائف لمتجرك',
        descriptionAr: 'استقطب موظفي مبيعات أو توصيل عبر بوابة الوظائف.',
        targetSection: 'jobs',
        ctaLabelAr: 'الوظائف',
      },
    ],
    checklistAr: [
      'حدّث ساعات العمل وشعار المتجر',
      'أضف صور واضحة لأكثر 5 منتجات مبيعاً',
      'افتح إدارة الأعمال وتفقّد المخزون',
    ],
  },
  driver: {
    role: 'driver',
    titleAr: 'دليل الكابتن والسائق',
    subtitleAr: 'إدارة رحلات التوصيل والشحن المباشر وأرباح المحفظة.',
    homeSection: 'driver',
    highlightsAr: [
      'اقبل طلبات التوصيل القريبة من منطقتك ونوع مركبتك.',
      'حدّث مراحل الاستلام والتسليم لتسوية الأجرة فوراً.',
      'استعرض طلبات النقل والشحن المباشر بين المحافظات.',
    ],
    journeySteps: [
      {
        id: 'd-portal',
        titleAr: 'قبول طلبات التوصيل',
        descriptionAr: 'شاهد الطلبات الجاهزة وتفاصيل الأجرة والمسافة.',
        targetSection: 'driver',
        ctaLabelAr: 'بوابة الكابتن',
      },
      {
        id: 'd-transport',
        titleAr: 'طلبات النقل المباشر',
        descriptionAr: 'شحنات البضائع والأثاث المباشرة بين المناطق.',
        targetSection: 'transport',
        ctaLabelAr: 'النقل المباشر',
      },
      {
        id: 'd-track',
        titleAr: 'التواصل والمتابعة',
        descriptionAr: 'نسّق مع العميل والمتجر لحظة بلحظة.',
        targetSection: 'tracking',
        ctaLabelAr: 'طلباتي',
      },
    ],
    checklistAr: [
      'تأكد من بيانات المركبة والمحافظة',
      'راجع رصيد محفظتك بعد كل توصيلة',
      'فعّل الإشعارات لاستقبال الطلبات فوراً',
    ],
  },
  craftsman: {
    role: 'craftsman',
    titleAr: 'دليل صاحب المهنة والفني',
    subtitleAr: 'استقبل طلبات الصيانة وقدّم عروض الأسعار ونمّ سمعتك المهنية.',
    homeSection: 'craftsman',
    highlightsAr: [
      'عرّف العملاء بتخصصك ومناطق خدمتك وأعمالك السابقة.',
      'استلم الطلبات وقدّم تسعيرة ومدة تنفيذ واضحة.',
      'أكمل المهمة وتأكد من توثيق الاستلام والتقييم.',
    ],
    journeySteps: [
      {
        id: 'cr-portal',
        titleAr: 'إدارة طلبات المهنة',
        descriptionAr: 'راجع عروض الأسعار والطلبات الجديدة في تخصصك.',
        targetSection: 'craftsman',
        ctaLabelAr: 'إدارة مهنتي',
      },
      {
        id: 'cr-store',
        titleAr: 'الظهور في السوق',
        descriptionAr: 'شاهد كيف يظهر ملفك للعملاء داخل السوق.',
        targetSection: 'storefront',
        ctaLabelAr: 'المتاجر والخدمات',
      },
      {
        id: 'cr-track',
        titleAr: 'متابعة المهام الحالية',
        descriptionAr: 'تواصل مع العميل حتى إغلاق الطلب.',
        targetSection: 'tracking',
        ctaLabelAr: 'طلباتي',
      },
    ],
    checklistAr: [
      'أكمل وصف التخصص والمديريات المغطاة',
      'أرفق صوراً لأبرز أعمالك المنفذة',
      'رد على طلبات التسعير في أسرع وقت',
    ],
  },
  hospital: {
    role: 'hospital',
    titleAr: 'دليل المستشفى',
    subtitleAr: 'إدارة الأقسام والأطباء والاستشارات عن بعد والمواعيد والوظائف.',
    homeSection: 'medical',
    highlightsAr: [
      'أضف الأطباء والمستشارين بصلاحية دخول مخصصة لبوابة الطبيب.',
      'حدّد رسوم الاستشارة عن بعد وأدر حجوزات المرضى.',
      'تابع ظهور منشأتك في الدليل الطبي وانشر الوظائف الصحية.',
    ],
    journeySteps: [
      {
        id: 'h-medical',
        titleAr: 'إدارة المستشفى والأطباء',
        descriptionAr: 'حدّث بيانات المنشأة وأضف حسابات الأطباء ورسوم الاستشارة.',
        targetSection: 'medical',
        ctaLabelAr: 'بوابة المنشأة',
      },
      {
        id: 'h-doctor',
        titleAr: 'معاينة بوابة الاستشارات',
        descriptionAr: 'استعرض سير المحادثات وملفات المرضى واتصالات الفيديو.',
        targetSection: 'doctor',
        ctaLabelAr: 'بوابة الطبيب',
      },
      {
        id: 'h-dir',
        titleAr: 'الدليل الطبي العام',
        descriptionAr: 'شاهد بطاقة المستشفى كما يراها المرضى.',
        targetSection: 'healthcare',
        ctaLabelAr: 'الدليل الطبي',
      },
      {
        id: 'h-jobs',
        titleAr: 'استقطاب الكوادر الطبية',
        descriptionAr: 'انشر شواغر الأطباء والتمريض والإدارة.',
        targetSection: 'jobs',
        ctaLabelAr: 'الوظائف',
      },
    ],
    checklistAr: [
      'راجع ساعات العمل وأرقام الطوارئ',
      'أضف رسوم الاستشارات عن بعد',
      'أنشئ حساب طبيب وتأكد من تفعيله',
    ],
  },
  clinic: {
    role: 'clinic',
    titleAr: 'دليل العيادة الطبية',
    subtitleAr: 'تنظيم مواعيد المرضى والاستشارات عن بعد وإدارة الأطباء.',
    homeSection: 'medical',
    highlightsAr: [
      'استقبل حجوزات الحضور والاستشارات المرئية من الدليل الطبي.',
      'أدر حسابات الأطباء وحدد الرسوم لكل استشارة.',
      'حدّث التخصصات والموقع لسهولة وصول المرضى.',
    ],
    journeySteps: [
      {
        id: 'cl-medical',
        titleAr: 'إدارة العيادة والأطباء',
        descriptionAr: 'اضبط المواعيد والرسوم وحسابات المستشارين.',
        targetSection: 'medical',
        ctaLabelAr: 'بوابة العيادة',
      },
      {
        id: 'cl-doctor',
        titleAr: 'متابعة الاستشارات عن بعد',
        descriptionAr: 'راجع الردود ومرفقات المرضى وحالة الجلسات.',
        targetSection: 'doctor',
        ctaLabelAr: 'بوابة الطبيب',
      },
      {
        id: 'cl-dir',
        titleAr: 'الظهور في الدليل الطبي',
        descriptionAr: 'تأكد من وضوح بيانات العيادة للمرضى.',
        targetSection: 'healthcare',
        ctaLabelAr: 'الدليل الطبي',
      },
    ],
    checklistAr: [
      'حدد التخصصات الدقيقة للعيادة',
      'أضف رابط الموقع الجغرافي الصحيح',
      'اضبط تسعيرة الاستشارة عن بعد',
    ],
  },
  pharmacy: {
    role: 'pharmacy',
    titleAr: 'دليل الصيدلية والبيع المباشر',
    subtitleAr: 'عرض المنتجات والأدوية والبيع عبر المتجر وطلب التوريد بالجملة (بدون حجز أو معاينة).',
    homeSection: 'medical',
    highlightsAr: [
      'أضف الأدوية والمستحضرات والأسعار في متجر الصيدلية لعرضها للعملاء في السوق.',
      'أدر نقطة البيع والمخزون والفواتير اليومية عبر بوابة الأعمال (ERP).',
      'أرسل طلبات التوريد بالجملة (B2B) مباشرة إلى تجار الجملة المعتمدين.',
    ],
    journeySteps: [
      {
        id: 'ph-merchant',
        titleAr: 'إدارة منتجات الصيدلية والبيع',
        descriptionAr: 'أضف الأدوية والمستحضرات وتابع طلبات الشراء الواردة.',
        targetSection: 'merchant',
        ctaLabelAr: 'متجر الصيدلية',
      },
      {
        id: 'ph-business',
        titleAr: 'المخزون والفواتير (ERP)',
        descriptionAr: 'شغّل نقطة البيع السريعة وراقب الجرد وتواريخ الصلاحية والتقارير.',
        targetSection: 'business',
        ctaLabelAr: 'إدارة الأعمال',
      },
      {
        id: 'ph-medical',
        titleAr: 'طلبات التوريد بالجملة',
        descriptionAr: 'اطلب احتياجات الصيدلية من تجار الجملة المعتمدين وتابع التسعير.',
        targetSection: 'medical',
        ctaLabelAr: 'بوابة التوريد',
      },
      {
        id: 'ph-jobs',
        titleAr: 'توظيف الصيادلة',
        descriptionAr: 'انشر شواغر الصيدلية بسهولة.',
        targetSection: 'jobs',
        ctaLabelAr: 'الوظائف',
      },
    ],
    checklistAr: [
      'أضف أبرز المنتجات والمستحضرات مع الأسعار والصور',
      'راجع المخزون ونقطة البيع في بوابة الأعمال',
      'أرسل طلبات التوريد لتجار الجملة عند انخفاض الكميات',
    ],
  },
  medical_wholesaler: {
    role: 'medical_wholesaler',
    titleAr: 'دليل مورد الجملة الدوائية',
    subtitleAr: 'عرض كتالوج الجملة والبيع والتوريد للمستشفيات والصيدليات (بدون حجز أو معاينة).',
    homeSection: 'medical',
    highlightsAr: [
      'اعرض منتجات الجملة والمستلزمات الطبية في كتالوج المتجر.',
      'استلم وسعّر طلبات توريد المستشفيات والعيادات والصيدليات في بوابة موحدة.',
      'أدر المخزون والفواتير والتوزيع عبر بوابة الأعمال والنقل المباشر.',
    ],
    journeySteps: [
      {
        id: 'mw-merchant',
        titleAr: 'إدارة كتالوج الجملة',
        descriptionAr: 'اعرض الأصناف الدوائية والمستلزمات بأسعار الجملة للعملاء.',
        targetSection: 'merchant',
        ctaLabelAr: 'كتالوج الجملة',
      },
      {
        id: 'mw-business',
        titleAr: 'المخزون وفواتير الجملة (ERP)',
        descriptionAr: 'نظّم الكميات والمبيعات والتقارير المالية للمستودع.',
        targetSection: 'business',
        ctaLabelAr: 'إدارة الأعمال',
      },
      {
        id: 'mw-medical',
        titleAr: 'طلبات التوريد الواردة (B2B)',
        descriptionAr: 'سعّر الطلبات المعتمدة وجهّزها للشحن للمستشفيات والصيدليات.',
        targetSection: 'medical',
        ctaLabelAr: 'بوابة الجملة',
      },
      {
        id: 'mw-transport',
        titleAr: 'تنسيق الشحن والتوزيع',
        descriptionAr: 'احجز مركبة نقل للشحنات الطبية بين المحافظات.',
        targetSection: 'transport',
        ctaLabelAr: 'النقل المباشر',
      },
    ],
    checklistAr: [
      'أضف كتالوج الأصناف والأسعار في المتجر',
      'حدّث الوثائق الرسمية والتصنيف',
      'راجع طلبات التوريد الواردة وسعّرها بسرعة',
    ],
  },
  doctor: {
    role: 'doctor',
    titleAr: 'دليل الطبيب والمستشار',
    subtitleAr: 'إتمام المعاينة والاستشارات عن بعد والتواصل بالملفات والفيديو.',
    homeSection: 'doctor',
    highlightsAr: [
      'شاهد كل المواعيد والاستشارات المسندة إليك مباشرة عند الدخول.',
      'استعرض صور الفحوصات والتقارير التي يرسلها المريض.',
      'ابدأ اتصال الفيديو المباشر واختم الاستشارة بتوصيات واضحة.',
    ],
    journeySteps: [
      {
        id: 'doc-portal',
        titleAr: 'قائمة المواعيد والاستشارات',
        descriptionAr: 'اختر موعد المريض لفتح المحادثة والمرفقات ومكالمة الفيديو.',
        targetSection: 'doctor',
        ctaLabelAr: 'بوابة الطبيب',
      },
      {
        id: 'doc-dir',
        titleAr: 'الدليل الطبي العام',
        descriptionAr: 'استعرض صفحة المنشأة الطبية التي تعمل معها.',
        targetSection: 'healthcare',
        ctaLabelAr: 'الدليل الطبي',
      },
    ],
    checklistAr: [
      'افتح تبويب الاستشارات للتحقق من المواعيد الجديدة',
      'راجع مرفقات المريض قبل بدء الاتصال المرئي',
      'حدّث حالة الموعد بعد إتمام الاستشارة',
    ],
  },
  staff: {
    role: 'staff',
    titleAr: 'دليل فريق العمليات والموظفين',
    subtitleAr: 'متابعة المهام المسندة إليك حسب صلاحياتك الوظيفية.',
    homeSection: 'admin',
    highlightsAr: [
      'تركز لوحة التحكم على التبويبات المسموح لك بها فقط لتقليل التشتت.',
      'عالج الطلبات والبلاغات والموافقات المسندة لدورك بسرعة.',
      'استخدم الروابط السريعة للانتقال بين الأقسام الميدانية.',
    ],
    journeySteps: [
      {
        id: 'st-admin',
        titleAr: 'لوحة العمليات',
        descriptionAr: 'نفّذ المهام اليومية حسب صلاحيات حسابك.',
        targetSection: 'admin',
        ctaLabelAr: 'لوحة التحكم',
      },
      {
        id: 'st-store',
        titleAr: 'مراجعة المتاجر والمنتجات',
        descriptionAr: 'اطلع على تجربة المستخدم المباشرة في السوق.',
        targetSection: 'storefront',
        ctaLabelAr: 'المتاجر',
      },
      {
        id: 'st-track',
        titleAr: 'متابعة الطلبات',
        descriptionAr: 'ساند العملاء والتجار في الحالات المفتوحة.',
        targetSection: 'tracking',
        ctaLabelAr: 'الطلبات',
      },
    ],
    checklistAr: [
      'راجع التبويبات المفعّلة في صلاحياتك',
      'تحقق من المهام العاجلة في بداية الوردية',
    ],
  },
  admin: {
    role: 'admin',
    titleAr: 'دليل مدير المنصة',
    subtitleAr: 'تحكم مركزي بجميع الأقسام، الصلاحيات، المالية، والقطاع الطبي.',
    homeSection: 'admin',
    highlightsAr: [
      'راجع الحسابات المعلّقة، الضمان المالي، النزاعات وبلاغات المحتوى.',
      'اربط جميع الأقسام من لوحة التحكم: المتاجر، الأعمال، الطبي، والوظائف.',
      'كل تبويب ثقيل يُحمَّل عند الطلب للحفاظ على سرعة الأداء.',
    ],
    journeySteps: [
      {
        id: 'ad-admin',
        titleAr: 'مركز القيادة والإدارة',
        descriptionAr: 'نظرة شاملة على الحسابات والمالية والرقابة والمحتوى.',
        targetSection: 'admin',
        ctaLabelAr: 'لوحة التحكم',
      },
      {
        id: 'ad-biz',
        titleAr: 'نظام إدارة الأعمال',
        descriptionAr: 'اختبر تجربة نقطة البيع والمخزون والفواتير للتجار.',
        targetSection: 'business',
        ctaLabelAr: 'إدارة الأعمال',
      },
      {
        id: 'ad-med',
        titleAr: 'إدارة القطاع الطبي',
        descriptionAr: 'راقب المنشآت الطبية والأطباء والاستشارات عن بعد.',
        targetSection: 'medical',
        ctaLabelAr: 'المنشآت الطبية',
      },
      {
        id: 'ad-store',
        titleAr: 'معاينة واجهة السوق',
        descriptionAr: 'راجع تجربة المتسوق والتنقل الفعلي في المتاجر.',
        targetSection: 'storefront',
        ctaLabelAr: 'السوق العام',
      },
    ],
    checklistAr: [
      'راجع الحسابات والوثائق المعلّقة',
      'تحقق من تسويات الضمان المالي',
      'افحص بلاغات المحتوى والرقابة',
      'حدّث إعلانات ومحتوى الواجهة الرئيسية',
    ],
  },
};

export const ALL_SECTION_ORDER: readonly PlatformSectionId[] = [
  'storefront',
  'haraj',
  'real_estate',
  'healthcare',
  'jobs',
  'transport',
  'tracking',
  'merchant',
  'business',
  'craftsman',
  'driver',
  'medical',
  'doctor',
  'admin',
];

export function canInspectOtherGuideRoles(
  user: PlatformUser | null | undefined
): boolean {
  return Boolean(user && user.accountStatus === 'active' && user.role === 'admin');
}

export function resolveEffectiveGuideRole(
  user: PlatformUser | null | undefined
): GuideRoleId {
  if (!user) return 'guest';
  return user.role in ROLE_GUIDE_PLAYBOOKS ? user.role : 'customer';
}

export function getSectionGuide(section: PlatformSectionId): SectionGuideEntry {
  return SECTION_GUIDES[section] || SECTION_GUIDES.storefront;
}

export function isSectionAccessibleInGuide(
  section: PlatformSectionId,
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): boolean {
  if (!user) {
    return !SECTION_GUIDES[section].requiresAuth;
  }
  return canUserAccessSection(user, section, hasBusinessAccess);
}

export function resolveSectionGuideForUser(
  section: PlatformSectionId,
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): SectionGuideEntry {
  const effectiveRole = resolveEffectiveGuideRole(user);
  const safeSection = isSectionAccessibleInGuide(section, user, hasBusinessAccess)
    ? section
    : getRoleHomeSection(effectiveRole, user, hasBusinessAccess);
  const base = getSectionGuide(safeSection);
  const accessibleRelated = base.relatedSections.filter((rel) =>
    isSectionAccessibleInGuide(rel, user, hasBusinessAccess)
  );

  if (!user) {
    if (safeSection === 'jobs') {
      return {
        ...base,
        quickStepsAr: [
          base.quickStepsAr[0],
          base.quickStepsAr[1],
          'سجّل دخولك لإرسال طلب التوظيف ومرفقاتك ومتابعة الردود.',
        ],
        tipAr: 'يمكنك تصفح الشواغر المتاحة والمرتبات بحرية قبل تسجيل الدخول.',
        relatedSections: accessibleRelated,
      };
    }
    return {
      ...base,
      relatedSections: accessibleRelated,
    };
  }

  if (safeSection === 'jobs' && !userHasPermission(user, 'jobs_post')) {
    return {
      ...base,
      summaryAr:
        'تصفح الفرص الوظيفية المتاحة في المتاجر والشركات والمنشآت الطبية وقدّم عليها مباشرة.',
      quickStepsAr: [
        base.quickStepsAr[0],
        base.quickStepsAr[1],
        'أرسل طلبك ومعلومات التواصل وتابع حالة التقديم من نفس البوابة.',
      ],
      tipAr: 'اقرأ شروط الوظيفة وموقع العمل بعناية لتسهيل قبول طلبك من الجهة المعلنة.',
      relatedSections: accessibleRelated,
    };
  }

  if (safeSection === 'storefront' && !userHasPermission(user, 'place_orders')) {
    return {
      ...base,
      summaryAr: 'تصفح المتاجر المعتمدة والمنتجات والمهنيين وقارن الأسعار في السوق.',
      quickStepsAr: [
        base.quickStepsAr[0],
        base.quickStepsAr[1],
        'تصفح تفاصيل المنتجات والمتاجر حسب الصلاحيات الممنوحة لحسابك.',
      ],
      relatedSections: accessibleRelated,
    };
  }

  if (safeSection === 'admin' && user.role !== 'admin') {
    const staffSteps: string[] = [];
    if (userHasPermission(user, 'approve_accounts')) {
      staffSteps.push('راجع الحسابات المعلّقة والوثائق القانونية لاعتمادها أو تعليقها.');
    }
    if (userHasPermission(user, 'manage_finance_wallets')) {
      staffSteps.push('طابق الحوالات البنكية وراجع طلبات شحن المحافظ والتسويات.');
    }
    if (userHasPermission(user, 'manage_catalog')) {
      staffSteps.push('راقب المتاجر والمنتجات والأقسام والمنشآت الطبية ضمن صلاحيتك.');
    }
    if (userHasPermission(user, 'manage_moderation')) {
      staffSteps.push('عالج البلاغات ومراجعات حماية المحتوى والإعلانات المخالفة.');
    }
    if (userHasPermission(user, 'manage_staff_rbac')) {
      staffSteps.push('اضبط صلاحيات الموظفين والأدوار المسموح بها.');
    }
    if (userHasPermission(user, 'manage_ai_settings')) {
      staffSteps.push('حدّث محتوى الواجهات والإعلانات وإعدادات الذكاء الاصطناعي.');
    }
    if (userHasPermission(user, 'manage_security')) {
      staffSteps.push('راجع سجل المراقبة الأمنية وحالات النزاع الحساسة.');
    }
    if (staffSteps.length === 0) {
      staffSteps.push('استعرض المهام والبيانات المصرح بها في تبويباتك النشطة فقط.');
    }
    while (staffSteps.length < 3) {
      staffSteps.push('تظهر في لوحة التحكم التبويبات المسموح بها في صلاحيات حسابك فقط.');
    }
    return {
      ...base,
      summaryAr:
        'مساحة عمل مخصصة للمهام والأقسام الإدارية المفعّلة في صلاحيات حسابك فقط.',
      quickStepsAr: [staffSteps[0], staffSteps[1], staffSteps[2]],
      tipAr: 'تم إخفاء التبويبات والأدوات غير المدرجة ضمن صلاحيات حسابك لتبسيط العمل.',
      relatedSections: accessibleRelated,
    };
  }

  if (safeSection === 'medical') {
    const isCommerce = user.role === 'pharmacy' || user.role === 'medical_wholesaler';
    const hasJobsPost = userHasPermission(user, 'jobs_post');
    if (isCommerce) {
      return {
        ...base,
        summaryAr:
          'إدارة مبيعات وكتالوج الصيدلية أو مستودع الجملة الدوائية وطلبات التوريد (B2B) بدون حجز مواعيد.',
        quickStepsAr: [
          'راجع بيانات المنشأة والترخيص التجاري وحالة الاشتراك الطبي.',
          'أدر طلبات التوريد الدوائي (B2B) مع الشركاء المعتمدين.',
          hasJobsPost
            ? 'تابع التوظيف الصحي وانشر شواغر الصيادلة والمندوبين.'
            : 'استكمل مهام المبيعات والتوريد حسب الصلاحيات الممنوحة لحسابك.',
        ],
        tipAr: 'استخدم بوابة متجري وإدارة الأعمال (ERP) متى كانت مفعّلة في صلاحياتك.',
        relatedSections: accessibleRelated,
      };
    }
    if (user.parentMedicalUserId) {
      return {
        ...base,
        summaryAr:
          'بوابة العمل الفرعية للمنشأة الطبية وفق المهام والصلاحيات المعتمدة لحسابك فقط.',
        quickStepsAr: [
          'راجع المواعيد والملفات المتاحة لك في بوابة المنشأة الطبية.',
          userHasPermission(user, 'jobs_post')
            ? 'تابع إعلانات التوظيف وطلبات المتقدمين المصرح لك بها.'
            : 'نفّذ المهام اليومية المسندة إليك من مدير المنشأة.',
          'التزم بنطاق صلاحيات حسابك الفرعي لحفظ دقة البيانات وسجل التدقيق.',
        ],
        tipAr: 'تظهر لك هنا الأدوات والأقسام المصرح بها لحسابك الفرعي فقط.',
        relatedSections: accessibleRelated,
      };
    }
  }

  return {
    ...base,
    relatedSections: accessibleRelated,
  };
}

export function getRelatedSectionGuides(
  section: PlatformSectionId,
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false,
  includeLocked = false
): SectionGuideEntry[] {
  const entry = getSectionGuide(section);
  return entry.relatedSections
    .map((id) => SECTION_GUIDES[id])
    .filter((item): item is SectionGuideEntry => Boolean(item))
    .filter(
      (item) =>
        includeLocked ||
        isSectionAccessibleInGuide(item.id, user, hasBusinessAccess)
    );
}

export function getAccessibleSectionGuides(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): SectionGuideEntry[] {
  return ALL_SECTION_ORDER.map((id) => SECTION_GUIDES[id]).filter((entry) =>
    isSectionAccessibleInGuide(entry.id, user, hasBusinessAccess)
  );
}

export function getRoleHomeSection(
  role: GuideRoleId,
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): PlatformSectionId {
  if (role === 'guest' || !user) return 'storefront';
  return resolveDefaultSectionForUser(user, hasBusinessAccess);
}

export function getPlaybookForUser(
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false,
  requestedRole?: GuideRoleId
): RoleGuidePlaybook {
  const effectiveRole = resolveEffectiveGuideRole(user);
  const canInspectOthers = canInspectOtherGuideRoles(user);
  const targetRole: GuideRoleId =
    canInspectOthers && requestedRole && requestedRole in ROLE_GUIDE_PLAYBOOKS
      ? requestedRole
      : effectiveRole;

  const base = ROLE_GUIDE_PLAYBOOKS[targetRole] || ROLE_GUIDE_PLAYBOOKS.guest;

  // Admin inspecting another role's playbook sees that role's full playbook preview
  if (canInspectOthers && targetRole !== effectiveRole) {
    return base;
  }

  const permittedSteps = base.journeySteps.filter((step) => {
    if (!isSectionAccessibleInGuide(step.targetSection, user, hasBusinessAccess)) {
      return false;
    }
    if (user && step.targetSection === 'jobs' && !userHasPermission(user, 'jobs_post')) {
      return false;
    }
    return true;
  });

  // For authenticated users with custom/subset permissions (staff, medical sub-accounts, custom grants),
  // ensure any extra accessible section is represented cleanly and nothing inaccessible appears.
  const existingTargets = new Set(permittedSteps.map((s) => s.targetSection));
  const finalSteps: RoleJourneyStep[] = [...permittedSteps];

  if (user) {
    const homeSection = getRoleHomeSection(effectiveRole, user, hasBusinessAccess);
    const accessible = getAccessibleSectionGuides(user, hasBusinessAccess);

    if (user.role === 'staff' || Boolean(user.parentMedicalUserId)) {
      for (const sec of accessible) {
        if (existingTargets.has(sec.id)) continue;
        if (finalSteps.length >= 5) break;
        const resolved = resolveSectionGuideForUser(sec.id, user, hasBusinessAccess);
        finalSteps.push({
          id: `perm-${sec.id}`,
          titleAr: resolved.titleAr,
          descriptionAr: resolved.summaryAr,
          targetSection: sec.id,
          ctaLabelAr: resolved.shortTitleAr,
        });
        existingTargets.add(sec.id);
      }
    } else if (hasBusinessAccess && !existingTargets.has('merchant') && isSectionAccessibleInGuide('merchant', user, hasBusinessAccess)) {
      const biz = resolveSectionGuideForUser('merchant', user, hasBusinessAccess);
      finalSteps.push({
        id: 'perm-merchant-business',
        titleAr: biz.titleAr,
        descriptionAr: biz.summaryAr,
        targetSection: 'merchant',
        ctaLabelAr: biz.shortTitleAr,
      });
    }

    const customTaskHighlights =
      user.role === 'staff' || Boolean(user.parentMedicalUserId)
        ? getUserTaskSummary(user, hasBusinessAccess)
        : base.highlightsAr.filter((line) => {
            if (!userHasPermission(user, 'jobs_post') && /وظائف|شواغر/.test(line)) {
              return false;
            }
            if (!userHasPermission(user, 'business_erp') && !hasBusinessAccess && /ERP|نقطة البيع|المخزون/.test(line)) {
              return false;
            }
            if (!userHasPermission(user, 'doctor_portal') && /بوابة الطبيب/.test(line)) {
              return false;
            }
            return true;
          });

    const filteredChecklist = base.checklistAr.filter((item) => {
      if (!userHasPermission(user, 'jobs_post') && /وظائف|شواغر/.test(item)) {
        return false;
      }
      if (!userHasPermission(user, 'business_erp') && !hasBusinessAccess && /إدارة الأعمال|المخزون|نقطة البيع/.test(item)) {
        return false;
      }
      if (!userHasPermission(user, 'doctor_portal') && /طبيب/.test(item) && user.role !== 'hospital' && user.role !== 'clinic') {
        return false;
      }
      return true;
    });

    const safeChecklist =
      user.role === 'staff'
        ? getUserTaskSummary(user, hasBusinessAccess).slice(0, 4)
        : user.parentMedicalUserId
          ? customTaskHighlights.slice(0, 4)
          : filteredChecklist.length > 0
            ? filteredChecklist
            : base.checklistAr;

    return {
      ...base,
      homeSection,
      subtitleAr:
        user.staffTitle || user.medicalSubAccountTitle
          ? `${user.staffTitle || user.medicalSubAccountTitle} · مهام وصلاحيات حسابك فقط`
          : base.subtitleAr,
      highlightsAr:
        customTaskHighlights.length > 0 ? customTaskHighlights : base.highlightsAr,
      journeySteps: finalSteps,
      checklistAr: safeChecklist,
    };
  }

  return {
    ...base,
    journeySteps: finalSteps,
  };
}

export function searchSectionGuides(
  query: string,
  roleFilter: GuideRoleId | 'all' = 'all'
): SectionGuideEntry[] {
  const q = query.trim().toLowerCase();
  return ALL_SECTION_ORDER.map((id) => SECTION_GUIDES[id]).filter((entry) => {
    if (roleFilter !== 'all' && !entry.recommendedRoles.includes(roleFilter)) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      entry.titleAr,
      entry.shortTitleAr,
      entry.categoryLabelAr,
      entry.summaryAr,
      entry.tipAr,
      ...entry.quickStepsAr,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function searchAccessibleSectionGuides(
  query: string,
  user: PlatformUser | null | undefined,
  hasBusinessAccess = false
): SectionGuideEntry[] {
  const q = query.trim().toLowerCase();
  return getAccessibleSectionGuides(user, hasBusinessAccess)
    .map((entry) => resolveSectionGuideForUser(entry.id, user, hasBusinessAccess))
    .filter((entry) => {
      if (!q) return true;
      const haystack = [
        entry.titleAr,
        entry.shortTitleAr,
        entry.categoryLabelAr,
        entry.summaryAr,
        entry.tipAr,
        ...entry.quickStepsAr,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
}

export function buildGuideChecklistStorageKey(role: GuideRoleId): string {
  return `kanz_role_guide_checklist_v1_${role}`;
}

export function buildDismissedTipsStorageKey(): string {
  return 'kanz_role_guide_dismissed_sections_v1';
}

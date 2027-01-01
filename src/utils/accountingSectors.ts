import type {
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  PlatformOrder,
  ProductItem,
  StoreBusinessSectorId,
  StoreVendor,
} from '../types/platform';

export interface StoreSectorPosModeTag {
  id: string;
  label: string;
  requiresRef?: boolean;
  refPlaceholder?: string;
}

export interface StoreSectorProfile {
  id: StoreBusinessSectorId;
  label: string;
  shortLabel: string;
  description: string;
  examples: string;
  defaultLowStockThreshold: number;
  unitPresets: string[];
  expenseCategories: string[];
  damageReasons: string[];
  posNoteLabel: string;
  posNotePlaceholder: string;
  posModeTags: StoreSectorPosModeTag[];
  posRefLabel?: string;
  posRefPlaceholder?: string;
  receiptHint: string;
  accountingTips: string[];
}

export const STORE_SECTOR_IDS: StoreBusinessSectorId[] = [
  'general_retail',
  'restaurant_cafe',
  'produce_grocery',
  'clothing_fashion',
  'electronics_mobile',
  'pharmacy_beauty',
  'wholesale_distribution',
  'services_workshop',
];

export const STORE_SECTOR_ID_SET = new Set<string>(STORE_SECTOR_IDS);

export function isValidStoreSectorId(value: unknown): value is StoreBusinessSectorId {
  return typeof value === 'string' && STORE_SECTOR_ID_SET.has(value);
}

export const STORE_SECTOR_PROFILES: Record<StoreBusinessSectorId, StoreSectorProfile> = {
  general_retail: {
    id: 'general_retail',
    label: 'بقالة وسوبرماركت ومحلات عامة',
    shortLabel: 'بقالة ومحلات عامة',
    description: 'مثالي للبقالات والسوبرماركت والتموينات والمحلات التجارية اليومية.',
    examples: 'بقالة، سوبرماركت، تموينات، أدوات منزلية، قرطاسية',
    defaultLowStockThreshold: 5,
    unitPresets: ['حبة', 'علبة', 'كرتون', 'باكت', 'كجم', 'كيس', 'درزن'],
    expenseCategories: [
      'بضاعة ومشتريات يومية',
      'إيجار المحل',
      'كهرباء وماء ومولد',
      'رواتب وأجور عمال',
      'أكياس وتغليف',
      'نقل ومواصلات',
      'تلف ومنتهي الصلاحية',
      'أخرى',
    ],
    damageReasons: ['منتهي الصلاحية', 'تالف أثناء التخزين', 'عبوة مفتوحة', 'عجز جرد'],
    posNoteLabel: 'ملاحظة الفاتورة / العميل',
    posNotePlaceholder: 'مثال: تسليم مع البضاعة أو اسم المستلم...',
    posModeTags: [
      { id: 'direct', label: 'بيع مباشر' },
      { id: 'delivery', label: 'توصيل للمنزل', requiresRef: true, refPlaceholder: 'الحي / العنوان المختصر' },
      { id: 'reserve', label: 'حجز عميل' },
    ],
    receiptHint: 'شكراً لتعاملكم معنا — يرجى مراجعة الأصناف عند الاستلام',
    accountingTips: [
      'أغلق الصندوق يومياً لمطابقة الكاش الفعلي مع مبيعات الكاشير والمصروفات النقدية.',
      'راقب الأصناف القريبة من النفاد وسجّل فواتير المشتريات لتحديث التكلفة تلقائياً.',
    ],
  },
  restaurant_cafe: {
    id: 'restaurant_cafe',
    label: 'مطاعم وكافيهات وبوفيهات',
    shortLabel: 'مطعم / كافيه',
    description: 'إدارة مبيعات الطاولات والسفري والتوصيل ومصروفات المطبخ والغاز والمواد الأولية.',
    examples: 'مطعم، كافيه، بوفيه، شاورما، مخبز، حلويات',
    defaultLowStockThreshold: 8,
    unitPresets: ['وجبة', 'طبق', 'ساندويتش', 'كوب', 'نفر', 'كجم', 'علبة'],
    expenseCategories: [
      'مواد أولية وطهي وخضار',
      'لحوم ودواجن ومخبوزات',
      'غاز ووقود مطبخ',
      'تغليف وعلب سفري وأكواب',
      'إيجار المطعم',
      'كهرباء وماء ومولد',
      'رواتب طباخين وعمال',
      'توصيل وطلبات',
      'تالف وهالك مطبخ',
      'أخرى',
    ],
    damageReasons: ['هالك تحضير', 'طلب ملغي أو مرتجع', 'تالف تبريد', 'وجبة ضيافة / موظفين'],
    posNoteLabel: 'ملاحظات المطبخ / الطلب',
    posNotePlaceholder: 'مثال: بدون شطة، زيادة صوص، تجهيز عاجل...',
    posModeTags: [
      { id: 'dine_in', label: 'محلي (طاولة)', requiresRef: true, refPlaceholder: 'رقم الطاولة مثال: 5' },
      { id: 'takeaway', label: 'سفري' },
      { id: 'delivery', label: 'توصيل', requiresRef: true, refPlaceholder: 'اسم العميل أو العنوان' },
    ],
    posRefLabel: 'رقم الطاولة / العنوان',
    posRefPlaceholder: 'مثال: طاولة 4',
    receiptHint: 'بالهناء والعافية — نتشرف بزيارتكم دائماً',
    accountingTips: [
      'افصل مصروفات المواد الأولية والغاز والتغليف لقياس هامش ربح الوجبات بدقة.',
      'سجّل وجبات الموظفين أو الهالك اليومي كحركة تلف/تسوية حتى لا يتضخم المخزون.',
    ],
  },
  produce_grocery: {
    id: 'produce_grocery',
    label: 'خضروات وفواكه ومواد طازجة',
    shortLabel: 'خضروات وفواكه',
    description: 'مهيأ للأوزان والصناديق والسلال وتتبع التالف والهالك اليومي والتبريد.',
    examples: 'خضار وفواكه، تمور، عسل، لحوم ودواجن، أسماك طازجة',
    defaultLowStockThreshold: 6,
    unitPresets: ['كجم', 'نصف كجم', 'ربع كجم', 'سلة', 'صندوق', 'كرتون', 'ربطة', 'حبة'],
    expenseCategories: [
      'مشتريات سوق الجملة',
      'حمالة ونقل وتعتيق',
      'تلف وهالك خضار وفواكه',
      'ثلج وتبريد وكهرباء',
      'أكياس وصناديق وتعبئة',
      'إيجار البسطة / المحل',
      'رواتب ويوميات عمال',
      'أخرى',
    ],
    damageReasons: ['تالف وذبول يومي', 'كسر نقل / سوق', 'فرز درجة ثانية', 'نقص وزن تبخر'],
    posNoteLabel: 'الوزن / الفرز / ملاحظة',
    posNotePlaceholder: 'مثال: 1.5 كجم ممتاز، فرز أول، معلب في كيس...',
    posModeTags: [
      { id: 'retail_weight', label: 'وزن مفرق' },
      { id: 'box_sale', label: 'صندوق / سلة', requiresRef: true, refPlaceholder: 'الوزن التقديري مثال: 12 كجم' },
      { id: 'fresh_delivery', label: 'توصيل طازج', requiresRef: true, refPlaceholder: 'اسم العميل أو العنوان' },
    ],
    posRefLabel: 'الوزن أو ملاحظة الفرز',
    posRefPlaceholder: 'مثال: كجم صافي / فرز أول',
    receiptHint: 'طازج يومياً — شكراً لاختياركم متجرنا',
    accountingTips: [
      'سجّل التالف والذبول اليومي أولاً بأول لتعرف صافي الربح الحقيقي بعد الهالك.',
      'أضف وحدات التحويل (صندوق = 10 كجم مثلاً) ليسهل البيع بالمفرق والجملة معاً.',
    ],
  },
  clothing_fashion: {
    id: 'clothing_fashion',
    label: 'ملابس وأزياء وعبايات وأحذية',
    shortLabel: 'ملابس وأزياء',
    description: 'دعم المقاسات والألوان وسياسة الاستبدال وحساب تكاليف المواسم والعروض.',
    examples: 'ملابس رجالية ونسائية، أطفال، عبايات، أحذية، حقائب',
    defaultLowStockThreshold: 3,
    unitPresets: ['قطعة', 'طقم', 'زوج', 'ثوب', 'درزن', 'عبوة'],
    expenseCategories: [
      'بضاعة ومواسم وأقمشة',
      'إيجار المحل / المول',
      'خياطة وتعديل وتجهيز',
      'أكياس فاخرة وتغليف',
      'إعلانات ومؤثرين وتصوير',
      'كهرباء وإضاءة وتكييف',
      'رواتب بائعين وعمولات',
      'شحن ونقل بضاعة',
      'أخرى',
    ],
    damageReasons: ['عيب مصنعي / مقاس تالف', 'استبدال غير قابل للبيع', 'فقدان / عجز جرد', 'تصفيـة موسمية'],
    posNoteLabel: 'المقاس / اللون / الاستبدال',
    posNotePlaceholder: 'مثال: مقاس L — لون كحلي — الاستبدال خلال 3 أيام بالفاتورة',
    posModeTags: [
      { id: 'in_store', label: 'بيع داخل المحل' },
      { id: 'exchange_policy', label: 'قابل للاستبدال (3 أيام)', requiresRef: true, refPlaceholder: 'المقاس واللون' },
      { id: 'gift_pack', label: 'تغليف هدية' },
    ],
    posRefLabel: 'المقاس / اللون',
    posRefPlaceholder: 'مثال: XL / أسود',
    receiptHint: 'الاستبدال خلال 3 أيام بشرط وجود الفاتورة وسلامة المنتج',
    accountingTips: [
      'دوّن المقاس واللون في الفاتورة لتسهيل عمليات الاستبدال والجرد الموسمي.',
      'راقب الأصناف البطيئة في تقرير الأكثر مبيعاً لإطلاق عروض تصفية مبكرة.',
    ],
  },
  electronics_mobile: {
    id: 'electronics_mobile',
    label: 'إلكترونيات وجوالات وصيانة وقطع غيار',
    shortLabel: 'إلكترونيات وجوالات',
    description: 'تتبع الأرقام التسلسلية (IMEI/SN)، مدد الضمان، الصيانة، والدفعات الآجلة.',
    examples: 'جوالات، لابتوبات، إكسسوارات، أجهزة كهربائية، طاقة شمسية',
    defaultLowStockThreshold: 2,
    unitPresets: ['جهاز', 'قطعة', 'طقم', 'كرتون', 'متر', 'خدمة صيانة'],
    expenseCategories: [
      'مشتريات أجهزة وإكسسوارات',
      'قطع غيار ومعدات صيانة',
      'إيجار المحل',
      'شحن وجمارك وتأمين نقل',
      'صيانة وضمان عملاء',
      'كهرباء وبطاريات وطاقة',
      'رواتب فنيين وبائعين',
      'تسويق وإعلانات',
      'أخرى',
    ],
    damageReasons: ['عطل ضمان / استرجاع مورد', 'كسر شاشة / سوء تخزين', 'قطعة فحص', 'عجز جرد'],
    posNoteLabel: 'الضمان / الرقم التسلسلي (IMEI)',
    posNotePlaceholder: 'مثال: IMEI 3569... — ضمان سنة ضد عيوب المصنع',
    posModeTags: [
      { id: 'with_warranty', label: 'شامل ضمان', requiresRef: true, refPlaceholder: 'IMEI أو الرقم التسلسلي + المدة' },
      { id: 'repair', label: 'خدمة صيانة', requiresRef: true, refPlaceholder: 'نوع العطل ورقم الجهاز' },
      { id: 'accessory', label: 'إكسسوار مباشر' },
    ],
    posRefLabel: 'IMEI / الرقم التسلسلي والضمان',
    posRefPlaceholder: 'مثال: SN-8821 / ضمان 6 أشهر',
    receiptHint: 'يشترط إحضار أصل الفاتورة للمطالبة بالضمان — الضمان لا يشمل الكسر والسوائل',
    accountingTips: [
      'أضف الرقم التسلسلي أو IMEI ومدة الضمان في ملاحظة الفاتورة لحماية متجرك عند الاسترجاع.',
      'تابع تقرير أعمار الديون أسبوعياً للأجهزة المباعة بالآجل أو بالأقساط.',
    ],
  },
  pharmacy_beauty: {
    id: 'pharmacy_beauty',
    label: 'صيدليات وعطور وتجميل وعناية',
    shortLabel: 'صيدلية / عطور وتجميل',
    description: 'دعم تواريخ الصلاحية، العبوات والأشرطة، والمرتجعات الحساسة.',
    examples: 'صيدلية، عطارة، عطور، مستحضرات تجميل، مستلزمات أطفال',
    defaultLowStockThreshold: 5,
    unitPresets: ['عبوة', 'شريط', 'علبة', 'حبة', 'ملي', 'طقم', 'كرتون'],
    expenseCategories: [
      'أدوية ومستحضرات ومشتريات',
      'إيجار المحل',
      'تبريد وكهرباء ومولد',
      'تالف ومنتهي الصلاحية',
      'رواتب صيادلة وبائعين',
      'أكياس وتغليف هدايا',
      'تراخيص ورسوم رسمية',
      'أخرى',
    ],
    damageReasons: ['منتهي الصلاحية', 'قريب الانتهاء / مرتجع شركة', 'تالف تغليف أو كسر', 'استخدام عينات'],
    posNoteLabel: 'رقم التشغيلة / الصلاحية / ملاحظة',
    posNotePlaceholder: 'مثال: دفعة 2026/08 أو تعليمات الاستخدام...',
    posModeTags: [
      { id: 'otc', label: 'صرف مباشر' },
      { id: 'gift', label: 'تغليف / عينة' },
      { id: 'insurance_note', label: 'تأمين / آجل', requiresRef: true, refPlaceholder: 'رقم البطاقة أو الجهة' },
    ],
    receiptHint: 'الأصناف الحساسة والمبردة غير قابلة للاسترجاع بعد مغادرة المتجر',
    accountingTips: [
      'سجّل الأدوية أو العطور المنتهية فور فرزها كحركة تلف لتقليل الخسائر المفاجئة.',
      'اعتمد وحدة العلبة والشريط مع معامل التحويل لبيع الشريط المفرد بدقة مخزنية.',
    ],
  },
  wholesale_distribution: {
    id: 'wholesale_distribution',
    label: 'موزعون وتجار جملة ومخازن',
    shortLabel: 'جملة وتوزيع',
    description: 'فواتير كبرى، تحصيل ديون العملاء، جدولة سداد الموردين، ونقل البضائع.',
    examples: 'تاجر جملة، مستودع، موزع مواد غذائية، مستورد',
    defaultLowStockThreshold: 15,
    unitPresets: ['كرتون', 'درزن', 'شوال', 'بالت', 'طن', 'طرد', 'حبة'],
    expenseCategories: [
      'مشتريات وشحن بضاعة',
      'ديزل ونقل وتوزيع',
      'إيجار مخزن / مستودع',
      'رواتب وعمولات مندوبين',
      'حمالة وتنزيل وتحميل',
      'كهرباء وصيانة شاحنات',
      'تلف وكسر مخزني',
      'أخرى',
    ],
    damageReasons: ['تلف شحن وتنزيل', 'عجز استلام مورد', 'منتهي الصلاحية', 'خصم كمية تالفة'],
    posNoteLabel: 'بيان التوزيع / المندوب / السائق',
    posNotePlaceholder: 'مثال: تم التسليم عبر السائق / رقم أمر الشراء...',
    posModeTags: [
      { id: 'warehouse_pickup', label: 'استلام من المستودع' },
      { id: 'dispatch', label: 'شحن وتوزيع', requiresRef: true, refPlaceholder: 'اسم السائق أو اللوحة' },
      { id: 'po_ref', label: 'أمر شراء', requiresRef: true, refPlaceholder: 'رقم أمر الشراء' },
    ],
    receiptHint: 'يرجى مطابقة عدد الكراتين والتوقيع بالاستلام — تسدد الفواتير الآجلة في موعدها',
    accountingTips: [
      'راجع أعمار الديون أسبوعياً وتواصل مع الحسابات المتأخرة أكثر من 30 يوماً.',
      'قارن صافي المبيعات بتكلفة البضاعة والشحن والعمولات في تقرير الأرباح.',
    ],
  },
  services_workshop: {
    id: 'services_workshop',
    label: 'ورش وحرفيون وخدمات مهنية',
    shortLabel: 'ورش وخدمات',
    description: 'مناسب للمغاسل والورش والمطابع ومكاتب الخدمات والمهنيين.',
    examples: 'مغسلة سيارات، ورشة، مطبعة، خياطة، سباكة وكهرباء، صيانة منزلية',
    defaultLowStockThreshold: 4,
    unitPresets: ['خدمة', 'ساعة', 'مشروع', 'قطعة غيار', 'متر', 'زيارة'],
    expenseCategories: [
      'مواد ومستلزمات تشغيل',
      'قطع غيار ومعدات',
      'إيجار الورشة / المكتب',
      'كهرباء وماء ووقود',
      'أجور فنيين وعمال',
      'صيانة أدوات ومعدات',
      'نقل وزيارات ميدانية',
      'أخرى',
    ],
    damageReasons: ['مستهلك عمل', 'إعادة تنفيذ / ضمان', 'تالف أداة أو خامة'],
    posNoteLabel: 'تفاصيل الخدمة / الضمان / الموعد',
    posNotePlaceholder: 'مثال: تسليم الغد مساءً — ضمان عمل 30 يوماً...',
    posModeTags: [
      { id: 'service_order', label: 'أمر عمل', requiresRef: true, refPlaceholder: 'رقم الطلب / اللوحة / الجهاز' },
      { id: 'field_visit', label: 'زيارة ميدانية', requiresRef: true, refPlaceholder: 'العنوان ورقم التواصل' },
      { id: 'contract', label: 'عقد / دفعة مقدمة' },
    ],
    receiptHint: 'شكراً لثقتكم — يرجى الاحتفاظ بالإيصال لمراجعة حالة العمل أو الضمان',
    accountingTips: [
      'فصل تكلفة قطع الغيار والمواد عن أجرة اليد يوضح ربحية كل خدمة بسهولة.',
      'سجّل العربون كدفعة مقدمة وتابع المتبقي في قائمة الفواتير الآجلة.',
    ],
  },
};

export const STORE_SECTOR_LIST: StoreSectorProfile[] = STORE_SECTOR_IDS.map(
  (id) => STORE_SECTOR_PROFILES[id]
);

/**
 * Infers the best accounting sector profile for a store.
 * Explicit `businessSettings.businessSector` always wins; otherwise infer from category/name/description.
 */
export function inferStoreSector(
  store?: Partial<
    Pick<
      StoreVendor,
      'businessSettings' | 'category' | 'subCategory' | 'name' | 'description' | 'vendorType'
    >
  > | null
): StoreSectorProfile {
  const explicit = store?.businessSettings?.businessSector;
  if (explicit && isValidStoreSectorId(explicit)) {
    return STORE_SECTOR_PROFILES[explicit];
  }
  if (!store) return STORE_SECTOR_PROFILES.general_retail;
  if (store.vendorType === 'craftsman') return STORE_SECTOR_PROFILES.services_workshop;

  const haystack = [
    store.category || '',
    store.subCategory || '',
    store.name || '',
    store.description || '',
  ]
    .join(' ')
    .toLowerCase();

  if (/مطعم|مطاعم|كافيه|مقهى|بوفيه|شاورما|برجر|بيتزا|بروست|مخبز|حلويات|عصائر|أكل|وجبات|مأكولات|restaurant|cafe|bakery/.test(haystack)) {
    return STORE_SECTOR_PROFILES.restaurant_cafe;
  }
  if (/خضار|خضروات|فواكه|فاكهة|طازج|لحوم|ملحمة|دواجن|سمك|أسماك|تمور|produce|fruit|vegetable|butcher/.test(haystack)) {
    return STORE_SECTOR_PROFILES.produce_grocery;
  }
  if (/ملابس|أزياء|عبايات|عباية|أحذية|حذاء|شنط|حقائب|قماش|أقمشة|خياط|بوتيك|موضة|clothing|fashion|shoes/.test(haystack)) {
    return STORE_SECTOR_PROFILES.clothing_fashion;
  }
  if (/إلكترون|الكترون|جوال|موبايل|هاتف|لابتوب|كمبيوتر|أجهزة|طاقة شمسية|بطاري|كاميرا|صيانة جوال|إكسسوار|electronic|mobile|phone|tech/.test(haystack)) {
    return STORE_SECTOR_PROFILES.electronics_mobile;
  }
  if (/صيدل|دواء|أدوية|عطور|عطر|تجميل|مكياج|عناية|مستحضرات|عطارة|pharmacy|beauty|perfume/.test(haystack)) {
    return STORE_SECTOR_PROFILES.pharmacy_beauty;
  }
  if (/جملة|توزيع|مستودع|موزع|استيراد|wholesale|distributor/.test(haystack)) {
    return STORE_SECTOR_PROFILES.wholesale_distribution;
  }
  if (/ورشة|مغسلة|مطبعة|خدمة|خدمات|صيانة|حرفي|سباك|كهربائي|تكييف|service|workshop|repair/.test(haystack)) {
    return STORE_SECTOR_PROFILES.services_workshop;
  }
  return STORE_SECTOR_PROFILES.general_retail;
}

export function getStoreSectorProfile(sectorId?: StoreBusinessSectorId | null): StoreSectorProfile {
  if (sectorId && isValidStoreSectorId(sectorId)) {
    return STORE_SECTOR_PROFILES[sectorId];
  }
  return STORE_SECTOR_PROFILES.general_retail;
}

function toSafeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function isSameCalendarDate(isoDate: string | undefined | null, targetDateKey: string): boolean {
  if (!isoDate) return false;
  const trimmed = String(isoDate).trim();
  if (trimmed.slice(0, 10) === targetDateKey) return true;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return false;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}` === targetDateKey;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isCashPaymentMethod(method: string | undefined | null): boolean {
  return !method || method === 'cod' || method === 'cash';
}

export interface DailyCashClosingResult {
  dateKey: string;
  openingFloat: number;
  actualCountedCash: number;
  salesInvoiceCount: number;
  grossSalesTotal: number;
  cashSalesCollected: number;
  walletSalesCollected: number;
  creditSalesCreated: number;
  cashDebtCollections: number;
  walletDebtCollections: number;
  returnsTotal: number;
  cashReturnsTotal: number;
  purchasePaidCash: number;
  cashExpensesTotal: number;
  walletExpensesTotal: number;
  totalExpenses: number;
  platformOrdersCount: number;
  platformNetToday: number;
  expectedCashInDrawer: number;
  variance: number;
  varianceStatus: 'balanced' | 'over' | 'short';
  netCashFlowToday: number;
}

/**
 * Pure Daily Cash Drawer Closing (Z-Report) calculator.
 * Separates cash drawer movements from electronic wallets and credit sales.
 */
export function computeDailyCashClosing(params: {
  dateKey: string;
  openingFloat?: number;
  actualCountedCash?: number;
  invoices: BusinessInvoice[];
  expenses: BusinessExpense[];
  platformOrders?: PlatformOrder[];
}): DailyCashClosingResult {
  const { dateKey, invoices, expenses, platformOrders = [] } = params;
  const openingFloat = Math.max(0, toSafeInt(params.openingFloat));
  const actualCountedCash = Math.max(0, toSafeInt(params.actualCountedCash));

  let salesInvoiceCount = 0;
  let grossSalesTotal = 0;
  let cashSalesCollected = 0;
  let walletSalesCollected = 0;
  let creditSalesCreated = 0;
  let cashDebtCollections = 0;
  let walletDebtCollections = 0;
  let returnsTotal = 0;
  let cashReturnsTotal = 0;
  let purchasePaidCash = 0;

function isCashPaymentMethod(method: string | undefined | null): boolean {
  return !method || method === 'cod' || method === 'cash';
}

  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    const createdToday = isSameCalendarDate(inv.createdAt, dateKey);

    if (inv.invoiceType === 'sale') {
      if (createdToday) {
        salesInvoiceCount += 1;
        grossSalesTotal += toSafeInt(inv.grandTotal);
        creditSalesCreated += toSafeInt(inv.dueAmount);
      }

      if (Array.isArray(inv.payments) && inv.payments.length > 0) {
        for (const p of inv.payments) {
          if (!isSameCalendarDate(p.createdAt, dateKey)) continue;
          const amount = toSafeInt(p.amount);
          const isCash = isCashPaymentMethod(p.paymentMethod);
          if (createdToday) {
            if (isCash) cashSalesCollected += amount;
            else walletSalesCollected += amount;
          } else {
            if (isCash) cashDebtCollections += amount;
            else walletDebtCollections += amount;
          }
        }
      } else if (createdToday && toSafeInt(inv.paidAmount) > 0) {
        const paid = toSafeInt(inv.paidAmount);
        if (isCashPaymentMethod(inv.paymentMethod)) cashSalesCollected += paid;
        else walletSalesCollected += paid;
      }
    } else if (inv.invoiceType === 'credit_note' && createdToday) {
      const total = toSafeInt(inv.grandTotal);
      returnsTotal += total;
      if (isCashPaymentMethod(inv.paymentMethod)) {
        cashReturnsTotal += Math.min(total, Math.max(0, toSafeInt(inv.paidAmount) || total));
      }
    } else if (inv.invoiceType === 'purchase') {
      if (Array.isArray(inv.payments) && inv.payments.length > 0) {
        for (const p of inv.payments) {
          if (isSameCalendarDate(p.createdAt, dateKey) && isCashPaymentMethod(p.paymentMethod)) {
            purchasePaidCash += toSafeInt(p.amount);
          }
        }
      } else if (createdToday && isCashPaymentMethod(inv.paymentMethod)) {
        purchasePaidCash += toSafeInt(inv.paidAmount);
      }
    }
  }

  let cashExpensesTotal = 0;
  let walletExpensesTotal = 0;
  for (const exp of expenses) {
    const expDate = exp.expenseDate || exp.createdAt;
    if (!isSameCalendarDate(expDate, dateKey)) continue;
    const amount = toSafeInt(exp.amount);
    if (isCashPaymentMethod(exp.paymentMethod)) cashExpensesTotal += amount;
    else walletExpensesTotal += amount;
  }

  let platformOrdersCount = 0;
  let platformNetToday = 0;
  for (const order of platformOrders) {
    if (order.status !== 'delivered') continue;
    const dt = order.updatedAt || order.createdAt;
    if (!isSameCalendarDate(dt, dateKey)) continue;
    platformOrdersCount += 1;
    platformNetToday += toSafeInt(
      order.financials?.merchantNetPayout ?? order.financials?.orderSubtotal
    );
  }

  const totalExpenses = cashExpensesTotal + walletExpensesTotal;
  const cashInToday = cashSalesCollected + cashDebtCollections;
  const cashOutToday = cashExpensesTotal + cashReturnsTotal + purchasePaidCash;
  const expectedCashInDrawer = openingFloat + cashInToday - cashOutToday;
  const variance = actualCountedCash - expectedCashInDrawer;
  const varianceStatus: 'balanced' | 'over' | 'short' =
    variance === 0 ? 'balanced' : variance > 0 ? 'over' : 'short';

  return {
    dateKey,
    openingFloat,
    actualCountedCash,
    salesInvoiceCount,
    grossSalesTotal,
    cashSalesCollected,
    walletSalesCollected,
    creditSalesCreated,
    cashDebtCollections,
    walletDebtCollections,
    returnsTotal,
    cashReturnsTotal,
    purchasePaidCash,
    cashExpensesTotal,
    walletExpensesTotal,
    totalExpenses,
    platformOrdersCount,
    platformNetToday,
    expectedCashInDrawer,
    variance,
    varianceStatus,
    netCashFlowToday: cashInToday + walletSalesCollected + walletDebtCollections - totalExpenses - cashReturnsTotal - purchasePaidCash,
  };
}

export interface ExpenseCategoryBreakdownRow {
  category: string;
  amount: number;
  count: number;
  sharePercent: number;
}

export interface ProfitAndLossBreakdownResult {
  grossSales: number;
  returnsTotal: number;
  netSales: number;
  platformNetRevenue: number;
  totalRevenue: number;
  estimatedCogs: number;
  cogsCoveragePercent: number;
  grossProfit: number;
  grossMarginPercent: number;
  totalExpenses: number;
  netOperatingProfit: number;
  netMarginPercent: number;
  expenseByCategory: ExpenseCategoryBreakdownRow[];
  inventoryValue: number;
  receivablesTotal: number;
  payablesTotal: number;
  zakatableBase: number;
  estimatedAnnualZakat: number;
}

/**
 * Pure P&L, COGS coverage, expense category breakdown, and Zakat (2.5%) estimator.
 */
export function computeProfitAndLossBreakdown(params: {
  invoices: BusinessInvoice[];
  expenses: BusinessExpense[];
  products: ProductItem[];
  contacts: BusinessContact[];
  platformNetRevenue?: number;
  cashBalance?: number;
}): ProfitAndLossBreakdownResult {
  const { invoices, expenses, products, contacts } = params;
  const platformNetRevenue = Math.max(0, toSafeInt(params.platformNetRevenue));
  const cashBalance = Math.max(0, toSafeInt(params.cashBalance));

  const productCostMap = new Map<string, number>();
  let inventoryValue = 0;
  for (const p of products) {
    const unitCost = Math.max(0, toSafeInt(p.purchasePrice));
    if (unitCost > 0) productCostMap.set(p.id, unitCost);
    const qty = Math.max(0, toSafeInt(p.stockQty));
    if (qty > 0) {
      inventoryValue += qty * (unitCost > 0 ? unitCost : Math.max(0, toSafeInt(p.price)));
    }
  }

  let grossSales = 0;
  let returnsTotal = 0;
  let soldLineCount = 0;
  let coveredLineCount = 0;
  let estimatedCogs = 0;

  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    if (inv.invoiceType === 'sale') {
      grossSales += toSafeInt(inv.grandTotal);
      for (const item of inv.items || []) {
        soldLineCount += 1;
        const unitCost = productCostMap.get(item.productId) || 0;
        if (unitCost > 0) {
          coveredLineCount += 1;
          estimatedCogs += Math.max(1, toSafeInt(item.baseQty || item.qty)) * unitCost;
        }
      }
    } else if (inv.invoiceType === 'credit_note') {
      returnsTotal += toSafeInt(inv.grandTotal);
      for (const item of inv.items || []) {
        const unitCost = productCostMap.get(item.productId) || 0;
        if (unitCost > 0) {
          estimatedCogs = Math.max(
            0,
            estimatedCogs - Math.max(1, toSafeInt(item.baseQty || item.qty)) * unitCost
          );
        }
      }
    }
  }

  const netSales = Math.max(0, grossSales - returnsTotal);
  const totalRevenue = netSales + platformNetRevenue;
  const cogsCoveragePercent =
    soldLineCount > 0 ? Math.round((coveredLineCount / soldLineCount) * 100) : 0;
  const grossProfit = totalRevenue - estimatedCogs;
  const grossMarginPercent =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0;

  const categoryMap = new Map<string, { amount: number; count: number }>();
  let totalExpenses = 0;
  for (const exp of expenses) {
    const amount = Math.max(0, toSafeInt(exp.amount));
    const cat = (exp.category || 'أخرى').trim() || 'أخرى';
    totalExpenses += amount;
    const prev = categoryMap.get(cat) || { amount: 0, count: 0 };
    prev.amount += amount;
    prev.count += 1;
    categoryMap.set(cat, prev);
  }

  const expenseByCategory: ExpenseCategoryBreakdownRow[] = Array.from(categoryMap.entries())
    .map(([category, agg]) => ({
      category,
      amount: agg.amount,
      count: agg.count,
      sharePercent: totalExpenses > 0 ? Math.round((agg.amount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const netOperatingProfit = grossProfit - totalExpenses;
  const netMarginPercent =
    totalRevenue > 0 ? Math.round((netOperatingProfit / totalRevenue) * 100) : 0;

  let receivablesTotal = 0;
  let payablesTotal = 0;
  for (const c of contacts) {
    receivablesTotal += Math.max(0, toSafeInt(c.receivableBalance));
    payablesTotal += Math.max(0, toSafeInt(c.payableBalance));
  }

  // Zakat 2.5% rough estimator: cash + trade inventory + receivables - immediate payables
  const zakatableBase = Math.max(0, cashBalance + inventoryValue + receivablesTotal - payablesTotal);
  const estimatedAnnualZakat = Math.round(zakatableBase * 0.025);

  return {
    grossSales,
    returnsTotal,
    netSales,
    platformNetRevenue,
    totalRevenue,
    estimatedCogs,
    cogsCoveragePercent,
    grossProfit,
    grossMarginPercent,
    totalExpenses,
    netOperatingProfit,
    netMarginPercent,
    expenseByCategory,
    inventoryValue,
    receivablesTotal,
    payablesTotal,
    zakatableBase,
    estimatedAnnualZakat,
  };
}

export interface TopSellingProductRow {
  productId: string;
  title: string;
  unitName: string;
  qtySold: number;
  revenue: number;
  estimatedProfit: number | null;
  hasCostData: boolean;
}

export function computeTopSellingProducts(
  invoices: BusinessInvoice[],
  products: ProductItem[],
  limit = 8
): TopSellingProductRow[] {
  const costMap = new Map<string, number>();
  for (const p of products) {
    if (p.purchasePrice && p.purchasePrice > 0) {
      costMap.set(p.id, toSafeInt(p.purchasePrice));
    }
  }

  const agg = new Map<
    string,
    {
      productId: string;
      title: string;
      unitName: string;
      qtySold: number;
      revenue: number;
      costTotal: number;
      hasCostData: boolean;
    }
  >();

  for (const inv of invoices) {
    if (inv.invoiceType !== 'sale' || inv.status === 'cancelled') continue;
    for (const item of inv.items || []) {
      const key = item.productId || item.title;
      const qty = Math.max(1, toSafeInt(item.qty));
      const baseQty = Math.max(1, toSafeInt(item.baseQty || item.qty));
      const rev = Math.max(0, toSafeInt(item.lineTotal));
      const unitCost = costMap.get(item.productId) || 0;
      const prev = agg.get(key) || {
        productId: item.productId,
        title: item.title,
        unitName: item.unitName || 'قطعة',
        qtySold: 0,
        revenue: 0,
        costTotal: 0,
        hasCostData: false,
      };
      prev.qtySold += qty;
      prev.revenue += rev;
      if (unitCost > 0) {
        prev.costTotal += unitCost * baseQty;
        prev.hasCostData = true;
      }
      agg.set(key, prev);
    }
  }

  return Array.from(agg.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, Math.max(1, limit))
    .map((row) => ({
      productId: row.productId,
      title: row.title,
      unitName: row.unitName,
      qtySold: row.qtySold,
      revenue: row.revenue,
      estimatedProfit: row.hasCostData ? row.revenue - row.costTotal : null,
      hasCostData: row.hasCostData,
    }));
}

export interface DebtAgingBucket {
  id: '0_7' | '8_30' | 'over_30';
  label: string;
  count: number;
  amount: number;
}

export interface ContactAgingSummaryResult {
  topDebtors: { id: string; name: string; phone?: string; balance: number }[];
  topCreditors: { id: string; name: string; phone?: string; balance: number }[];
  receivableBuckets: DebtAgingBucket[];
  payableBuckets: DebtAgingBucket[];
  overdueReceivableCount: number;
}

export function computeContactAgingSummary(
  contacts: BusinessContact[],
  invoices: BusinessInvoice[],
  referenceDateMs = Date.now()
): ContactAgingSummaryResult {
  const topDebtors = contacts
    .filter((c) => toSafeInt(c.receivableBalance) > 0)
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      balance: toSafeInt(c.receivableBalance),
    }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 6);

  const topCreditors = contacts
    .filter((c) => toSafeInt(c.payableBalance) > 0)
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      balance: toSafeInt(c.payableBalance),
    }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 6);

  const rec = {
    '0_7': { count: 0, amount: 0 },
    '8_30': { count: 0, amount: 0 },
    over_30: { count: 0, amount: 0 },
  };
  const pay = {
    '0_7': { count: 0, amount: 0 },
    '8_30': { count: 0, amount: 0 },
    over_30: { count: 0, amount: 0 },
  };

  const dayMs = 86_400_000;
  for (const inv of invoices) {
    if (inv.status === 'cancelled' || inv.status === 'paid' || inv.status === 'returned') {
      continue;
    }
    const due = toSafeInt(inv.dueAmount);
    if (due <= 0) continue;
    const baseTime = new Date(inv.createdAt).getTime();
    const ageDays = Number.isNaN(baseTime)
      ? 0
      : Math.max(0, Math.floor((referenceDateMs - baseTime) / dayMs));
    const bucketKey: '0_7' | '8_30' | 'over_30' =
      ageDays <= 7 ? '0_7' : ageDays <= 30 ? '8_30' : 'over_30';

    if (inv.invoiceType === 'sale') {
      rec[bucketKey].count += 1;
      rec[bucketKey].amount += due;
    } else if (inv.invoiceType === 'purchase') {
      pay[bucketKey].count += 1;
      pay[bucketKey].amount += due;
    }
  }

  return {
    topDebtors,
    topCreditors,
    receivableBuckets: [
      { id: '0_7', label: '0 - 7 أيام', count: rec['0_7'].count, amount: rec['0_7'].amount },
      { id: '8_30', label: '8 - 30 يوماً', count: rec['8_30'].count, amount: rec['8_30'].amount },
      { id: 'over_30', label: 'أكثر من 30 يوماً', count: rec.over_30.count, amount: rec.over_30.amount },
    ],
    payableBuckets: [
      { id: '0_7', label: '0 - 7 أيام', count: pay['0_7'].count, amount: pay['0_7'].amount },
      { id: '8_30', label: '8 - 30 يوماً', count: pay['8_30'].count, amount: pay['8_30'].amount },
      { id: 'over_30', label: 'أكثر من 30 يوماً', count: pay.over_30.count, amount: pay.over_30.amount },
    ],
    overdueReceivableCount: rec.over_30.count,
  };
}

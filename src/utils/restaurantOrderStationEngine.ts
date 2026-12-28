import type {
  OrderItem,
  OrderStatus,
  PlatformOrder,
  ProductItem,
  StoreBusinessType,
  StoreVendor,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';

export type StationStageKey =
  | 'all'
  | 'pending_approval'
  | 'in_preparation'
  | 'ready_for_pickup'
  | 'with_driver'
  | 'delivered'
  | 'disputed_or_cancelled';

export type DepartmentIconKey =
  | 'chef'
  | 'cart'
  | 'gift'
  | 'cpu'
  | 'shirt'
  | 'wrench'
  | 'boxes';

export interface StationStageMeta {
  id: StationStageKey;
  labelAr: string;
  shortKpiLabelAr: string;
  badgeLabel: string;
  bgLight: string;
  borderLight: string;
  textColor: string;
  descriptionAr: string;
}

export interface StoreDepartmentOrderPlan {
  storeType: StoreBusinessType;
  departmentNameAr: string;
  stationTitleAr: string;
  stationSubtitleAr: string;
  headerButtonLabelAr: string;
  itemsSectionTitleAr: string;
  emptyStateTitleAr: string;
  emptyStateSubtitleAr: string;
  iconKey: DepartmentIconKey;
  planSummaryAr: string;
  workflowStepsAr: string[];
  actionLabels: {
    approveAndStartAr: string;
    approveAndStartShortAr: string;
    markReadyAr: string;
    markReadyShortAr: string;
    handoverDriverAr: string;
    handoverDriverShortAr: string;
    rejectOrCancelAr: string;
  };
  stageMeta: Record<StationStageKey, StationStageMeta>;
  whatsAppTemplates: Record<
    Exclude<StationStageKey, 'all'>,
    (order: PlatformOrder) => string
  >;
}

const DEFAULT_DELIVERED_META: StationStageMeta = {
  id: 'delivered',
  labelAr: 'مُسلّم ومكتمل',
  shortKpiLabelAr: 'مكتمل ←',
  badgeLabel: 'تم التسليم',
  bgLight: 'bg-emerald-50',
  borderLight: 'border-emerald-200',
  textColor: 'text-emerald-800',
  descriptionAr: 'تم التسليم للعميل بنجاح وإيداع صافي المستحقات',
};

const DEFAULT_ALL_META: StationStageMeta = {
  id: 'all',
  labelAr: 'جميع الطلبات',
  shortKpiLabelAr: 'الكل ←',
  badgeLabel: 'الكل',
  bgLight: 'bg-gray-50',
  borderLight: 'border-gray-200',
  textColor: 'text-gray-800',
  descriptionAr: 'كافة الطلبات المسجلة للقسم',
};

export const STORE_ORDER_PLANS: Record<
  StoreBusinessType,
  StoreDepartmentOrderPlan
> = {
  restaurant_cafe: {
    storeType: 'restaurant_cafe',
    departmentNameAr: 'المطاعم والكافيهات والمأكولات',
    stationTitleAr: 'شاشة المطبخ وتجهيز الوجبات (KDS)',
    stationSubtitleAr:
      'استلام بون الطلب ← الطهي والتحضير الساخن ← التغليف الحراري والتسليم',
    headerButtonLabelAr: 'شاشة المطبخ والطلبات',
    itemsSectionTitleAr: 'بون الوجبات والمطبخ',
    emptyStateTitleAr: 'لا توجد وجبات مطلوبة في شاشة المطبخ حالياً',
    emptyStateSubtitleAr:
      'عند وصول طلب وجبة جديد سيصدر تنبيه صوتي ويظهر هنا مباشرة بالصور والكميات.',
    iconKey: 'chef',
    planSummaryAr:
      'آلية تشغيل سريعة تركز على سرعة قبول البون، الطهي الطازج، وحفظ الحرارة قبل تسليم الكابتن.',
    workflowStepsAr: [
      '1. استلام بون الطلب والموافقة الفورية',
      '2. الطهي والتحضير في المطبخ حسب المكونات',
      '3. التغليف الحراري وإصدار رمز الاستلام',
      '4. تسليم الوجبات الساخنة للكابتن',
    ],
    actionLabels: {
      approveAndStartAr: 'قبول وإرسال للمطبخ',
      approveAndStartShortAr: 'بدء الطهي',
      markReadyAr: 'الوجبة جاهزة — طلب الكابتن',
      markReadyShortAr: 'جاهز للتغليف',
      handoverDriverAr: 'تأكيد تسليم الوجبة للكابتن',
      handoverDriverShortAr: 'تسليم للكابتن',
      rejectOrCancelAr: 'اعتذار / إلغاء الطلب',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'بونات جديدة للموافقة',
        shortKpiLabelAr: 'بون جديد ←',
        badgeLabel: 'طلب وجبة جديد',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات وجبات جديدة تنتظر الموافقة وإدخالها للمطبخ',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'قيد الطهي والتحضير',
        shortKpiLabelAr: 'بالمطبخ ←',
        badgeLabel: 'في المطبخ',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'الوجبات الجاري طهيها وتجهيزها الآن في المطبخ',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'جاهز على طاولة التسليم',
        shortKpiLabelAr: 'بانتظار الكابتن ←',
        badgeLabel: 'جاهز وساخن',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'تم تغليف الوجبات حرارياً وتنتظر استلام الكابتن برمز PIN',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'مع الكابتن في الطريق',
        shortKpiLabelAr: 'بالسير ←',
        badgeLabel: 'في التوصيل',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'خرجت الوجبة مع الكابتن وهي في طريقها للعميل',
      },
      delivered: DEFAULT_DELIVERED_META,
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'ملاحظة جودة / ملغي',
        shortKpiLabelAr: 'مراجعة ←',
        badgeLabel: 'ملاحظة أو إلغاء',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبات ملغية أو وردت عليها ملاحظة جودة من العميل',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلب وجباتك رقم (${order.trackingCode}) وجارٍ مراجعته لإدخاله المطبخ فوراً.`,
      in_preparation: (order) =>
        `طلبك رقم (${order.trackingCode}) دخل المطبخ الآن وهو قيد الطهي والتحضير الطازج.`,
      ready_for_pickup: (order) =>
        `وجبتك للطلب رقم (${order.trackingCode}) أصبحت جاهزة ومغلفة حرارياً وبانتظار الكابتن.`,
      with_driver: (order) =>
        `طلبك رقم (${order.trackingCode}) مع الكابتن ${order.driverName || ''} وفي طريقه إليك ساخناً.`,
      delivered: (order) =>
        `بالعافية! تم تسليم طلبك رقم (${order.trackingCode}) بنجاح. يسعدنا تقييمك لمذاقنا وخدمتنا.`,
      disputed_or_cancelled: (order) =>
        `بخصوص طلبك رقم (${order.trackingCode})، نعتذر عن أي ملاحظة ونتواصل معك فوراً لضمان رضاك.`,
    },
  },

  retail_market: {
    storeType: 'retail_market',
    departmentNameAr: 'التجزئة والسوبرماركت والتموينات',
    stationTitleAr: 'محطة فرز وتجهيز السلة والتموينات',
    stationSubtitleAr:
      'مراجعة توفر الأصناف ← الانتقاء من الرفوف والتعبئة ← الفحص والتسليم',
    headerButtonLabelAr: 'محطة فرز وتجهيز السلة',
    itemsSectionTitleAr: 'قائمة الأصناف للجمع من الرفوف',
    emptyStateTitleAr: 'لا توجد سلال تسوق مطلوبة للفرز حالياً',
    emptyStateSubtitleAr:
      'كل سلة مشتريات تصل من العملاء ستظهر هنا مع صور المنتجات للفرز السريع دون أخطاء.',
    iconKey: 'cart',
    planSummaryAr:
      'خطة انتقاء منظمة من الرفوف والتحقق من الصلاحية والبدائل قبل التغليف في أكياس المتجر.',
    workflowStepsAr: [
      '1. التحقق من توفر الكميات على الرفوف',
      '2. انتقاء الأصناف بالصور ومطابقة الأوزان',
      '3. التعبئة وفصل المبردات عن الجاف',
      '4. تسليم الأكياس المرقمة للمندوب',
    ],
    actionLabels: {
      approveAndStartAr: 'تأكيد التوفر وبدء الجمع',
      approveAndStartShortAr: 'بدء الفرز',
      markReadyAr: 'تم التعبئة — استدعاء المندوب',
      markReadyShortAr: 'جاهز بالأكياس',
      handoverDriverAr: 'تسليم السلة للمندوب',
      handoverDriverShortAr: 'تسليم للمندوب',
      rejectOrCancelAr: 'غير متوفر / إلغاء',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'مراجعة توفر السلة',
        shortKpiLabelAr: 'سلة جديدة ←',
        badgeLabel: 'مراجعة الرفوف',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات بقالة وتموينات جديدة لمراجعة توفر أصنافها',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'قيد الجمع والتعبئة',
        shortKpiLabelAr: 'يُفرز بالرفوف ←',
        badgeLabel: 'يُجمع بالمتجر',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'جارٍ جمع المنتجات من الرفوف ومطابقة الصور والكميات',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'معبّأ وجاهز للاستلام',
        shortKpiLabelAr: 'جاهز للمندوب ←',
        badgeLabel: 'سلة جاهزة',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'الأكياس مغلقة ومطابقة للفاتورة وبانتظار استلام المندوب',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'في الطريق مع المندوب',
        shortKpiLabelAr: 'مع المندوب ←',
        badgeLabel: 'قيد التوصيل',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'المشتريات في عهدة المندوب وفي طريقها لعنوان العميل',
      },
      delivered: DEFAULT_DELIVERED_META,
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'نقص صنف / إرجاع / ملغي',
        shortKpiLabelAr: 'إرجاع / نقص ←',
        badgeLabel: 'مراجعة أو ملغي',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'سلال بها ملاحظة نقص صنف أو استبدال أو إلغاء',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا سلة مشترياتك رقم (${order.trackingCode}) ونراجع توفر الأصناف الآن.`,
      in_preparation: (order) =>
        `بدأنا جمع وتعبئة أصناف طلبك رقم (${order.trackingCode}) من رفوف المتجر بعناية.`,
      ready_for_pickup: (order) =>
        `سلة مشترياتك رقم (${order.trackingCode}) جاهزة ومغلفة وبانتظار استلام المندوب.`,
      with_driver: (order) =>
        `مشترياتك للطلب رقم (${order.trackingCode}) مع المندوب ${order.driverName || ''} وفي طريقها إليك.`,
      delivered: (order) =>
        `تم تسليم مشترياتك للطلب رقم (${order.trackingCode}) بنجاح. شكراً لتسوقك معنا!`,
      disputed_or_cancelled: (order) =>
        `بخصوص سلة طلبك رقم (${order.trackingCode})، نتابع ملاحظتك لتعويض أي نقص أو استبدال فوراً.`,
    },
  },

  boutique_luxury: {
    storeType: 'boutique_luxury',
    departmentNameAr: 'البن والعسل والهدايا الفاخرة',
    stationTitleAr: 'مكتب تجهيز الطلبات الفاخرة والهدايا',
    stationSubtitleAr:
      'اعتماد الطلب ← فحص الجودة والختم والتغليف الفاخر ← الشحن الآمن',
    headerButtonLabelAr: 'مكتب الطلبات الفاخرة',
    itemsSectionTitleAr: 'الأصناف الفاخرة المختارة للتغليف',
    emptyStateTitleAr: 'لا توجد طلبات بن أو عسل أو هدايا قيد الانتظار',
    emptyStateSubtitleAr:
      'عند حجز أي عبوة أو هدية فاخرة ستظهر هنا بصورتها لوزنها وختمها وتغليفها بعناية.',
    iconKey: 'gift',
    planSummaryAr:
      'مسار عناية بالمنتجات التراثية والفاخرة يشمل مطابقة الدرجة، الختم الآمن، والتغليف المميز.',
    workflowStepsAr: [
      '1. مراجعة الحجز وتأكيد درجة الصنف والوزن',
      '2. التعبئة الفاخرة والختم المحكم ضد التسرب',
      '3. إرفاق بطاقة الإهداء وشهادة المصدر',
      '4. التسليم الآمن للمندوب مع حماية الكسر',
    ],
    actionLabels: {
      approveAndStartAr: 'اعتماد وبدء التغليف الملكي',
      approveAndStartShortAr: 'بدء التجهيز',
      markReadyAr: 'مختوم ومغلف — طلب الشحن',
      markReadyShortAr: 'مختوم وجاهز',
      handoverDriverAr: 'تسليم الطرد المؤمّن للكابتن',
      handoverDriverShortAr: 'تسليم الطرد',
      rejectOrCancelAr: 'اعتذار / إلغاء الحجز',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'مراجعة الحجز الفاخر',
        shortKpiLabelAr: 'حجز جديد ←',
        badgeLabel: 'حجز جديد',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات بن وعسل وهدايا فاخرة بانتظار اعتماد التجهيز',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'فحص الجودة والتغليف الفاخر',
        shortKpiLabelAr: 'تغليف وختم ←',
        badgeLabel: 'قيد التغليف والختم',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'جارٍ الوزن والختم المحكم وإعداد التغليف الفاخر',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'مختوم وجاهز للشحن الآمن',
        shortKpiLabelAr: 'طرد جاهز ←',
        badgeLabel: 'جاهز للشحن',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'الطرد مختوم ومحمي ضد الكسر بانتظار استلام المندوب',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'في الشحن الآمن مع الكابتن',
        shortKpiLabelAr: 'بالشحن ←',
        badgeLabel: 'قيد الشحن',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'الطرد الفاخر في طريقه إلى عنوان العميل',
      },
      delivered: DEFAULT_DELIVERED_META,
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'ملاحظة جودة / إلغاء',
        shortKpiLabelAr: 'مراجعة ←',
        badgeLabel: 'ملاحظة أو إلغاء',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبات ملغية أو تتطلب متابعة جودة أو تغليف',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلبك الفاخر رقم (${order.trackingCode}) ونراجع الكمية والدرجة لاعتماده حالاً.`,
      in_preparation: (order) =>
        `طلبك رقم (${order.trackingCode}) قيد الفحص والختم المحكم والتغليف الفاخر الآن.`,
      ready_for_pickup: (order) =>
        `طردك الفاخر رقم (${order.trackingCode}) مختوم وجاهز للشحن الآمن وبانتظار الكابتن.`,
      with_driver: (order) =>
        `طردك رقم (${order.trackingCode}) انطلق مع الكابتن ${order.driverName || ''} بعناية فائقة.`,
      delivered: (order) =>
        `تم تسليم طلبك الفاخر رقم (${order.trackingCode}) بنجاح. نتمنى لك تجربة أصيلة ومميزة!`,
      disputed_or_cancelled: (order) =>
        `بخصوص طلبك رقم (${order.trackingCode})، رضاك التام هو غايتنا ونتواصل معك لمعالجة أي ملاحظة.`,
    },
  },

  tech_hardware: {
    storeType: 'tech_hardware',
    departmentNameAr: 'الإلكترونيات والطاقة الشمسية',
    stationTitleAr: 'محطة الفحص التقني والضمان والتجهيز',
    stationSubtitleAr:
      'تأكيد المواصفات ← الفحص الفني وتسجيل الضمان ← التغليف الواقي والتسليم',
    headerButtonLabelAr: 'محطة الفحص وتجهيز الأجهزة',
    itemsSectionTitleAr: 'الأجهزة والملحقات المطلوبة للفحص',
    emptyStateTitleAr: 'لا توجد طلبات أجهزة أو منظومات طاقة حالياً',
    emptyStateSubtitleAr:
      'طلبات الأجهزة والملحقات ستظهر هنا مع صور الموديلات لفحصها وتجهيز كرت الضمان.',
    iconKey: 'cpu',
    planSummaryAr:
      'مسار تقني يضمن اختبار تشغيل الجهاز، مطابقة الرقم التسلسلي، وتغليف ضد الصدمات قبل التسليم.',
    workflowStepsAr: [
      '1. مطابقة الموديل والمواصفات الفنية بالمخزن',
      '2. فحص التشغيل وإصدار كرت الضمان والملحقات',
      '3. التغليف الواقي ضد الصدمات والاهتزاز',
      '4. تسليم العهدة التقنية للمندوب برمز PIN',
    ],
    actionLabels: {
      approveAndStartAr: 'تأكيد المواصفات وبدء الفحص',
      approveAndStartShortAr: 'بدء الفحص',
      markReadyAr: 'اجتاز الفحص والضمان — جاهز',
      markReadyShortAr: 'مفحوص وجاهز',
      handoverDriverAr: 'تسليم الجهاز المؤمّن للمندوب',
      handoverDriverShortAr: 'تسليم العهدة',
      rejectOrCancelAr: 'نفاد الموديل / إلغاء',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'تأكيد المخزون والموديل',
        shortKpiLabelAr: 'طلب تقني ←',
        badgeLabel: 'مراجعة المواصفات',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات أجهزة وإلكترونيات بانتظار مطابقة الموديل بالمخزن',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'الفحص الفني وإعداد الضمان',
        shortKpiLabelAr: 'فحص وضمان ←',
        badgeLabel: 'قيد الفحص',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'اختبار التشغيل والتأكد من الملحقات وإصدار الضمان',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'مفحوص ومغلف مع الضمان',
        shortKpiLabelAr: 'جاهز للنقل ←',
        badgeLabel: 'مفحوص وجاهز',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'مغلف ضد الصدمات مع فاتورة الضمان بانتظار المندوب',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'في النقل المؤمّن',
        shortKpiLabelAr: 'بالنقل المؤمّن ←',
        badgeLabel: 'في النقل',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'الجهاز في عهدة النقل المؤمّن متجهاً للعميل',
      },
      delivered: DEFAULT_DELIVERED_META,
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'فحص ضمان / استبدال / ملغي',
        shortKpiLabelAr: 'ضمان / استبدال ←',
        badgeLabel: 'استبدال أو إلغاء',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبات ملغية أو فتح بها العميل تذكرة فحص أو استبدال',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلبك التقني رقم (${order.trackingCode}) وجارٍ مطابقة الموديل والملحقات بالمخزن.`,
      in_preparation: (order) =>
        `جهازك للطلب رقم (${order.trackingCode}) يخضع الآن للفحص الفني وإعداد شهادة الضمان.`,
      ready_for_pickup: (order) =>
        `طلبك رقم (${order.trackingCode}) اجتاز الفحص بنجاح وتم تغليفه بحماية الصدمات بانتظار المندوب.`,
      with_driver: (order) =>
        `شحنتك التقنية رقم (${order.trackingCode}) في النقل المؤمّن مع الكابتن ${order.driverName || ''}.`,
      delivered: (order) =>
        `تم تسليم طلبك رقم (${order.trackingCode}) وتفعيل الضمان بنجاح. نتمنى لك استخداماً موفقاً!`,
      disputed_or_cancelled: (order) =>
        `بخصوص طلبك التقني رقم (${order.trackingCode})، فريقنا الفني جاهز للمساعدة في الفحص أو الاستبدال.`,
    },
  },

  fashion_style: {
    storeType: 'fashion_style',
    departmentNameAr: 'الأزياء والعطور والمستلزمات',
    stationTitleAr: 'إدارة طلبات الأزياء والمقاسات والعطور',
    stationSubtitleAr:
      'تأكيد المقاس واللون ← التجهيز والتبخير والتغليف الأنيق ← التسليم',
    headerButtonLabelAr: 'محطة طلبات الأزياء والعطور',
    itemsSectionTitleAr: 'القطع والعطور المطلوبة بالصور',
    emptyStateTitleAr: 'لا توجد طلبات أزياء أو عطور جديدة حالياً',
    emptyStateSubtitleAr:
      'كل طلب يصل سيظهر هنا مع صور القطع لمطابقة اللون والمقاس والتجهيز الأنيق.',
    iconKey: 'shirt',
    planSummaryAr:
      'مسار مخصص للأزياء والعطور يركز على مطابقة اللون والمقاس وخلو القطع من أي عيوب قبل التغليف.',
    workflowStepsAr: [
      '1. تأكيد توفر المقاس واللون المطلوب',
      '2. فحص القطعة والكي/التعطير والتجهيز',
      '3. الوضع في حقيبة أو علبة العرض الأنيقة',
      '4. تسليم الطلب للمندوب للعميل',
    ],
    actionLabels: {
      approveAndStartAr: 'تأكيد المقاس وبدء التجهيز',
      approveAndStartShortAr: 'تأكيد المقاس',
      markReadyAr: 'جاهز في حقيبة العرض — طلب المندوب',
      markReadyShortAr: 'جاهز للعرض',
      handoverDriverAr: 'تسليم الحقيبة للمندوب',
      handoverDriverShortAr: 'تسليم للمندوب',
      rejectOrCancelAr: 'نفاد المقاس / إلغاء',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'تأكيد المقاس واللون',
        shortKpiLabelAr: 'مقاس جديد ←',
        badgeLabel: 'مراجعة المقاس',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات أزياء وعطور بانتظار تأكيد المقاس واللون بالمخزن',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'التجهيز والكي والتغليف الأنيق',
        shortKpiLabelAr: 'تجهيز القطع ←',
        badgeLabel: 'قيد التجهيز',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'مطابقة القطع وفحصها وتغليفها في حقيبة العرض',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'جاهز للتسليم والتجربة',
        shortKpiLabelAr: 'حقيبة جاهزة ←',
        badgeLabel: 'جاهز للتسليم',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'الحقيبة الأنيقة مغلفة وبانتظار استلام المندوب',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'في الطريق للعميل',
        shortKpiLabelAr: 'مع المندوب ←',
        badgeLabel: 'قيد التوصيل',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'الطلب في طريقه الآن إلى العميل',
      },
      delivered: DEFAULT_DELIVERED_META,
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'تبديل مقاس / عدم رضا / ملغي',
        shortKpiLabelAr: 'استبدال ←',
        badgeLabel: 'تبديل أو إلغاء',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبات تحتاج استبدال مقاس أو معالجة ملاحظة العميل',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلبك رقم (${order.trackingCode}) ونراجع توفر المقاس واللون المطلوبين الآن.`,
      in_preparation: (order) =>
        `تم تأكيد المقاس واللون للطلب (${order.trackingCode}) وجارٍ تجهيزه وتغليفه بأناقة.`,
      ready_for_pickup: (order) =>
        `طلبك الأنيق رقم (${order.trackingCode}) جاهز في حقيبة العرض وبانتظار استلام المندوب.`,
      with_driver: (order) =>
        `طلبك رقم (${order.trackingCode}) في طريقه إليك الآن مع المندوب ${order.driverName || ''}.`,
      delivered: (order) =>
        `تتهنى بطلبك رقم (${order.trackingCode})! يسعدنا خدمتك دائماً وفي حال رغبت باستبدال المقاس تواصل معنا.`,
      disputed_or_cancelled: (order) =>
        `بخصوص طلبك رقم (${order.trackingCode})، نسعد بخدمتك فوراً للاستبدال أو معالجة أي ملاحظة.`,
    },
  },

  craft_services: {
    storeType: 'craft_services',
    departmentNameAr: 'الورش والمهن والخدمات الميدانية',
    stationTitleAr: 'منصة جدولة وتنفيذ الخدمات والورش',
    stationSubtitleAr:
      'مراجعة الطلب والموعد ← التنفيذ/الصياغة/تجهيز العدة ← التسليم والاعتماد',
    headerButtonLabelAr: 'محطة المهام والخدمات',
    itemsSectionTitleAr: 'بنود الخدمة والقطع المطلوبة',
    emptyStateTitleAr: 'لا توجد طلبات خدمة أو أعمال ورشة حالياً',
    emptyStateSubtitleAr:
      'عند وصول حجز خدمة مهنية أو تفصيل قطعة حرفية سيظهر هنا بجميع تفاصيله وصوره.',
    iconKey: 'wrench',
    planSummaryAr:
      'مسار مهني مخصص للورش والحرفيين لجدولة المعاينة، توثيق التنفيذ، وتسليم العمل المنجز.',
    workflowStepsAr: [
      '1. مراجعة تفاصيل المهمة وتأكيد موعد التنفيذ',
      '2. العمل بالورشة أو تجهيز العدة والمواد',
      '3. الفحص النهائي وتجهيز القطعة أو الإنجاز',
      '4. التسليم المباشر أو الإرسال عبر المندوب',
    ],
    actionLabels: {
      approveAndStartAr: 'قبول المهمة وتأكيد الموعد',
      approveAndStartShortAr: 'قبول المهمة',
      markReadyAr: 'تم الإنجاز — جاهز للتسليم',
      markReadyShortAr: 'تم الإنجاز',
      handoverDriverAr: 'تسليم المنجز للمندوب / العميل',
      handoverDriverShortAr: 'تسليم العمل',
      rejectOrCancelAr: 'اعتذار / إلغاء الموعد',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'مراجعة المهمة والموعد',
        shortKpiLabelAr: 'طلب خدمة ←',
        badgeLabel: 'مراجعة المهمة',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات خدمة أو صياغة جديدة بانتظار الموافقة وتحديد الموعد',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'قيد التنفيذ والصيانة',
        shortKpiLabelAr: 'قيد التنفيذ ←',
        badgeLabel: 'جاري التنفيذ',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'المهندس أو الحرفي يعمل على تنفيذ الطلب الآن',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'مُنجز وجاهز للتسليم',
        shortKpiLabelAr: 'مُنجز وجاهز ←',
        badgeLabel: 'جاهز للتسليم',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'العمل أو القطعة منجزة بالكامل وجاهزة للتسليم النهائي',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'في الطريق للتسليم',
        shortKpiLabelAr: 'في الطريق ←',
        badgeLabel: 'قيد التسليم',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'القطعة أو الفريق في الطريق إلى موقع العميل',
      },
      delivered: {
        ...DEFAULT_DELIVERED_META,
        labelAr: 'مُنجز ومُسلّم بالكامل',
        badgeLabel: 'تم الإنجاز',
      },
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'ملاحظة تنفيذ / تعديل / ملغي',
        shortKpiLabelAr: 'تعديل / ملاحظة ←',
        badgeLabel: 'مراجعة التنفيذ',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبات بها ملاحظات تعديل أو ملغية',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلب الخدمة رقم (${order.trackingCode}) وجارٍ مراجعة التفاصيل لتأكيد التنفيذ.`,
      in_preparation: (order) =>
        `طلبك رقم (${order.trackingCode}) قيد التنفيذ والعمل الحرفي الآن وفق المواصفات.`,
      ready_for_pickup: (order) =>
        `تم إنجاز طلبك رقم (${order.trackingCode}) بالكامل وأصبح جاهزاً للتسليم.`,
      with_driver: (order) =>
        `المندوب / الفني في طريقه إليك لتسليم الطلب المنجز (${order.trackingCode}).`,
      delivered: (order) =>
        `تم إنجاز وتسليم الطلب رقم (${order.trackingCode}) بنجاح. نسعد بتقييمك لجودة عملنا!`,
      disputed_or_cancelled: (order) =>
        `بخصوص الطلب رقم (${order.trackingCode})، نتابع ملاحظتك فوراً لإجراء التعديل اللازم وإرضائك.`,
    },
  },

  wholesale_hub: {
    storeType: 'wholesale_hub',
    departmentNameAr: 'التوريد والجملة للشركات',
    stationTitleAr: 'مركز تجهيز طلبات الجملة والتوريد',
    stationSubtitleAr:
      'اعتماد الكميات ← السحب من المستودع والربط ← رصيف التحميل والنقل',
    headerButtonLabelAr: 'محطة توريد طلبات الجملة',
    itemsSectionTitleAr: 'بيان أصناف الجملة والكميات',
    emptyStateTitleAr: 'لا توجد طلبات توريد أو جملة مفتوحة حالياً',
    emptyStateSubtitleAr:
      'طلبات الكراتين والكميات التجارية ستظهر هنا بصور الأصناف وأعداد الطرود لفرز المستودع.',
    iconKey: 'boxes',
    planSummaryAr:
      'آلية تشغيل مستودعات الجملة التي تبدأ باعتماد الكميات ثم السحب من المخزن والفرز على الطبليات.',
    workflowStepsAr: [
      '1. مراجعة كميات الجملة واعتماد الفاتورة',
      '2. سحب الطرود من المستودع وعدّ الكراتين',
      '3. ربط الشحنة وتجهيزها على رصيف التحميل',
      '4. تسليم البضاعة للناقل وتوثيق البوليصة',
    ],
    actionLabels: {
      approveAndStartAr: 'اعتماد الكميات وبدء السحب',
      approveAndStartShortAr: 'بدء السحب',
      markReadyAr: 'جاهز على رصيف التحميل',
      markReadyShortAr: 'على الرصيف',
      handoverDriverAr: 'تأكيد التحميل للناقل التجاري',
      handoverDriverShortAr: 'تحميل للناقل',
      rejectOrCancelAr: 'عجز مخزون / إلغاء',
    },
    stageMeta: {
      all: DEFAULT_ALL_META,
      pending_approval: {
        id: 'pending_approval',
        labelAr: 'اعتماد طلب التوريد',
        shortKpiLabelAr: 'طلبية جملة ←',
        badgeLabel: 'مراجعة الكميات',
        bgLight: 'bg-amber-50',
        borderLight: 'border-amber-200',
        textColor: 'text-amber-800',
        descriptionAr: 'طلبات جملة بانتظار التحقق من توفر الكميات بالمستودع',
      },
      in_preparation: {
        id: 'in_preparation',
        labelAr: 'سحب وفرز في المستودع',
        shortKpiLabelAr: 'بالمستودع ←',
        badgeLabel: 'جرد بالمستودع',
        bgLight: 'bg-orange-50',
        borderLight: 'border-orange-200',
        textColor: 'text-orange-800',
        descriptionAr: 'سحب الطرود من المستودع ومطابقة الأعداد والربط',
      },
      ready_for_pickup: {
        id: 'ready_for_pickup',
        labelAr: 'جاهز على رصيف التحميل',
        shortKpiLabelAr: 'بانتظار الناقل ←',
        badgeLabel: 'على رصيف التحميل',
        bgLight: 'bg-blue-50',
        borderLight: 'border-blue-200',
        textColor: 'text-blue-800',
        descriptionAr: 'الطرود مرقمة ومجهزة على الرصيف بانتظار شاحنة/مركبة النقل',
      },
      with_driver: {
        id: 'with_driver',
        labelAr: 'شحنة جملة في الطريق',
        shortKpiLabelAr: 'بالشحن ←',
        badgeLabel: 'في النقل التجاري',
        bgLight: 'bg-indigo-50',
        borderLight: 'border-indigo-200',
        textColor: 'text-indigo-800',
        descriptionAr: 'تم التحميل والناقلة متجهة لمخازن العميل',
      },
      delivered: {
        ...DEFAULT_DELIVERED_META,
        labelAr: 'تم التوريد والاستلام',
        badgeLabel: 'تم التوريد',
      },
      disputed_or_cancelled: {
        id: 'disputed_or_cancelled',
        labelAr: 'عجز كمية / اعتراض / ملغي',
        shortKpiLabelAr: 'مطابقة / إلغاء ←',
        badgeLabel: 'اعتراض توريد',
        bgLight: 'bg-rose-50',
        borderLight: 'border-rose-200',
        textColor: 'text-rose-800',
        descriptionAr: 'طلبيات ملغية أو ورد عليها اعتراض كمية عند الاستلام',
      },
    },
    whatsAppTemplates: {
      pending_approval: (order) =>
        `تلقينا طلبية التوريد رقم (${order.trackingCode}) ونراجع أرصدة المستودع للاعتماد فوراً.`,
      in_preparation: (order) =>
        `بدأنا سحب وفرز طرود الطلبية رقم (${order.trackingCode}) داخل المستودع.`,
      ready_for_pickup: (order) =>
        `الطلبية رقم (${order.trackingCode}) مرقمة وجاهزة على رصيف التحميل بانتظار الناقل.`,
      with_driver: (order) =>
        `تم تحميل الطلبية (${order.trackingCode}) مع الناقل ${order.driverName || ''} وهي في طريقها إليكم.`,
      delivered: (order) =>
        `تم توريد وتسليم الطلبية رقم (${order.trackingCode}) بنجاح. نشكركم على الثقة والشراكة!`,
      disputed_or_cancelled: (order) =>
        `بخصوص الطلبية رقم (${order.trackingCode})، نراجع معكم كميات التوريد لمعالجة أي فرق فوراً.`,
    },
  },
};

export function inferStoreBusinessType(
  store?: Partial<StoreVendor> | null
): StoreBusinessType {
  if (!store) return 'retail_market';
  if (store.storeType && store.storeType in STORE_ORDER_PLANS) {
    return store.storeType;
  }
  if (store.vendorType === 'craftsman') {
    return 'craft_services';
  }
  const haystack = `${store.category || ''} ${store.subCategory || ''} ${store.name || ''}`.toLowerCase();
  if (
    /مطعم|مطبخ|مندي|شواي|مأكول|كافيه|قهوة|فطور|مشويات|وجبات|بيتزا|بروست|معصوب|عصائر|مخبز/.test(
      haystack
    )
  ) {
    return 'restaurant_cafe';
  }
  if (/بن |البن|عسل|دوعن|سدر|هدايا|بخور|تمور|تحميص/.test(haystack)) {
    return 'boutique_luxury';
  }
  if (
    /إلكترون|الكترون|طاقة شمس|شمسية|جوال|هواتف|حاسوب|كمبيوتر|بطاري|لابتوب|أجهزة|تقن/.test(
      haystack
    )
  ) {
    return 'tech_hardware';
  }
  if (/أزياء|ازياء|ملابس|عطور|موضة|فستان|عباي|أحذية|إكسسوار|ساعات/.test(haystack)) {
    return 'fashion_style';
  }
  if (/جملة|توريد|شركات|مستودع|موزع/.test(haystack)) {
    return 'wholesale_hub';
  }
  if (/ورشة|صيانة|حرف|عقيق|خناجر|نجار|سباك|كهرب|مقاول/.test(haystack)) {
    return 'craft_services';
  }
  return 'retail_market';
}

export function resolveStoreOrderPlan(
  storeOrType?: Partial<StoreVendor> | StoreBusinessType | null
): StoreDepartmentOrderPlan {
  if (typeof storeOrType === 'string' && storeOrType in STORE_ORDER_PLANS) {
    return STORE_ORDER_PLANS[storeOrType];
  }
  const inferred = inferStoreBusinessType(
    typeof storeOrType === 'object' ? storeOrType : undefined
  );
  return STORE_ORDER_PLANS[inferred];
}

export function resolveOrderStationStage(order: PlatformOrder): StationStageKey {
  if (order.disputeStatus === 'open' || order.status === 'cancelled') {
    return 'disputed_or_cancelled';
  }
  switch (order.status) {
    case 'pending_review':
      return 'pending_approval';
    case 'merchant_confirmed':
      return 'in_preparation';
    case 'awaiting_driver':
    case 'driver_assigned':
      return 'ready_for_pickup';
    case 'picked_up':
    case 'in_transit':
      return 'with_driver';
    case 'delivered':
      return 'delivered';
    default:
      return 'pending_approval';
  }
}

export function getStationStageMeta(
  stage: StationStageKey,
  storeOrType?: Partial<StoreVendor> | StoreBusinessType | null
): StationStageMeta {
  const plan = resolveStoreOrderPlan(storeOrType);
  return plan.stageMeta[stage] || plan.stageMeta.all;
}

export function getOrderStationStageLabels(
  order: PlatformOrder,
  stage: StationStageKey,
  storeOrType?: Partial<StoreVendor> | StoreBusinessType | null
): { labelAr: string; badgeLabel: string; isPickup: boolean } {
  const meta = getStationStageMeta(stage, storeOrType);
  const isPickup = isStorePickupOrder(order);
  if (!isPickup) {
    return { labelAr: meta.labelAr, badgeLabel: meta.badgeLabel, isPickup: false };
  }
  switch (stage) {
    case 'in_preparation':
      return {
        labelAr: 'قيد التجهيز للاستلام من المتجر',
        badgeLabel: 'يُجهّز للاستلام المباشر',
        isPickup: true,
      };
    case 'ready_for_pickup':
      return {
        labelAr: 'جاهز للاستلام المباشر من المتجر',
        badgeLabel: 'جاهز للاستلام من المتجر',
        isPickup: true,
      };
    case 'delivered':
      return {
        labelAr: 'تم التسليم للعميل في المتجر',
        badgeLabel: 'تم التسليم للعميل',
        isPickup: true,
      };
    default:
      return { labelAr: meta.labelAr, badgeLabel: meta.badgeLabel, isPickup: true };
  }
}

export function calculateOrderAgeMinutes(
  createdAtStr?: string,
  nowMs = Date.now()
): number {
  if (!createdAtStr) return 0;
  const created = new Date(createdAtStr).getTime();
  if (!Number.isFinite(created) || created <= 0) return 0;
  const diffMs = Math.max(0, nowMs - created);
  return Math.floor(diffMs / (1000 * 60));
}

export function formatOrderAgeAr(minutes: number): { text: string; urgent: boolean } {
  if (minutes < 1) return { text: 'الآن (جديد جداً)', urgent: true };
  if (minutes < 60) {
    return {
      text: `منذ ${minutes} دقيقة`,
      urgent: minutes > 20,
    };
  }
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return {
    text: `منذ ${hours} س و ${remMin} د`,
    urgent: true,
  };
}

export function buildWhatsAppCustomerMessage(
  order: PlatformOrder,
  storeName: string,
  stage: StationStageKey,
  storeOrType?: Partial<StoreVendor> | StoreBusinessType | null
): string {
  const cleanPhone = (order.customerPhone || '').replace(/\D/g, '');
  const prefix = cleanPhone.startsWith('967')
    ? cleanPhone
    : `967${cleanPhone.replace(/^0+/, '')}`;

  const plan = resolveStoreOrderPlan(storeOrType);
  let statusText = '';
  if (isStorePickupOrder(order) && stage !== 'all') {
    switch (stage) {
      case 'pending_approval':
        statusText = `تلقينا طلب الاستلام المباشر رقم (${order.trackingCode}) ونراجع تفاصيله للبدء فوراً.`;
        break;
      case 'in_preparation':
        statusText = `بدأنا تجهيز طلبك رقم (${order.trackingCode}) للاستلام المباشر من المتجر وسنبلغك فور جاهزيته.`;
        break;
      case 'ready_for_pickup':
        statusText = `طلبك رقم (${order.trackingCode}) أصبح جاهزاً للاستلام المباشر من مقر متجر "${storeName}" (${order.pickupGovernorate} - ${order.pickupDistrict}).`;
        break;
      case 'delivered':
        statusText = `تم تسليم طلبك رقم (${order.trackingCode}) من مقر المتجر بنجاح. شكراً لتسوقك معنا!`;
        break;
      default:
        statusText = plan.whatsAppTemplates[stage]
          ? plan.whatsAppTemplates[stage](order)
          : `بخصوص طلبك رقم (${order.trackingCode}).`;
    }
  } else if (stage !== 'all' && plan.whatsAppTemplates[stage]) {
    statusText = plan.whatsAppTemplates[stage](order);
  } else {
    statusText = `بخصوص طلبك رقم (${order.trackingCode}).`;
  }

  const message = `مرحباً ${order.customerName}، من متجر "${storeName}": ${statusText}`;
  return `https://wa.me/${prefix}?text=${encodeURIComponent(message)}`;
}

export function resolveOrderItemImage(
  item: OrderItem,
  products: ProductItem[] = []
): string | undefined {
  if (item.image && item.image.trim()) {
    return item.image.trim();
  }
  const byId = products.find((p) => p.id === item.productId);
  if (byId?.image && byId.image.trim()) {
    return byId.image.trim();
  }
  const normTitle = item.title.trim().toLowerCase();
  const byTitle = products.find(
    (p) => p.title.trim().toLowerCase() === normTitle
  );
  if (byTitle?.image && byTitle.image.trim()) {
    return byTitle.image.trim();
  }
  return undefined;
}

export function resolveOrderItemUnitLabel(
  item: OrderItem,
  products: ProductItem[] = []
): string | undefined {
  if (item.unitLabel && item.unitLabel.trim()) {
    return item.unitLabel.trim();
  }
  const byId = products.find((p) => p.id === item.productId);
  if (byId?.unitLabel && byId.unitLabel.trim()) {
    return byId.unitLabel.trim();
  }
  const normTitle = item.title.trim().toLowerCase();
  const byTitle = products.find(
    (p) => p.title.trim().toLowerCase() === normTitle
  );
  return byTitle?.unitLabel?.trim() || undefined;
}

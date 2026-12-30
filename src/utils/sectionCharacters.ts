import type { PlatformSectionId } from '../types/platform';

export type ExpressiveMascotId =
  | 'delivery_scooter'
  | 'shopping_cart'
  | 'merchant_shopkeeper'
  | 'tracking_package'
  | 'transport_van'
  | 'doctor_clinic'
  | 'craftsman_hero'
  | 'realestate_guide'
  | 'haraj_host'
  | 'admin_strategist';

export type CharacterSectionKey =
  | PlatformSectionId
  | 'easy_mode'
  | 'auth'
  | 'pending';

export type CharacterMoodState =
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'HAPPY';

export interface CharacterQuickPrompt {
  id: string;
  label: string;
  prompt: string;
  guestReply: string;
}

export interface SectionCharacterProfile {
  section: CharacterSectionKey;
  mascotId: ExpressiveMascotId;
  nameAr: string;
  roleAr: string;
  greetingAr: string;
  accentHex: string;
  ringHex: string;
  quickPrompts: CharacterQuickPrompt[];
}

export const ALL_EXPRESSIVE_MASCOT_IDS: readonly ExpressiveMascotId[] = [
  'delivery_scooter',
  'shopping_cart',
  'merchant_shopkeeper',
  'tracking_package',
  'transport_van',
  'doctor_clinic',
  'craftsman_hero',
  'realestate_guide',
  'haraj_host',
  'admin_strategist',
];

export const SECTION_CHARACTER_PROFILES: Record<
  CharacterSectionKey,
  SectionCharacterProfile
> = {
  storefront: {
    section: 'storefront',
    mascotId: 'shopping_cart',
    nameAr: 'يوسف المتسوق',
    roleAr: 'دليل التسوق والعروض',
    greetingAr: 'أهلاً بك! اختر منتجاتك من أي محافظة وسأفصل لك الشحن والسائقين تلقائياً.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'store-multi',
        label: 'توصيل من أكثر من محافظة',
        prompt: 'اشرح لي كيف يتم حساب سعر التوصيل وتعيين السائقين عند طلب منتجات من محافظات مختلفة في سلة واحدة.',
        guestReply: 'عند إضافة منتجات من محافظات أو متاجر مختلفة، يفصل المتجر رسوم التوصيل لكل شحنة ويعين سائقاً مستقلاً لكل متجر.',
      },
      {
        id: 'store-escrow',
        label: 'كيف يحميني فحص الصندوق؟',
        prompt: 'كيف تعمل حماية الطلب وفحص الصندوق لمدة 24 ساعة قبل تحويل المبلغ للتاجر؟',
        guestReply: 'يبقى مبلغك محفوظاً ولا يصل للتاجر إلا بعد استلامك بالرمز وفحص الصندوق خلال 24 ساعة.',
      },
      {
        id: 'store-budget',
        label: 'اقترح لي عروضاً مميزة',
        prompt: 'اقترح لي أفضل المتاجر والمنتجات المتوفرة حالياً بأسعار مناسبة.',
        guestReply: 'تصفح أقسام البن اليمني، العسل، الأزياء، والتموينات وسأساعدك بمقارنة الأسعار فور تسجيل الدخول.',
      },
    ],
  },
  transport: {
    section: 'transport',
    mascotId: 'transport_van',
    nameAr: 'الكابتن سالم',
    roleAr: 'مرشد النقل والشحن المباشر',
    greetingAr: 'جاهز لنقل أغراضك وطرودك بين الأحياء والمحافظات بأمان وسرعة!',
    accentHex: '#0E7C5B',
    ringHex: '#F59E0B',
    quickPrompts: [
      {
        id: 'tr-fee',
        label: 'كيف يُحسب سعر النقل؟',
        prompt: 'كيف يتم احتساب تكلفة رحلة النقل المباشر حسب المسافة وحجم الحمولة؟',
        guestReply: 'يُحتسب السعر وفق موقع الاستلام والتسليم ونوع المركبة المناسبة، ويظهر لك قبل تأكيد الطلب.',
      },
      {
        id: 'tr-safe',
        label: 'هل يوجد رمز استلام؟',
        prompt: 'كيف أضمن سلامة الطرد أثناء النقل المباشر حتى تسليمه للمستلم؟',
        guestReply: 'كل شحنة تحصل على رمز تسليم خاص لا يظهر للمستلم إلا عند الفحص والتسليم.',
      },
      {
        id: 'tr-types',
        label: 'أنواع المركبات المتاحة',
        prompt: 'ما أنواع المركبات المتاحة للنقل السريع أو نقل الأثاث والطرود الكبيرة؟',
        guestReply: 'نوفر دراجات سريعة للطرود الصغيرة، وسيارات بيك أب وفانات لنقل البضائع والأثاث.',
      },
    ],
  },
  haraj: {
    section: 'haraj',
    mascotId: 'haraj_host',
    nameAr: 'أبو طارق الحراج',
    roleAr: 'منظم المزادات والبيع المباشر',
    greetingAr: 'حياك الله في الحراج! زايد بثقة أو اعرض سلعتك بضمان التوثيق.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'hr-sell',
        label: 'كيف أعرض سلعة للبيع؟',
        prompt: 'ما هي خطوات نشر إعلان ناجح في الحراج مع تحديد السعر والمحافظة؟',
        guestReply: 'أضف صوراً واضحة، واختر المحافظة، وحدد السعر أو خيار السوم، ثم انشر الإعلان للمشترين.',
      },
      {
        id: 'hr-safe',
        label: 'نصائح الشراء الآمن',
        prompt: 'ما أهم نصائح فحص السلعة والتفاوض الآمن داخل الحراج؟',
        guestReply: 'افحص السلعة جيداً قبل إتمام التحويل وتأكد من مطابقة المواصفات للوصف والصور.',
      },
      {
        id: 'hr-deals',
        label: 'ابحث لي عن صفقات',
        prompt: 'اقترح لي أفضل الإعلانات والصفقات النشطة حالياً في الحراج.',
        guestReply: 'يمكنك تصفية الإعلانات حسب المحافظة والفئة للوصول إلى أقرب العروض المناسبة لك.',
      },
    ],
  },
  real_estate: {
    section: 'real_estate',
    mascotId: 'realestate_guide',
    nameAr: 'المهندس عمار',
    roleAr: 'مستشار العقارات والمعاينة',
    greetingAr: 'مرحباً بك! أساعدك في العثور على سكنك أو استثمارك العقاري المناسب.',
    accentHex: '#0E7C5B',
    ringHex: '#C59B3B',
    quickPrompts: [
      {
        id: 're-filter',
        label: 'إيجار أو تمليك؟',
        prompt: 'كيف أقارن بين خيارات الإيجار والتمليك في المحافظة التي أبحث فيها؟',
        guestReply: 'استخدم فلاتر المحافظة ونوع العقد ونطاق السعر للوصول إلى العقارات الملائمة لميزانيتك.',
      },
      {
        id: 're-visit',
        label: 'خطوات معاينة العقار',
        prompt: 'ما هي أهم النقاط التي يجب التحقق منها عند معاينة شقة أو أرض؟',
        guestReply: 'تحقق من البصيرة أو الوثائق، وتوفر الماء والكهرباء والطاقة الشمسية، وموقع الخدمات القريبة.',
      },
      {
        id: 're-list',
        label: 'اعرض عقارك',
        prompt: 'كيف أضيف عرض عقار جديد مع تفاصيل المساحة والغرف والموقع؟',
        guestReply: 'ادخل إلى إضافة إعلان عقاري وارفع الصور والمواصفات ليظهر للمهتمين فوراً.',
      },
    ],
  },
  healthcare: {
    section: 'healthcare',
    mascotId: 'doctor_clinic',
    nameAr: 'د. ليلى',
    roleAr: 'منسقة الرعاية الصحية والمواعيد',
    greetingAr: 'سلامتك أولاً! أساعدك في حجز الأطباء والتعرف على الخدمات الصحية.',
    accentHex: '#0E7C5B',
    ringHex: '#38BDF8',
    quickPrompts: [
      {
        id: 'hc-book',
        label: 'كيف أحجز موعداً؟',
        prompt: 'اشرح لي خطوات حجز موعد مع طبيب متخصص من خلال المنصة.',
        guestReply: 'اختر التخصص والمحافظة، ثم اختر الطبيب والموعد المتاح لتأكيد الحجز مباشرة.',
      },
      {
        id: 'hc-pharm',
        label: 'الخدمات والصيدليات',
        prompt: 'كيف أعثر على أقرب عيادة أو خدمة رعاية صحية متاحة الآن؟',
        guestReply: 'صفِّ النتائج حسب المحافظة والتخصص لعرض العيادات المتاحة وأرقام التواصل.',
      },
      {
        id: 'hc-prep',
        label: 'تجهيز زيارة الطبيب',
        prompt: 'ما البيانات التي يُنصح بتجهيزها قبل مراجعة الطبيب؟',
        guestReply: 'جهّز قائمة الأدوية الحالية، الفحوصات السابقة، وملخص الأعراض لتسهيل التشخيص.',
      },
    ],
  },
  jobs: {
    section: 'jobs',
    mascotId: 'admin_strategist',
    nameAr: 'الأستاذة سارة',
    roleAr: 'مستشارة الوظائف والمسار المهني',
    greetingAr: 'أهلاً بك! لنعثر معاً على فرصتك الوظيفية أو نجهز إعلان التوظيف المثالي.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'jb-apply',
        label: 'كيف أقدم على وظيفة؟',
        prompt: 'ما أفضل طريقة للتقديم على الوظائف وزيادة فرص القبول؟',
        guestReply: 'اختر الوظيفة المناسبة لخبرتك، وأضف نبذة واضحة عن مهاراتك ووسيلة تواصل فعالة.',
      },
      {
        id: 'jb-post',
        label: 'نشر فرصة عمل',
        prompt: 'كيف أصيغ إعلان وظيفة احترافي يجذب الكفاءات المناسبة؟',
        guestReply: 'حدد المسمى الوظيفي، المهام الرئيسية، المحافظة، وساعات العمل والراتب المتوقع.',
      },
      {
        id: 'jb-tips',
        label: 'تجهيز المقابلة',
        prompt: 'أعطني 3 نصائح سريعة للنجاح في مقابلة العمل.',
        guestReply: 'ادرس طبيعة الجهة، حضّر أمثلة عملية لإنجازاتك، والتزم بالموعد والوضوح في إجاباتك.',
      },
    ],
  },
  tracking: {
    section: 'tracking',
    mascotId: 'tracking_package',
    nameAr: 'نورة المتابعة',
    roleAr: 'مرشدة تتبع الشحنات والرموز',
    greetingAr: 'شحنتك تحت عيننا! أساعِدك في متابعة كل سائق ورمز استلام لحظياً.',
    accentHex: '#0E7C5B',
    ringHex: '#10B981',
    quickPrompts: [
      {
        id: 'tk-status',
        label: 'ما حالة طلباتي الآن؟',
        prompt: 'ما حالة طلباتي الأخيرة وما هي رموز الاستلام النشطة لكل شحنة؟',
        guestReply: 'اختر أي طلب من القائمة لمشاهدة خط سير الشحنة، موقع السائق، ورمز الاستلام.',
      },
      {
        id: 'tk-code',
        label: 'متى أعطي السائق الرمز؟',
        prompt: 'متى يجب علي تسليم رمز الاستلام OTP للكابتن عند الباب؟',
        guestReply: 'لا تسلّم رمز الاستلام للكابتن إلا بعد استلام الطلب والتأكد من سلامة الصندوق.',
      },
      {
        id: 'tk-multi',
        label: 'تتبع أكثر من سائق',
        prompt: 'إذا طلبت من محافظتين كيف أتابع كل سائق بشكل منفصل؟',
        guestReply: 'كل متجر يُنشئ شحنة مستقلة برقم طلب وسائق خاص بها لتتابع كل مسار بوضوح.',
      },
    ],
  },
  driver: {
    section: 'driver',
    mascotId: 'delivery_scooter',
    nameAr: 'الكابتن رامي',
    roleAr: 'رفيق الكابتن والمهام اليومية',
    greetingAr: 'جاهز للانطلاق يا كابتن؟ لنرتّب طلباتك وعهدتك المالية بسهولة!',
    accentHex: '#DC2626',
    ringHex: '#F59E0B',
    quickPrompts: [
      {
        id: 'dr-custody',
        label: 'متابعة عهدتي النقدية',
        prompt: 'ما هو وضع عهدتي النقدية الحالية والسقف المسموح به لتسليم الطلبات؟',
        guestReply: 'تظهر عهدتك النقدية في أعلى البوابة؛ عند الاقتراب من السقف استخدم التسوية أو الدفع الرقمي.',
      },
      {
        id: 'dr-accept',
        label: 'ترتيب المهام الجاهزة',
        prompt: 'اقترح لي أفضل طريقة لقبول وتنفيذ الطلبات القريبة مني بكفاءة.',
        guestReply: 'ابدأ بالمهام الجاهزة في منطقتك وتحقق من رقم المستلم وموقع الخريطة قبل الانطلاق.',
      },
      {
        id: 'dr-otp',
        label: 'إتمام التسليم بالرمز',
        prompt: 'كيف أوثق تسليم الطلب عبر رمز OTP دون أخطاء؟',
        guestReply: 'بعد تسليم الشحنة للعميل اطلب رمز الاستلام وأدخله في بطاقة المهمة لتأكيد الإغلاق.',
      },
    ],
  },
  merchant: {
    section: 'merchant',
    mascotId: 'merchant_shopkeeper',
    nameAr: 'الحاج فؤاد',
    roleAr: 'مساعد التاجر وتجهيز الطلبات',
    greetingAr: 'رزقك مبارك! أتابع معك الطلبات الجديدة وتجهيز الصناديق والمخزون.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'mc-prep',
        label: 'خطوات تجهيز الطلب',
        prompt: 'ما هي خطوات تأكيد وتجهيز الطلب الجديد لتسليمه للكابتن بسرعة؟',
        guestReply: 'راجع الأصناف، جهّز الصندوق مغلقاً، ثم اضغط جاهز للاستلام لإشعار الكابتن.',
      },
      {
        id: 'mc-pickup',
        label: 'طلبات بدون توصيل',
        prompt: 'كيف أتعامل مع طلب استلام من المتجر بدون توصيل سائق؟',
        guestReply: 'طلبات الاستلام من المتجر لا تنتظر سائقاً؛ جهّزها وسلّمها مباشرة للعميل بالرمز.',
      },
      {
        id: 'mc-sales',
        label: 'تحسين مبيعات المتجر',
        prompt: 'اقترح لي أفكاراً سريعة لزيادة طلبات متجري وجذب عملاء جدد.',
        guestReply: 'أضف صوراً واضحة لمنتجاتك، حافظ على توفر المخزون، وحدّث الأسعار والعروض باستمرار.',
      },
    ],
  },
  business: {
    section: 'business',
    mascotId: 'merchant_shopkeeper',
    nameAr: 'الحاج فؤاد',
    roleAr: 'مستشار المحاسبة والأعمال',
    greetingAr: 'لنظبط دفاتر متجرك، التدفق النقدي، والتقارير المالية بدقة عالية!',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'bs-profit',
        label: 'ملخص الأرباح والمصاريف',
        prompt: 'أعطني ملخصاً سريعاً لأداء المبيعات والمصروفات وصافي الربح الحالي.',
        guestReply: 'توضح تبويبات المحاسبة إجمالي المبيعات، المصاريف، والعمولات مع إمكانية التصدير.',
      },
      {
        id: 'bs-stock',
        label: 'مراقبة المخزون الحرج',
        prompt: 'كيف أتابع المنتجات التي أوشكت على النفاد وأعيد طلبها؟',
        guestReply: 'تحقق من تنبيهات الكميات المنخفضة وحدّث أرصدة المخزون قبل نفاد الأكثر مبيعاً.',
      },
      {
        id: 'bs-invoice',
        label: 'إدارة الفواتير والآجل',
        prompt: 'ما أفضل ممارسة لتنظيم فواتير العملاء الآجلين وتحصيلها في وقتها؟',
        guestReply: 'سجّل كل دفعة فور استلامها وراجع كشف الذمم المدينة أسبوعياً.',
      },
    ],
  },
  craftsman: {
    section: 'craftsman',
    mascotId: 'craftsman_hero',
    nameAr: 'الأسطى ماجد',
    roleAr: 'منسق الحرفيين والصيانة المنزلية',
    greetingAr: 'الأدوات جاهزة! أساعِدك في تنظيم طلبات الصيانة وعروض الأسعار.',
    accentHex: '#0E7C5B',
    ringHex: '#F59E0B',
    quickPrompts: [
      {
        id: 'cr-quote',
        label: 'تقديم عرض سعر دقيق',
        prompt: 'كيف أكتب عرض سعر واضح لعميل يطلب خدمة صيانة منزلية؟',
        guestReply: 'اذكر تكلفة العمل، المواد المطلوبة إن وجدت، والمدة المتوقعة لإنجاز المهمة.',
      },
      {
        id: 'cr-jobs',
        label: 'إدارة المواعيد اليومية',
        prompt: 'كيف أرتب مواعيد زيارات الصيانة بحيث لا تتعارض بين الأحياء؟',
        guestReply: 'اجمع الطلبات القريبة جغرافياً في نفس الفترة الزمنية وفعّل تأكيد الموعد مسبقاً.',
      },
      {
        id: 'cr-trust',
        label: 'رفع تقييم العملاء',
        prompt: 'ما الذي يجعل العميل يعطيني تقييم 5 نجوم بعد إنهاء الخدمة؟',
        guestReply: 'الالتزام بالموعد، نظافة مكان العمل، والشرح الصادق لتفاصيل الإصلاح.',
      },
    ],
  },
  medical: {
    section: 'medical',
    mascotId: 'doctor_clinic',
    nameAr: 'د. ليلى',
    roleAr: 'مرشدة البوابة الطبية والمختبرات',
    greetingAr: 'أهلاً بك في البوابة الطبية! لنتابع المواعيد والطلبات الطبية بدقة.',
    accentHex: '#0E7C5B',
    ringHex: '#38BDF8',
    quickPrompts: [
      {
        id: 'md-schedule',
        label: 'تنظيم جدول العيادة',
        prompt: 'كيف أنظم جدول الحجوزات الطبية لتقليل أوقات انتظار المراجعين؟',
        guestReply: 'حدد فترات واضحة لكل تخصص وأكّد المواعيد القادمة لتسهيل تدفق المراجعين.',
      },
      {
        id: 'md-orders',
        label: 'متابعة الطلبات الطبية',
        prompt: 'كيف أراجع طلبات المراجعين والفحوصات المسندة للمركز؟',
        guestReply: 'افتح قائمة الطلبات النشطة لتحديث حالة كل موعد أو فحص مباشرة.',
      },
      {
        id: 'md-guide',
        label: 'توجيه المرضى',
        prompt: 'ما الإرشادات السريعة التي تفيد المريض قبل الحضور للعيادة؟',
        guestReply: 'اطلب من المريض إحضار السجل الطبي أو الوصفات السابقة لتسريع الخدمة.',
      },
    ],
  },
  doctor: {
    section: 'doctor',
    mascotId: 'doctor_clinic',
    nameAr: 'د. ليلى',
    roleAr: 'مساعدة الطبيب وإدارة الحالات',
    greetingAr: 'يوم عمل موفق يا دكتور! أساعدك في متابعة حجوزاتك وملاحظات العيادة.',
    accentHex: '#0E7C5B',
    ringHex: '#38BDF8',
    quickPrompts: [
      {
        id: 'doc-today',
        label: 'جدول حجوزات اليوم',
        prompt: 'ساعدني في مراجعة أولويات مواعيد اليوم والحالات المنتظرة.',
        guestReply: 'تظهر قائمة مواعيدك مرتبة زمنياً لبدء الاستشارة وتحديث الحالة بضغطة واحدة.',
      },
      {
        id: 'doc-hours',
        label: 'تحديث أوقات الدوام',
        prompt: 'كيف أعدّل أوقات التوفر والحجز المباشر في عيادتي؟',
        guestReply: 'من إعدادات العيادة يمكنك فتح أو إغلاق الفترات اليومية حسب جدولك.',
      },
      {
        id: 'doc-follow',
        label: 'متابعة ما بعد الكشف',
        prompt: 'ما أفضل صيغة مختصرة لإرشاد المريض للمتابعة بعد الكشف؟',
        guestReply: 'وضّح موعد المراجعة القادم، الالتزام بالعلاج، وأهم الأعراض التي تستدعي التواصل.',
      },
    ],
  },
  admin: {
    section: 'admin',
    mascotId: 'admin_strategist',
    nameAr: 'الأستاذة سارة',
    roleAr: 'مستشارة العمليات ولوحة التحكم',
    greetingAr: 'مرحباً بالإدارة! لنراقب العمليات الحية، النزاعات، وإعدادات المنصة.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'ad-ops',
        label: 'مؤشرات العمليات الحية',
        prompt: 'أعطني ملخصاً عن حالة الطلبات النشطة والسائقين والنزاعات المفتوحة الآن.',
        guestReply: 'راجع لوحة العمليات الحية للاطلاع على توزيع الشحنات وأي طلب يحتاج تدخلاً سريعاً.',
      },
      {
        id: 'ad-themes',
        label: 'تحديث الواجهات للجميع',
        prompt: 'كيف أتأكد من حفظ إعدادات الثيم والواجهات لجميع المستخدمين بشكل صحيح؟',
        guestReply: 'بعد اختيار التصميم اضغط حفظ الإعدادات ليتم مزامنتها لجميع المستخدمين فوراً.',
      },
      {
        id: 'ad-dispute',
        label: 'مراجعة النزاعات العالقة',
        prompt: 'ما الإجراء السريع لفض نزاع بين عميل وتاجر مع حماية الرصيد المحجوز؟',
        guestReply: 'افتح مركز النزاعات لمراجعة رمز التسليم وأدلة الفحص قبل إصدار قرار التحويل أو الإرجاع.',
      },
    ],
  },
  easy_mode: {
    section: 'easy_mode',
    mascotId: 'delivery_scooter',
    nameAr: 'الكابتن رامي',
    roleAr: 'مساعد الوضع المبسط',
    greetingAr: 'أهلاً بك! اختر ماذا تريد اليوم وسأوجهك بخطوات كبيرة وواضحة.',
    accentHex: '#0E7C5B',
    ringHex: '#F59E0B',
    quickPrompts: [
      {
        id: 'ez-buy',
        label: 'أريد الشراء الآن',
        prompt: 'وجّهني بأسلوب سهل وبسيط لكيفية اختيار منتج وإتمام الطلب.',
        guestReply: 'اضغط بطاقة الشراء الكبيرة، اختر ما تحتاجه، وأكمل الطلب في خطوتين واضحتين.',
      },
      {
        id: 'ez-track',
        label: 'أين طلبي؟',
        prompt: 'اشرح لي ببساطة كيف أعرف مكان طلبي الحالي ومتى يصل.',
        guestReply: 'اضغط بطاقة تتبع طلبي لتظهر لك حالة الشحنة واسم السائق مباشرة.',
      },
      {
        id: 'ez-help',
        label: 'أحتاج مساعدة سريعة',
        prompt: 'أريد شرحاً مختصراً لكل خيارات الشاشة الرئيسية المبسطة.',
        guestReply: 'الشاشة تجمع لك الشراء، النقل، التتبع، والصيانة بأزرار واضحة وسهلة الضغط.',
      },
    ],
  },
  auth: {
    section: 'auth',
    mascotId: 'shopping_cart',
    nameAr: 'يوسف المضيف',
    roleAr: 'مرحب بك في كنز اليمن',
    greetingAr: 'نورت المنصة! سجّل دخولك لتبدأ التسوق، التتبع، والحديث مع كل شخصية.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'au-start',
        label: 'ماذا أستطيع فعله هنا؟',
        prompt: 'عرّفني بإيجاز على أقسام منصة كنز اليمن وكيف أستفيد منها.',
        guestReply: 'يمكنك التسوق من جميع المحافظات، طلب نقل مباشر، تصفح العقارات والحراج، وحجز الأطباء.',
      },
      {
        id: 'au-role',
        label: 'هل أنضم كتاجر أو سائق؟',
        prompt: 'كيف أسجل حساب تاجر أو سائق أو حرفي في المنصة؟',
        guestReply: 'اختر إنشاء حساب جديد وحدد نوع الحساب المناسب وسنفعله لك بعد المراجعة.',
      },
      {
        id: 'au-safe',
        label: 'كيف تحمون معاملاتي؟',
        prompt: 'اشرح لي ضمان فحص الصندوق وأمان الدفع داخل كنز اليمن.',
        guestReply: 'كل طلب محمي برمز استلام خاص وفحص صندوق لمدة 24 ساعة قبل التحويل النهائي.',
      },
    ],
  },
  pending: {
    section: 'pending',
    mascotId: 'admin_strategist',
    nameAr: 'الأستاذة سارة',
    roleAr: 'متابعة تفعيل الحساب',
    greetingAr: 'طلبك قيد المراجعة بعناية! أساعدك في معرفة الخطوة التالية.',
    accentHex: '#0E7C5B',
    ringHex: '#D4A843',
    quickPrompts: [
      {
        id: 'pd-time',
        label: 'متى يتم تفعيل حسابي؟',
        prompt: 'كم يستغرق عادة مراجعة وتفعيل حساب التاجر أو السائق؟',
        guestReply: 'تراجع الإدارة الطلبات بشكل مستمر لتفعيل الحساب فور التحقق من البيانات الأساسية.',
      },
      {
        id: 'pd-prep',
        label: 'ماذا أجهز قبل التفعيل؟',
        prompt: 'ما البيانات المهمة التي تنصحني بتجهيزها لبدء العمل فور التفعيل؟',
        guestReply: 'جهّز صور منتجاتك أو مركبتك ومعلومات التواصل الواضحة لتنطلق بسرعة.',
      },
      {
        id: 'pd-browse',
        label: 'هل أتصفح المتجر الآن؟',
        prompt: 'هل يمكنني تصفح الأقسام الأخرى أثناء انتظار التفعيل؟',
        guestReply: 'بالتأكيد يمكنك الاطلاع على حالة الطلب أو التواصل مع الإدارة عند الحاجة.',
      },
    ],
  },
};

export function getSectionCharacter(
  section?: string | null
): SectionCharacterProfile {
  if (!section) return SECTION_CHARACTER_PROFILES.storefront;
  if (section in SECTION_CHARACTER_PROFILES) {
    return SECTION_CHARACTER_PROFILES[section as CharacterSectionKey];
  }
  return SECTION_CHARACTER_PROFILES.storefront;
}

export function resolveCharacterVoiceProfile(
  section?: string | null,
  nameAr?: string | null
): { gender: 'male' | 'female'; voiceName: 'Charon' | 'Kore' } {
  const sec = section || 'storefront';
  const resolvedName = nameAr ?? getSectionCharacter(sec).nameAr;
  const isFemale =
    sec === 'healthcare' ||
    sec === 'medical' ||
    sec === 'doctor' ||
    sec === 'jobs' ||
    sec === 'tracking' ||
    sec === 'admin' ||
    sec === 'pending' ||
    /ليلى|سارة|مريم|نور|نورة|أمينة|فاطمة|هدى|أروى|أميرة/.test(resolvedName);
  return isFemale
    ? { gender: 'female', voiceName: 'Kore' }
    : { gender: 'male', voiceName: 'Charon' };
}

export function getMoodLabelAr(mood: CharacterMoodState): string {
  switch (mood) {
    case 'LISTENING':
      return 'يستمع إليك';
    case 'THINKING':
      return 'يفكر في الإجابة';
    case 'SPEAKING':
      return 'يتحدث الآن';
    case 'HAPPY':
      return 'سعيد بمساعدتك';
    case 'IDLE':
    default:
      return 'جاهز للحوار';
  }
}

export const CHARACTER_DIALOGUE_EVENT = 'kanz:open-character-dialogue';

export interface CharacterDialogueEventDetail {
  section?: CharacterSectionKey;
  prompt?: string;
  mode?: 'chat' | 'live';
}

export function dispatchOpenCharacterDialogue(
  detail: CharacterDialogueEventDetail
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<CharacterDialogueEventDetail>(CHARACTER_DIALOGUE_EVENT, {
      detail,
    })
  );
}

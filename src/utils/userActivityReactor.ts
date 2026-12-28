import type {
  PlatformOrder,
  PlatformUser,
  StoreVendor,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';
import { hasPermission } from './permissions';
import type { CharacterMoodState, CharacterSectionKey } from './sectionCharacters';

export interface ActivityVoiceReaction {
  key: string;
  textAr: string;
  mood: CharacterMoodState;
  cooldownMs: number;
  speak: boolean;
  /** True for direct user clicks/filter changes (uses snappy short cooldown). */
  direct?: boolean;
}

export function shouldTriggerCooldown(
  lastTriggered: Map<string, number>,
  key: string,
  nowMs: number,
  cooldownMs: number
): boolean {
  const prev = lastTriggered.get(key) ?? -Infinity;
  if (nowMs - prev < cooldownMs) return false;
  lastTriggered.set(key, nowMs);
  return true;
}

const ORDER_STATUS_VOICE_AR: Record<string, string> = {
  merchant_confirmed: 'تم تأكيد طلبك وبدأ التجهيز الآن.',
  awaiting_driver: 'طلبك جاهز وبانتظار كابتن قريب لاستلامه.',
  driver_assigned: 'تم تعيين كابتن لتوصيل طلبك الآن.',
  picked_up: 'استلم الكابتن طلبك وهو متجه إليك.',
  in_transit: 'طلبك في الطريق إليك الآن.',
  delivered: 'تم تسليم طلبك بنجاح. نتمنى لك تجربة ممتازة!',
  cancelled: 'تم إلغاء أحد طلباتك.',
};

export function detectOrderDeltaAlert(
  prevOrders: PlatformOrder[],
  nextOrders: PlatformOrder[],
  user: PlatformUser | null | undefined,
  stores: StoreVendor[]
): ActivityVoiceReaction | null {
  if (!user || user.accountStatus !== 'active' || prevOrders.length === 0) {
    return null;
  }

  const prevById = new Map<string, PlatformOrder>();
  for (const o of prevOrders) {
    prevById.set(o.id, o);
  }

  if (hasPermission(user, 'driver_portal')) {
    const newReady = nextOrders.find(
      (o) =>
        !o.driverId &&
        !isStorePickupOrder(o) &&
        (o.status === 'awaiting_driver' || o.status === 'merchant_confirmed') &&
        o.paymentVerificationStatus !== 'pending_transfer_check' &&
        o.paymentVerificationStatus !== 'rejected' &&
        !prevById.has(o.id)
    );
    if (newReady) {
      return {
        key: `driver-new-${newReady.id}`,
        textAr: `يا كابتن، وصل طلب جديد جاهز للتوصيل إلى ${newReady.dropoffGovernorate || 'عميل جديد'}. قل «اقبل الطلب» لأقبله لك فوراً.`,
        mood: 'HAPPY',
        cooldownMs: 8000,
        speak: true,
        direct: true,
      };
    }
  }

  if (hasPermission(user, 'merchant_portal')) {
    const ownedStoreIds = new Set(
      stores.filter((s) => s.ownerId === user.id).map((s) => s.id)
    );
    const newPending = nextOrders.find(
      (o) =>
        ownedStoreIds.has(o.storeId) &&
        o.status === 'pending_review' &&
        !prevById.has(o.id)
    );
    if (newPending) {
      return {
        key: `merchant-new-${newPending.id}`,
        textAr: `وصلك طلب جديد في متجرك برقم ${newPending.trackingCode || ''}. قل «أكد الطلب» لأبدأ تجهيزه معك.`,
        mood: 'HAPPY',
        cooldownMs: 8000,
        speak: true,
        direct: true,
      };
    }
  }

  for (const order of nextOrders) {
    if (order.customerId !== user.id) continue;
    const prev = prevById.get(order.id);
    if (!prev || prev.status === order.status) continue;
    const statusLine = ORDER_STATUS_VOICE_AR[order.status];
    if (statusLine) {
      return {
        key: `cust-status-${order.id}-${order.status}`,
        textAr: `تحديث على طلبك ${order.trackingCode || ''}: ${statusLine}`,
        mood: order.status === 'delivered' ? 'HAPPY' : 'SPEAKING',
        cooldownMs: 6000,
        speak: true,
        direct: true,
      };
    }
  }

  return null;
}

export function detectApprovalDeltaAlert(
  prevCount: number,
  nextCount: number,
  user: PlatformUser | null | undefined
): ActivityVoiceReaction | null {
  if (!user || !hasPermission(user, 'approve_accounts')) return null;
  if (nextCount > prevCount) {
    return {
      key: `admin-approval-${nextCount}`,
      textAr: `يوجد الآن ${nextCount} حساب بانتظار المراجعة والتفعيل. قل «طلبات التفعيل» لأفتحها لك مباشرة.`,
      mood: 'HAPPY',
      cooldownMs: 12000,
      speak: true,
      direct: true,
    };
  }
  return null;
}

function cleanSnippet(raw: string, maxLen = 42): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trim()}…`;
}

export function reactToClickedActionLabel(
  rawLabel: string,
  section: CharacterSectionKey
): ActivityVoiceReaction | null {
  const label = rawLabel.replace(/\s+/g, ' ').trim();
  if (label.length < 2 || label.length > 100) return null;

  // Cart & checkout actions
  if (/(أضف للسلة|إضافة للسلة|اضف للسلة|أضف إلى السلة|شراء سريع|اطلب العرض)/.test(label)) {
    return {
      key: 'act-add-cart',
      textAr: 'أضفته للسلة معك! إن طلبت من محافظات مختلفة سأفصل لك التوصيل والسائق لكل متجر تلقائياً.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/(تأكيد الطلب|إتمام الطلب|اتمام الشراء|ادفع الآن|تأكيد الحجز)/.test(label)) {
    return {
      key: 'act-checkout',
      textAr: 'خطوة ممتازة! تأكد من عنوان التسليم وطريقة الدفع قبل التأكيد النهائي، وطلبك محمي بفحص الصندوق.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(السلة|عرض السلة|سلة المشتريات)/.test(label)) {
    return {
      key: 'act-open-cart',
      textAr: 'أتابع معك السلة الآن! قل «أكمل الطلب» أو «كم في السلة» وسأساعدك فوراً.',
      mood: 'LISTENING',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  // Marketing & deals
  if (/(عروض الفلاش|العروض|خصم|تسوق العرض|استعرض العرض)/.test(label)) {
    return {
      key: 'act-offers',
      textAr: 'هذه أقوى العروض الحالية! قل «أرخص منتج» أو «رتب بالأقل سعراً» لأقارن لك الأسعار.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(نسخ|كود الخصم|KANZ)/i.test(label)) {
    return {
      key: 'act-coupon',
      textAr: 'رائع! تم نسخ كود الخصم، استخدمه عند إتمام الطلب لتحصل على التخفيض فوراً.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/(الأقرب|الخريطة|القريب مني)/.test(label)) {
    return {
      key: 'act-nearby',
      textAr: 'أعرض لك الآن المتاجر والخدمات الأقرب لموقعك لتوصيل أسرع وتكلفة أقل.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(مفضلتي|المفضلة|متابعة|حفظ)/.test(label)) {
    return {
      key: 'act-favorites',
      textAr: 'ممتاز! سنرسل لك تنبيهاً فور هبوط سعر أي منتج أو متجر تتابعه.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(المهام|نقطة|الشارات)/.test(label)) {
    return {
      key: 'act-missions',
      textAr: 'أكمل المهام اليومية لجمع نقاط ومكافآت تستبدلها بخصومات في طلباتك.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(عرض الكل|استكشف المختارات|تصفح المتاجر)/.test(label)) {
    return {
      key: 'act-browse-all',
      textAr: 'أفتح لك جميع الخيارات المتاحة! قل لي اسم أي منتج وسأبحث لك عنه فوراً.',
      mood: 'LISTENING',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  // Portal actions
  if (/(قبول الطلب|قبول المهمة|استلام المهمة)/.test(label)) {
    return {
      key: 'act-driver-accept',
      textAr: 'أحسنت يا كابتن! بعد التسليم لا تنس إدخال رمز الاستلام من العميل لتأكيد الإغلاق.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(تجهيز|جاهز للاستلام|جاهز للكابتن)/.test(label)) {
    return {
      key: 'act-merchant-ready',
      textAr: 'رائع! جارٍ تحديث حالة الطلب ليظهر فوراً للعميل والكابتن.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(حفظ الإعدادات|حفظ التغييرات|تطبيق الثيم|حفظ الواجهة|مزامنة قاعدة البيانات)/.test(label)) {
    return {
      key: 'act-admin-save',
      textAr: 'ممتاز، تم حفظ التغييرات ومزامنتها لجميع المستخدمين.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (section === 'haraj' && /(إضافة إعلان|أضف إعلان|نشر إعلان)/.test(label)) {
    return {
      key: 'act-haraj-post',
      textAr: 'لأفضل مبيعات في الحراج أضف صوراً واضحة وحدد المحافظة والسعر بدقة.',
      mood: 'HAPPY',
      cooldownMs: 8000,
      speak: true,
      direct: true,
    };
  }

  if (section === 'real_estate' && /(إضافة عقار|أضف عقار|نشر عقار)/.test(label)) {
    return {
      key: 'act-re-post',
      textAr: 'اذكر المساحة وعدد الغرف والمحافظة ليجد المهتمون عقارك بسرعة.',
      mood: 'HAPPY',
      cooldownMs: 8000,
      speak: true,
      direct: true,
    };
  }

  if (/(اطلب توصيلاً|النقل المباشر)/.test(label)) {
    return {
      key: 'act-transport',
      textAr: 'يمكنك طلب دراجة أو سيارة أو دينا لنقل طردك بين أي حي أو محافظة مع تسعير فوري.',
      mood: 'HAPPY',
      cooldownMs: 6000,
      speak: true,
      direct: true,
    };
  }

  if (/(موصى لك|من متابَعيك|شوهد مؤخراً)/.test(label)) {
    return {
      key: `act-hub-tab-${label.slice(0, 12)}`,
      textAr: `أعرض لك الآن قسم ${cleanSnippet(label, 24)}. أخبرني بصوتك إذا أعجبك أي منتج!`,
      mood: 'LISTENING',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/(دخول \/ حسابي|تسجيل الدخول)/.test(label)) {
    return {
      key: 'act-auth-open',
      textAr: 'سجّل دخولك الآن لحفظ سلتك ومتابعة طلباتك والتسوق بحماية الضمان المالي.',
      mood: 'HAPPY',
      cooldownMs: 8000,
      speak: true,
      direct: true,
    };
  }

  // Main navigation tabs
  if (/(بيع وشراء|الحراج)/.test(label)) {
    return {
      key: 'act-nav-haraj',
      textAr: 'انتقلنا للحراج! زايد بثقة أو ابحث بصوتك عن أي سلعة أو سيارة.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/^العقارات$/.test(label)) {
    return {
      key: 'act-nav-re',
      textAr: 'في قسم العقارات، قل لي نوع العقار والمحافظة لأعرض لك الأنسب فوراً.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/(المستشفيات|العيادات|الرعاية الصحية)/.test(label)) {
    return {
      key: 'act-nav-health',
      textAr: 'في دليل الرعاية الصحية، أساعدك في البحث عن الطبيب أو التخصص الأقرب إليك.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  if (/^الوظائف$/.test(label)) {
    return {
      key: 'act-nav-jobs',
      textAr: 'في قسم الوظائف، قل اسم التخصص أو المحافظة لأبحث لك عن الفرص المتاحة.',
      mood: 'HAPPY',
      cooldownMs: 5000,
      speak: true,
      direct: true,
    };
  }

  return null;
}

/**
 * Rich element-aware click reactor that catches not only buttons
 * but also product cards, store cards, and custom data-character-hint targets.
 */
export function reactToElementClick(
  target: HTMLElement | null,
  section: CharacterSectionKey
): ActivityVoiceReaction | null {
  if (!target) return null;

  // 1. Explicit hint attribute if present
  const hinted = target.closest('[data-character-hint]') as HTMLElement | null;
  if (hinted) {
    const hintText = hinted.getAttribute('data-character-hint') || '';
    if (hintText.trim().length >= 3) {
      return {
        key: `hint-${hintText.slice(0, 20)}`,
        textAr: hintText.trim().slice(0, 180),
        mood: 'HAPPY',
        cooldownMs: 5000,
        speak: true,
        direct: true,
      };
    }
  }

  // 2. Actionable button / link / tab
  const actionable = target.closest(
    'button, a, [role="button"], [role="tab"]'
  ) as HTMLElement | null;
  if (actionable) {
    const rawLabel =
      actionable.getAttribute('aria-label') ||
      actionable.textContent ||
      '';
    const known = reactToClickedActionLabel(rawLabel, section);
    if (known) return known;
  }

  // 3. Product / Store / Listing card inspection
  const card = target.closest(
    'article, [data-product-card], [data-testid*="product-card"], [data-testid*="store-card"], [data-testid*="listing-card"]'
  ) as HTMLElement | null;
  if (card) {
    const heading = card.querySelector('h2, h3, h4')?.textContent?.trim() || '';
    const cleanTitle = cleanSnippet(heading, 38);
    if (cleanTitle.length >= 3) {
      const priceMatch = (card.textContent || '').match(/[\d,]+\s*(?:ر\.ي|ريال|\$)/);
      const priceText = priceMatch ? ` بسعر ${priceMatch[0]}` : '';
      return {
        key: `card-${cleanTitle.slice(0, 18)}`,
        textAr: `اخترت «${cleanTitle}»${priceText}. قل «أضف للسلة» أو اسألني عن التوصيل والتفاصيل!`,
        mood: 'HAPPY',
        cooldownMs: 6000,
        speak: true,
        direct: true,
      };
    }
  }

  return null;
}

export function reactToFilterChange(
  kind: 'governorate' | 'sort' | 'generic',
  valueLabel: string,
  section: CharacterSectionKey
): ActivityVoiceReaction | null {
  const clean = cleanSnippet(valueLabel, 30);
  if (!clean) return null;

  if (kind === 'governorate') {
    if (clean === 'المحافظات' || clean === 'الكل' || clean === 'all') {
      return {
        key: `filter-gov-all`,
        textAr: 'أعرض لك الآن جميع المنتجات والخدمات من كل محافظات اليمن.',
        mood: 'HAPPY',
        cooldownMs: 4000,
        speak: true,
        direct: true,
      };
    }
    return {
      key: `filter-gov-${clean}`,
      textAr: `صفّيت لك النتائج داخل «${clean}»! إذا طلبت من محافظتين مختلفتين سأفصل لك الشحن والسائق تلقائياً.`,
      mood: 'HAPPY',
      cooldownMs: 4000,
      speak: true,
      direct: true,
    };
  }

  if (kind === 'sort') {
    return {
      key: `filter-sort-${clean}`,
      textAr: `تم ترتيب ${section === 'haraj' ? 'الحراج' : 'النتائج'} حسب «${clean}» لتختار الأفضل بسرعة.`,
      mood: 'HAPPY',
      cooldownMs: 4000,
      speak: true,
      direct: true,
    };
  }

  return null;
}

export function reactToSearchInput(
  query: string,
  section: CharacterSectionKey
): ActivityVoiceReaction | null {
  const clean = query.trim();
  if (clean.length < 3 || clean.length > 40) return null;
  const scope =
    section === 'haraj'
      ? 'الحراج'
      : section === 'real_estate'
      ? 'العقارات'
      : section === 'healthcare'
      ? 'الخدمات الصحية'
      : section === 'jobs'
      ? 'الوظائف'
      : 'المتجر';
  return {
    key: `search-input-${section}-${clean.slice(0, 12)}`,
    textAr: `أتابع معك البحث عن «${clean}» داخل ${scope}. قل لي إذا أردت ترتيباً بالأقل سعراً أو تصفية حسب محافظتك.`,
    mood: 'LISTENING',
    cooldownMs: 7000,
    speak: true,
    direct: true,
  };
}

export function buildDeepScrollNudge(
  section: CharacterSectionKey
): ActivityVoiceReaction {
  const msg =
    section === 'haraj'
      ? 'هل تبحث عن سلعة معينة في الحراج؟ قل اسمها بصوتك وسأصفيها لك فوراً.'
      : section === 'real_estate'
      ? 'إذا كنت تبحث عن شقة أو أرض في محافظة محددة، قل لي لأظهرها لك مباشرة.'
      : section === 'healthcare'
      ? 'تقدر تنطق اسم التخصص أو الطبيب وسأساعدك في الوصول إليه فوراً.'
      : 'إذا ما وجدت ما تبحث عنه هنا، فقط قل اسمه بصوتك أو قل «رتب بالأقل سعراً» وسأساعدك فوراً.';
  return {
    key: `scroll-nudge-${section}`,
    textAr: msg,
    mood: 'LISTENING',
    cooldownMs: 45000,
    speak: true,
    direct: false,
  };
}

export function buildIdleHelpNudge(
  section: CharacterSectionKey,
  user: PlatformUser | null | undefined
): ActivityVoiceReaction {
  const name = user?.name ? ` يا ${user.name.trim().split(/\s+/)[0]}` : '';
  const line =
    section === 'driver'
      ? `أنا معك${name}. قل «اقبل الطلب» أو «تحديث» متى ما أردت الانطلاق.`
      : section === 'merchant' || section === 'business'
      ? `أنا جاهز${name}. قل «أكد الطلب» أو «افتح المحاسبة» وسأنفذه معك فوراً.`
      : section === 'admin'
      ? `تحت أمرك${name}. قل «العمليات الحية» أو «النزاعات» أو «طلبات التفعيل».`
      : `أنا معك دائماً${name}. إذا تحتاج بحثاً أو أفضل العروض أو مقارنة الأسعار تحدث معي فقط.`;
  return {
    key: `idle-nudge-${section}`,
    textAr: line,
    mood: 'IDLE',
    cooldownMs: 45000,
    speak: true,
    direct: false,
  };
}

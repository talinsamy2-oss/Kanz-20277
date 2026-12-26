import type {
  KanzLiveCampaign,
  KanzLiveDailyMission,
  KanzLiveMissionTrackKind,
  KanzLiveProactiveAudience,
  KanzLiveProactiveConfig,
  PlatformOrder,
  PlatformSectionId,
} from '../types/platform';
import { formatYER } from './commissionEngine';

export type ProactiveRoleGroup = 'customer' | 'merchant' | 'driver' | 'admin';

export interface ProactivePulseCandidate {
  id: string;
  kind: 'urgent' | 'role_coach' | 'cart_nudge' | 'flash_campaign' | 'daily_mission';
  kicker: string;
  message: string;
  spokenText: string;
  actionLabel: string;
  targetSection?: PlatformSectionId;
  couponCode?: string;
  orderId?: string;
  openDrawerTab?: 'campaigns' | 'missions' | 'tour';
  priority: number;
  campaignId?: string;
}

export interface ProactiveUserState {
  dayKey: string;
  streakDays: number;
  lastActiveDayKey: string;
  totalPoints: number;
  dailyPulsesShown: number;
  lastPulseAtMs: number;
  mutedUntilMs: number;
  dismissedIds: Record<string, number>;
  seenCampaignAtMs: Record<string, number>;
  visitedSectionsToday: string[];
  missionProgress: Record<string, number>;
  claimedMissionIds: string[];
  completedTourRoles: string[];
}

export interface GuidedTourStep {
  id: string;
  title: string;
  body: string;
  spokenText: string;
  actionLabel: string;
  targetSection: PlatformSectionId;
}

export interface SeasonalCampaignTemplate {
  id: string;
  label: string;
  description: string;
  campaign: Omit<KanzLiveCampaign, 'id'>;
}

const STORAGE_PREFIX = 'kanz_live_proactive_state_v1_';

export const DEFAULT_PROACTIVE_CAMPAIGNS: KanzLiveCampaign[] = [
  {
    id: 'camp-welcome-kanz10',
    title: 'خصم ترحيبي 10% على طلبك الأول',
    yemeniMessage: 'يا هلا بك! لك خصم 10% اليوم بكود KANZ10 على طلباتك من المتاجر الموثقة.',
    audience: 'customer',
    targetSection: 'storefront',
    governorate: 'all',
    couponCode: 'KANZ10',
    actionLabel: 'انسخ الكود',
    priority: 7,
    active: true,
  },
  {
    id: 'camp-yemen-coffee-honey',
    title: 'موسم العسل السدر والبن اليمني',
    yemeniMessage: 'أجود عسل سدر وبن يمني أصيل جاهز للتوصيل مع ضمان فحص الصندوق 24 ساعة.',
    audience: 'customer',
    targetSection: 'storefront',
    governorate: 'صنعاء',
    actionLabel: 'تصفح العروض',
    priority: 6,
    active: true,
  },
  {
    id: 'camp-merchant-flash-boost',
    title: 'ضاعف مبيعات متجرك بعرض فلاش',
    yemeniMessage: 'يا تاجرنا الكريم، وقت الذروة قريب — عرض فلاش بسيط اليوم يرفع طلبات متجرك بشكل واضح.',
    audience: 'merchant',
    targetSection: 'merchant',
    governorate: 'all',
    actionLabel: 'افتح متجري',
    priority: 7,
    active: true,
  },
  {
    id: 'camp-driver-peak-hours',
    title: 'فرصة دخل أعلى في ساعات الذروة',
    yemeniMessage: 'يا كابتن، الطلبات تنشط المساء — استخدم QR الرقمي عشان يبقى سقف عهدتك مفتوح.',
    audience: 'driver',
    targetSection: 'driver',
    governorate: 'all',
    actionLabel: 'إدارة رحلاتي',
    priority: 7,
    active: true,
  },
];

export const DEFAULT_PROACTIVE_MISSIONS: KanzLiveDailyMission[] = [
  {
    id: 'mission-cust-explore',
    audience: 'customer',
    title: 'اكتشف 3 أقسام في كنز اليمن',
    yemeniTip: 'لف لك لفة سريعة بين المتاجر والحراج والعقارات واجمع نقاطك.',
    trackKind: 'visit_sections',
    targetCount: 3,
    rewardPoints: 25,
    active: true,
  },
  {
    id: 'mission-cust-deals',
    audience: 'customer',
    title: 'شاهد عروض اليوم النشطة',
    yemeniTip: 'افتح تبويب العروض والحملات عشان ما يفوتك أي خصم قريب منك.',
    trackKind: 'view_campaigns',
    targetCount: 1,
    rewardPoints: 15,
    active: true,
  },
  {
    id: 'mission-cust-share',
    audience: 'customer',
    title: 'شارك عرضاً مع صديق',
    yemeniTip: 'مشاركة عرض حلو تفيد غيرك وتربحك نقاط ولاء فوراً.',
    trackKind: 'share_offer',
    targetCount: 1,
    rewardPoints: 20,
    active: true,
  },
  {
    id: 'mission-merc-boost',
    audience: 'merchant',
    title: 'راجع مبيعاتك وعروض متجرك',
    yemeniTip: 'نظرة سريعة على بوابة المتجر والتقارير تحافظ على نشاط مبيعاتك.',
    trackKind: 'role_action',
    targetCount: 1,
    rewardPoints: 30,
    active: true,
  },
  {
    id: 'mission-merc-tour',
    audience: 'merchant',
    title: 'أكمل جولة التاجر الذكي السريعة',
    yemeniTip: '3 خطوات مختصرة تساعدك ترتب منتجاتك وتزيد مبيعاتك.',
    trackKind: 'complete_tour',
    targetCount: 1,
    rewardPoints: 25,
    active: true,
  },
  {
    id: 'mission-drv-check',
    audience: 'driver',
    title: 'تفقد الطلبات المتاحة وسقف العهدة',
    yemeniTip: 'رتب خط سيرك اليومي وخلك جاهز لأقرب طلب توصيل.',
    trackKind: 'role_action',
    targetCount: 1,
    rewardPoints: 30,
    active: true,
  },
  {
    id: 'mission-drv-tour',
    audience: 'driver',
    title: 'أكمل جولة الكابتن السريعة',
    yemeniTip: 'تعلّم كيف توفر وقتك وتبقي عهدتك النقدية سليمة بـ QR.',
    trackKind: 'complete_tour',
    targetCount: 1,
    rewardPoints: 25,
    active: true,
  },
];

export const SEASONAL_CAMPAIGN_TEMPLATES: SeasonalCampaignTemplate[] = [
  {
    id: 'tpl-friday-family',
    label: 'جمعة مباركة وخصم العائلة',
    description: 'حملة ترحيبية دافئة للعملاء في المتاجر والمطاعم يوم الجمعة.',
    campaign: {
      title: 'جمعة مباركة · خصم العائلة',
      yemeniMessage: 'جمعة مباركة يا غالي! استمتع بعروض العائلة والتوصيل السريع اليوم.',
      audience: 'customer',
      targetSection: 'storefront',
      governorate: 'all',
      couponCode: 'JUMAH10',
      actionLabel: 'استفد الآن',
      priority: 8,
      active: true,
    },
  },
  {
    id: 'tpl-weekend-haraj',
    label: 'عروض نهاية الأسبوع في الحراج',
    description: 'دعوة لتصفح أو نشر الإعلانات المميزة في سوق الحراج.',
    campaign: {
      title: 'نهاية الأسبوع في الحراج',
      yemeniMessage: 'لاقي صفقة لقطة في الحراج اليوم أو اعرض اللي ما تحتاجه خلال دقيقة.',
      audience: 'all',
      targetSection: 'haraj',
      governorate: 'all',
      actionLabel: 'افتح الحراج',
      priority: 7,
      active: true,
    },
  },
  {
    id: 'tpl-honey-coffee',
    label: 'موسم العسل والبن اليمني',
    description: 'تسليط الضوء على المنتجات اليمنية الأصيلة والمضمونة.',
    campaign: {
      title: 'موسم العسل والبن اليمني',
      yemeniMessage: 'وصلت دفعات جديدة من عسل السدر والبن اليمني — فحص الصندوق مضمون.',
      audience: 'customer',
      targetSection: 'storefront',
      governorate: 'all',
      actionLabel: 'تصفح الموسم',
      priority: 7,
      active: true,
    },
  },
  {
    id: 'tpl-driver-rush',
    label: 'تحفيز ساعات الذروة للسائقين',
    description: 'تذكير عملي للكباتن لرفع الدخل واستخدام QR الرقمي.',
    campaign: {
      title: 'ساعات الذروة بدأت يا كابتن',
      yemeniMessage: 'الطلبات زادت حولك الآن! ابدأ بالطلبات الأقرب واستخدم QR لتسريع التوصيل.',
      audience: 'driver',
      targetSection: 'driver',
      governorate: 'all',
      actionLabel: 'اعرض الطلبات',
      priority: 9,
      active: true,
    },
  },
];

export const ROLE_QUICK_TOURS: Record<ProactiveRoleGroup, GuidedTourStep[]> = {
  customer: [
    {
      id: 'cust-1',
      title: 'تصفح وفرز سريع في صف واحد',
      body: 'ابحث عن أي منتج أو خدمة واختر محافظتك مباشرة من الشريط العلوي الموحد.',
      spokenText: 'ابدأ رحلتك من الشريط العلوي، ابحث واختر محافظتك بضغطة واحدة.',
      actionLabel: 'تصفح المتاجر',
      targetSection: 'storefront',
    },
    {
      id: 'cust-2',
      title: 'حماية طلبك بفحص الصندوق',
      body: 'فلوسك محفوظة بالضمان حتى تستلم طلبك وتفحصه وتؤكد برمز الاستلام.',
      spokenText: 'اطمئن يا غالي، فلوسك محمية بالضمان حتى تستلم وتفحص طلبك بنفسك.',
      actionLabel: 'متابعة طلباتي',
      targetSection: 'tracking',
    },
    {
      id: 'cust-3',
      title: 'اجمع نقاطك من التحديات اليومية',
      body: 'كل قسم تستكشفه أو عرض تشاركه يزود نقاطك ويحافظ على سلسلة نشاطك اليومية.',
      spokenText: 'زور التحديات اليومية واجمع نقاط الولاء مع كل خطوة في كنز اليمن.',
      actionLabel: 'قسم الحراج',
      targetSection: 'haraj',
    },
  ],
  merchant: [
    {
      id: 'merc-1',
      title: 'جهّز واجهة متجرك وصور المنتجات',
      body: 'الصورة الواضحة والسعر المحدث يضاعفان ثقة العميل وسرعة الشراء.',
      spokenText: 'يا تاجرنا العزيز، اهتم بصور المنتجات والأسعار الواضحة لأنها ترفع مبيعاتك.',
      actionLabel: 'إدارة متجري',
      targetSection: 'merchant',
    },
    {
      id: 'merc-2',
      title: 'أطلق عروض فلاش وقت الذروة',
      body: 'استخدم العروض والخصومات لجذب عملاء جدد وزيادة معدل تكرار الطلب.',
      spokenText: 'جرب تطلق عرض خصم خفيف وقت الذروة وشوف كيف تتحرك الطلبات.',
      actionLabel: 'نظام الأعمال',
      targetSection: 'business',
    },
    {
      id: 'merc-3',
      title: 'سلّم الشحنة بأمان برمز OTP',
      body: 'تحقق من رمز الاستلام عند تسليم الطلب للسائق لتوثيق العملية بالكامل.',
      spokenText: 'عند تسليم الطلب للكابتن، لا تنسَ توثيق الرمز لضمان حقك بالكامل.',
      actionLabel: 'تتبع الطلبات',
      targetSection: 'tracking',
    },
  ],
  driver: [
    {
      id: 'drv-1',
      title: 'اقبل الطلبات الأقرب لموقعك',
      body: 'ترتيب التوصيلات القريبة يقلل استهلاك الوقود ويزيد عدد رحلاتك اليومية.',
      spokenText: 'يا كابتن، ابدأ بالطلبات القريبة منك عشان توفر وقتك وترفع دخلك.',
      actionLabel: 'بوابة السائق',
      targetSection: 'driver',
    },
    {
      id: 'drv-2',
      title: 'استخدم QR الرقمي لتقليل العهدة',
      body: 'الدفع الرقمي عند الباب يبقي سقف عهدتك النقدية مفتوحاً لاستلام طلبات أكثر.',
      spokenText: 'حافظ على سقف عهدتك مفتوح باستخدام الدفع الرقمي عند الباب.',
      actionLabel: 'النقل المباشر',
      targetSection: 'transport',
    },
    {
      id: 'drv-3',
      title: 'وثّق الاستلام والتسليم بالرمز',
      body: 'إدخال رمز Pickup ورمز التسليم يحمي رصيدك ويسرّع صرف أرباحك.',
      spokenText: 'كل ما وثّقت الاستلام والتسليم بالرمز، ضمنت أرباحك بسرعة وأمان.',
      actionLabel: 'تتبع الطلبات',
      targetSection: 'tracking',
    },
  ],
  admin: [
    {
      id: 'adm-1',
      title: 'تحكم في نبضات كنز لايف',
      body: 'اضبط مدة التهدئة والحد اليومي لتضمن تجربة هادئة ومحبوبة للمستخدمين.',
      spokenText: 'من استوديو الإدارة تقدر تضبط وتيرة النبضات بحيث تكون لطيفة وغير مزعجة.',
      actionLabel: 'لوحة الإدارة',
      targetSection: 'admin',
    },
    {
      id: 'adm-2',
      title: 'أطلق حملات موسمية بضغطة واحدة',
      body: 'استخدم القوالب اليمنية الجاهزة لاستهداف العملاء أو التجار أو السائقين.',
      spokenText: 'جرّب قوالب المواسم اليمنية لإطلاق عروض فلاش بسرعة من لوحة التحكم.',
      actionLabel: 'المتاجر والخدمات',
      targetSection: 'storefront',
    },
    {
      id: 'adm-3',
      title: 'تابع التحديات ومكافآت الولاء',
      body: 'وازن نقاط المهام اليومية لتشجيع العودة المستمرة يومياً.',
      spokenText: 'حدث التحديات اليومية باستمرار عشان يبقى التطبيق ممتع ومتجدد كل يوم.',
      actionLabel: 'سوق الحراج',
      targetSection: 'haraj',
    },
  ],
};

export const DEFAULT_PROACTIVE_CONFIG: KanzLiveProactiveConfig = {
  enabled: true,
  cooldownSeconds: 45,
  initialDelaySeconds: 10,
  maxDailyPulses: 8,
  enableCartNudge: true,
  enableDealRadar: true,
  enableRoleCoaching: true,
  enableDailyMissions: true,
  enableGuidedTour: true,
  campaigns: DEFAULT_PROACTIVE_CAMPAIGNS,
  missions: DEFAULT_PROACTIVE_MISSIONS,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

const VALID_AUDIENCES = new Set<KanzLiveProactiveAudience>(['all', 'customer', 'merchant', 'driver']);
const VALID_TRACK_KINDS = new Set<KanzLiveMissionTrackKind>([
  'visit_sections',
  'share_offer',
  'view_campaigns',
  'cart_action',
  'complete_tour',
  'role_action',
]);

export function sanitizeProactiveConfig(
  raw?: Partial<KanzLiveProactiveConfig> | null
): KanzLiveProactiveConfig {
  const base = DEFAULT_PROACTIVE_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      campaigns: base.campaigns.map((c) => ({ ...c })),
      missions: base.missions.map((m) => ({ ...m })),
    };
  }

  const campaigns: KanzLiveCampaign[] = Array.isArray(raw.campaigns)
    ? raw.campaigns
        .filter((c): c is KanzLiveCampaign => Boolean(c && typeof c === 'object'))
        .map((c, idx): KanzLiveCampaign | null => {
          const title = cleanText(c.title, 80);
          const yemeniMessage = cleanText(c.yemeniMessage, 220);
          if (!title || !yemeniMessage) return null;
          const couponCode = cleanText(c.couponCode, 24).toUpperCase();
          const expiresAt = cleanText(c.expiresAt, 40);
          return {
            id: cleanText(c.id, 64) || `camp-${idx + 1}`,
            title,
            yemeniMessage,
            audience: VALID_AUDIENCES.has(c.audience) ? c.audience : 'all',
            targetSection: c.targetSection || 'all',
            governorate: cleanText(c.governorate, 40) || 'all',
            ...(couponCode ? { couponCode } : {}),
            actionLabel: cleanText(c.actionLabel, 28) || 'اكتشف الآن',
            priority: clampInt(c.priority, 1, 10, 6),
            active: typeof c.active === 'boolean' ? c.active : true,
            ...(expiresAt ? { expiresAt } : {}),
          };
        })
        .filter((x): x is KanzLiveCampaign => x !== null)
        .slice(0, 24)
    : base.campaigns.map((c) => ({ ...c }));

  const missions: KanzLiveDailyMission[] = Array.isArray(raw.missions)
    ? raw.missions
        .filter((m): m is KanzLiveDailyMission => Boolean(m && typeof m === 'object'))
        .map((m, idx) => {
          const title = cleanText(m.title, 80);
          const yemeniTip = cleanText(m.yemeniTip, 180);
          if (!title) return null;
          return {
            id: cleanText(m.id, 64) || `mission-${idx + 1}`,
            audience: VALID_AUDIENCES.has(m.audience) ? m.audience : 'all',
            title,
            yemeniTip: yemeniTip || title,
            trackKind: VALID_TRACK_KINDS.has(m.trackKind) ? m.trackKind : 'visit_sections',
            targetCount: clampInt(m.targetCount, 1, 20, 1),
            rewardPoints: clampInt(m.rewardPoints, 5, 500, 15),
            active: typeof m.active === 'boolean' ? m.active : true,
          };
        })
        .filter((x): x is KanzLiveDailyMission => Boolean(x))
        .slice(0, 20)
    : base.missions.map((m) => ({ ...m }));

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    cooldownSeconds: clampInt(raw.cooldownSeconds, 15, 600, base.cooldownSeconds),
    initialDelaySeconds: clampInt(raw.initialDelaySeconds, 4, 60, base.initialDelaySeconds),
    maxDailyPulses: clampInt(raw.maxDailyPulses, 1, 30, base.maxDailyPulses),
    enableCartNudge:
      typeof raw.enableCartNudge === 'boolean' ? raw.enableCartNudge : base.enableCartNudge,
    enableDealRadar:
      typeof raw.enableDealRadar === 'boolean' ? raw.enableDealRadar : base.enableDealRadar,
    enableRoleCoaching:
      typeof raw.enableRoleCoaching === 'boolean'
        ? raw.enableRoleCoaching
        : base.enableRoleCoaching,
    enableDailyMissions:
      typeof raw.enableDailyMissions === 'boolean'
        ? raw.enableDailyMissions
        : base.enableDailyMissions,
    enableGuidedTour:
      typeof raw.enableGuidedTour === 'boolean' ? raw.enableGuidedTour : base.enableGuidedTour,
    campaigns,
    missions,
  };
}

export function computeTodayIso(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayDiff(prevIso: string, currIso: string): number {
  const p = Date.parse(`${prevIso}T00:00:00Z`);
  const c = Date.parse(`${currIso}T00:00:00Z`);
  if (!Number.isFinite(p) || !Number.isFinite(c)) return 999;
  return Math.round((c - p) / 86400000);
}

export function createEmptyProactiveUserState(todayIso = computeTodayIso()): ProactiveUserState {
  return {
    dayKey: todayIso,
    streakDays: 1,
    lastActiveDayKey: todayIso,
    totalPoints: 0,
    dailyPulsesShown: 0,
    lastPulseAtMs: 0,
    mutedUntilMs: 0,
    dismissedIds: {},
    seenCampaignAtMs: {},
    visitedSectionsToday: [],
    missionProgress: {},
    claimedMissionIds: [],
    completedTourRoles: [],
  };
}

export function evaluateDailyResetAndStreak(
  state: ProactiveUserState,
  todayIso = computeTodayIso()
): ProactiveUserState {
  if (state.dayKey === todayIso) return state;
  const diff = dayDiff(state.lastActiveDayKey, todayIso);
  const nextStreak = diff === 1 ? state.streakDays + 1 : diff === 0 ? state.streakDays : 1;
  return {
    ...state,
    dayKey: todayIso,
    lastActiveDayKey: todayIso,
    streakDays: Math.max(1, nextStreak),
    dailyPulsesShown: 0,
    visitedSectionsToday: [],
    missionProgress: {},
    claimedMissionIds: [],
    dismissedIds: {},
  };
}

export function readProactiveUserState(userId?: string | null): ProactiveUserState {
  const todayIso = computeTodayIso();
  if (typeof window === 'undefined') return createEmptyProactiveUserState(todayIso);
  const key = `${STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return createEmptyProactiveUserState(todayIso);
    const parsed = JSON.parse(raw) as Partial<ProactiveUserState>;
    const merged: ProactiveUserState = {
      ...createEmptyProactiveUserState(todayIso),
      ...parsed,
      dismissedIds: parsed.dismissedIds && typeof parsed.dismissedIds === 'object' ? parsed.dismissedIds : {},
      seenCampaignAtMs:
        parsed.seenCampaignAtMs && typeof parsed.seenCampaignAtMs === 'object'
          ? parsed.seenCampaignAtMs
          : {},
      visitedSectionsToday: Array.isArray(parsed.visitedSectionsToday)
        ? parsed.visitedSectionsToday.slice(0, 20)
        : [],
      missionProgress:
        parsed.missionProgress && typeof parsed.missionProgress === 'object'
          ? parsed.missionProgress
          : {},
      claimedMissionIds: Array.isArray(parsed.claimedMissionIds)
        ? parsed.claimedMissionIds.slice(0, 40)
        : [],
      completedTourRoles: Array.isArray(parsed.completedTourRoles)
        ? parsed.completedTourRoles.slice(0, 10)
        : [],
    };
    return evaluateDailyResetAndStreak(merged, todayIso);
  } catch {
    return createEmptyProactiveUserState(todayIso);
  }
}

export function writeProactiveUserState(
  state: ProactiveUserState,
  userId?: string | null
): void {
  if (typeof window === 'undefined') return;
  const key = `${STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function getCartDraftItemCount(userId?: string | null): number {
  if (typeof window === 'undefined') return 0;
  const key = userId ? `kanz_cart_draft_${userId}` : 'kanz_cart_draft_guest';
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;
    return parsed.reduce((sum, entry) => {
      const qty = typeof entry?.qty === 'number' && entry.qty > 0 ? entry.qty : 1;
      return sum + qty;
    }, 0);
  } catch {
    return 0;
  }
}

export function matchesAudience(
  audience: KanzLiveProactiveAudience,
  roleGroup: ProactiveRoleGroup
): boolean {
  if (audience === 'all') return true;
  if (roleGroup === 'admin') return true;
  return audience === roleGroup;
}

export function getMissionsForRole(
  config: KanzLiveProactiveConfig,
  roleGroup: ProactiveRoleGroup
): KanzLiveDailyMission[] {
  return config.missions.filter(
    (m) => m.active && matchesAudience(m.audience, roleGroup)
  );
}

export function getCampaignsForContext(
  config: KanzLiveProactiveConfig,
  roleGroup: ProactiveRoleGroup,
  governorate?: string,
  nowMs = Date.now()
): KanzLiveCampaign[] {
  const normGov = (governorate || '').trim();
  return config.campaigns
    .filter((c) => {
      if (!c.active) return false;
      if (!matchesAudience(c.audience, roleGroup)) return false;
      if (c.expiresAt) {
        const expMs = Date.parse(c.expiresAt);
        if (Number.isFinite(expMs) && expMs < nowMs) return false;
      }
      if (c.governorate && c.governorate !== 'all' && normGov) {
        return c.governorate === normGov;
      }
      return true;
    })
    .sort((a, b) => {
      const aGovMatch = normGov && a.governorate === normGov ? 1 : 0;
      const bGovMatch = normGov && b.governorate === normGov ? 1 : 0;
      if (aGovMatch !== bGovMatch) return bGovMatch - aGovMatch;
      return b.priority - a.priority;
    });
}

export function recordMissionProgress(
  state: ProactiveUserState,
  config: KanzLiveProactiveConfig,
  trackKind: KanzLiveMissionTrackKind,
  roleGroup: ProactiveRoleGroup,
  opts?: { section?: string; todayIso?: string }
): ProactiveUserState {
  const synced = evaluateDailyResetAndStreak(state, opts?.todayIso || computeTodayIso());
  let visitedSectionsToday = synced.visitedSectionsToday;
  if (trackKind === 'visit_sections' && opts?.section) {
    if (visitedSectionsToday.includes(opts.section)) return synced;
    visitedSectionsToday = [...visitedSectionsToday, opts.section];
  }

  const nextProgress = { ...synced.missionProgress };
  for (const mission of getMissionsForRole(config, roleGroup)) {
    if (mission.trackKind !== trackKind) continue;
    const current = nextProgress[mission.id] || 0;
    if (trackKind === 'visit_sections') {
      nextProgress[mission.id] = Math.min(mission.targetCount, visitedSectionsToday.length);
    } else {
      nextProgress[mission.id] = Math.min(mission.targetCount, current + 1);
    }
  }

  return {
    ...synced,
    visitedSectionsToday,
    missionProgress: nextProgress,
  };
}

export function claimMissionReward(
  state: ProactiveUserState,
  config: KanzLiveProactiveConfig,
  missionId: string
): { state: ProactiveUserState; awardedPoints: number } {
  if (state.claimedMissionIds.includes(missionId)) {
    return { state, awardedPoints: 0 };
  }
  const mission = config.missions.find((m) => m.id === missionId);
  if (!mission) return { state, awardedPoints: 0 };
  const progress = state.missionProgress[missionId] || 0;
  if (progress < mission.targetCount) return { state, awardedPoints: 0 };
  return {
    awardedPoints: mission.rewardPoints,
    state: {
      ...state,
      totalPoints: state.totalPoints + mission.rewardPoints,
      claimedMissionIds: [...state.claimedMissionIds, missionId],
    },
  };
}

export interface SelectPulseContext {
  config: KanzLiveProactiveConfig;
  userState: ProactiveUserState;
  roleGroup: ProactiveRoleGroup;
  activeScreen: PlatformSectionId;
  governorate?: string;
  cartItemCount?: number;
  driverCashCustody?: number;
  driverCreditLimit?: number;
  orders?: PlatformOrder[];
  currentUserId?: string;
  nowMs?: number;
  ignoreCooldown?: boolean;
}

export function selectBestProactivePulse(
  ctx: SelectPulseContext
): ProactivePulseCandidate | null {
  const nowMs = ctx.nowMs ?? Date.now();
  const { config, userState, roleGroup, activeScreen } = ctx;
  if (!config.enabled) return null;
  if (userState.mutedUntilMs > nowMs) return null;
  if (!ctx.ignoreCooldown && userState.dailyPulsesShown >= config.maxDailyPulses) return null;
  if (
    !ctx.ignoreCooldown &&
    userState.lastPulseAtMs > 0 &&
    nowMs - userState.lastPulseAtMs < config.cooldownSeconds * 1000
  ) {
    return null;
  }

  const candidates: ProactivePulseCandidate[] = [];

  // 1. Urgent Driver Custody or Active In-Transit Order
  if (
    roleGroup === 'driver' &&
    typeof ctx.driverCashCustody === 'number' &&
    typeof ctx.driverCreditLimit === 'number' &&
    ctx.driverCreditLimit > 0
  ) {
    const ratio = ctx.driverCashCustody / ctx.driverCreditLimit;
    if (ratio >= 0.75) {
      candidates.push({
        id: 'urgent-driver-custody',
        kind: 'urgent',
        kicker: 'تنبيه عهدة الكابتن',
        message: `عهدتك وصلت ${Math.round(ratio * 100)}% من السقف — فعّل QR الرقمي عشان ما تتوقف طلباتك.`,
        spokenText: `انتبه يا كابتن، عهدتك النقدية وصلت ${Math.round(ratio * 100)} بالمئة. استخدم الدفع الرقمي عشان تستمر طلباتك.`,
        actionLabel: 'إدارة العهدة',
        targetSection: 'driver',
        priority: 100,
      });
    }
  }

  if (ctx.currentUserId && Array.isArray(ctx.orders)) {
    const inTransit = ctx.orders.find(
      (o) => o.customerId === ctx.currentUserId && o.status === 'in_transit'
    );
    if (inTransit && roleGroup === 'customer') {
      candidates.push({
        id: `urgent-order-${inTransit.id}`,
        kind: 'urgent',
        kicker: 'طلبك في الطريق',
        message: `يا هلا! طلبك #${inTransit.trackingCode} في الطريق إليك الآن — جهّز رمز الاستلام.`,
        spokenText: `طلبك رقم ${inTransit.trackingCode} في الطريق إليك الآن.`,
        actionLabel: 'تتبع الآن',
        orderId: inTransit.id,
        targetSection: 'tracking',
        priority: 95,
      });
    }

    if (roleGroup === 'merchant') {
      const pendingOrders = ctx.orders.filter(
        (o) =>
          o.status === 'pending_review' ||
          o.status === 'merchant_confirmed' ||
          o.status === 'awaiting_driver'
      );
      if (pendingOrders.length > 0 && config.enableRoleCoaching) {
        candidates.push({
          id: `coach-merchant-pending-${pendingOrders.length}`,
          kind: 'role_coach',
          kicker: 'مرافقة التاجر',
          message: `معك ${pendingOrders.length} طلب بانتظار التجهيز — الرد السريع يرفع تقييم متجرك.`,
          spokenText: `يا تاجرنا الكريم، عندك ${pendingOrders.length} طلبات جاهزة للتجهيز الآن.`,
          actionLabel: 'افتح متجري',
          targetSection: 'merchant',
          priority: 88,
        });
      }
    }
  }

  // 2. Smart Cart Abandonment Nudge (Friendly Yemeni tone)
  if (
    config.enableCartNudge &&
    roleGroup === 'customer' &&
    (ctx.cartItemCount || 0) > 0 &&
    activeScreen !== 'tracking'
  ) {
    const leadCoupon = config.campaigns.find(
      (c) => c.active && matchesAudience(c.audience, roleGroup) && Boolean(c.couponCode)
    );
    const couponHint = leadCoupon?.couponCode
      ? ` وجرّب كود ${leadCoupon.couponCode}`
      : '';
    candidates.push({
      id: `cart-nudge-${ctx.cartItemCount}`,
      kind: 'cart_nudge',
      kicker: 'سلتك تنتظرك',
      message: `يا غالي معك ${ctx.cartItemCount} منتجات في السلة${couponHint} — لا تفوّتك.`,
      spokenText: `معك ${ctx.cartItemCount} منتجات في السلة جاهزة لإكمال طلبك${couponHint}.`,
      actionLabel: leadCoupon?.couponCode ? 'انسخ الكود' : 'تصفح المتاجر',
      couponCode: leadCoupon?.couponCode,
      targetSection: 'storefront',
      priority: 82,
    });
  }

  // 3. Role coaching (Driver custody summary / Merchant growth nudge)
  if (config.enableRoleCoaching) {
    if (roleGroup === 'driver' && typeof ctx.driverCashCustody === 'number' && typeof ctx.driverCreditLimit === 'number') {
      const remaining = Math.max(0, ctx.driverCreditLimit - ctx.driverCashCustody);
      candidates.push({
        id: 'coach-driver-summary',
        kind: 'role_coach',
        kicker: 'نصيحة الكابتن',
        message: `متاح لك ${formatYER(remaining)} في سقف العهدة — استلم الطلبات الأقرب لرفع دخلك.`,
        spokenText: `متاح لك في سقف العهدة ${Math.round(remaining)} ريال، ركز على الطلبات القريبة لزيادة أرباحك.`,
        actionLabel: 'بوابة السائق',
        targetSection: 'driver',
        priority: 65,
      });
    } else if (roleGroup === 'merchant') {
      candidates.push({
        id: 'coach-merchant-growth',
        kind: 'role_coach',
        kicker: 'مرافقة التاجر',
        message: 'تحب ترفع مبيعاتك اليوم؟ عرض فلاش قصير مع صورة واضحة يفرق كثير.',
        spokenText: 'يا تاجرنا، عرض فلاش اليوم بصورة واضحة يجذب عملاء أكثر لمتجرك.',
        actionLabel: 'افتح الجولة',
        openDrawerTab: 'tour',
        priority: 62,
      });
    }
  }

  // 4. Flash Campaigns & Deal Radar (governorate matched gets priority boost)
  if (config.enableDealRadar) {
    const matchedCampaigns = getCampaignsForContext(
      config,
      roleGroup,
      ctx.governorate,
      nowMs
    );
    for (const camp of matchedCampaigns) {
      if (camp.targetSection !== 'all' && camp.targetSection !== activeScreen) {
        // Still eligible with slightly lower priority so marketing reaches across screens
      }
      const isGovExact = Boolean(
        ctx.governorate && camp.governorate !== 'all' && camp.governorate === ctx.governorate
      );
      const sectionMatch = camp.targetSection === 'all' || camp.targetSection === activeScreen;
      const lastSeen = userState.seenCampaignAtMs[camp.id] || 0;
      const repeatPenalty = lastSeen > 0 && nowMs - lastSeen < 10 * 60 * 1000 ? 30 : 0;

      candidates.push({
        id: `camp-${camp.id}`,
        campaignId: camp.id,
        kind: 'flash_campaign',
        kicker: isGovExact ? `عرض قريب في ${ctx.governorate}` : camp.title,
        message: camp.yemeniMessage,
        spokenText: camp.yemeniMessage,
        actionLabel: camp.couponCode ? `نسخ ${camp.couponCode}` : camp.actionLabel,
        couponCode: camp.couponCode,
        targetSection: camp.targetSection === 'all' ? undefined : camp.targetSection,
        openDrawerTab: 'campaigns',
        priority: 50 + camp.priority * 2 + (isGovExact ? 12 : 0) + (sectionMatch ? 6 : 0) - repeatPenalty,
      });
    }
  }

  // 5. Daily Missions Nudge
  if (config.enableDailyMissions) {
    const roleMissions = getMissionsForRole(config, roleGroup);
    const readyToClaim = roleMissions.find(
      (m) =>
        (userState.missionProgress[m.id] || 0) >= m.targetCount &&
        !userState.claimedMissionIds.includes(m.id)
    );
    if (readyToClaim) {
      candidates.push({
        id: `mission-claim-${readyToClaim.id}`,
        kind: 'daily_mission',
        kicker: 'مكافأة جاهزة للاستلام',
        message: `كفو! خلصت تحدي "${readyToClaim.title}" — استلم ${readyToClaim.rewardPoints} نقطة الحين.`,
        spokenText: `مبروك! أكملت تحدي ${readyToClaim.title}، استلم ${readyToClaim.rewardPoints} نقطة الآن.`,
        actionLabel: 'استلم نقاطك',
        openDrawerTab: 'missions',
        priority: 85,
      });
    } else {
      const openMission = roleMissions.find(
        (m) => !userState.claimedMissionIds.includes(m.id)
      );
      if (openMission) {
        const curr = userState.missionProgress[openMission.id] || 0;
        candidates.push({
          id: `mission-open-${openMission.id}`,
          kind: 'daily_mission',
          kicker: `تحدي اليوم · ${curr}/${openMission.targetCount}`,
          message: `${openMission.title} — اربح ${openMission.rewardPoints} نقطة (سلسلتك ${userState.streakDays} يوم).`,
          spokenText: `تحدي اليوم: ${openMission.title} واربح ${openMission.rewardPoints} نقطة.`,
          actionLabel: 'عرض التحديات',
          openDrawerTab: 'missions',
          priority: 45,
        });
      }
    }
  }

  const eligible = candidates
    .filter((c) => !userState.dismissedIds[c.id])
    .sort((a, b) => b.priority - a.priority);

  return eligible[0] || null;
}

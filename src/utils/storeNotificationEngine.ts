export interface StoreNotificationPref {
  storeId: string;
  notifyNewOffers: boolean;
  notifyOrderStatus: boolean;
  notifyNewProducts: boolean;
}

export interface StoreNotificationLog {
  id: string;
  storeId: string;
  storeName: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
}

export function getStoredStoreNotificationPrefs(
  userId?: string
): Record<string, StoreNotificationPref> {
  if (typeof window === 'undefined') return {};
  try {
    const key = `kanz_store_notification_prefs_${userId || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

export function saveStoredStoreNotificationPrefs(
  prefs: Record<string, StoreNotificationPref>,
  userId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `kanz_store_notification_prefs_${userId || 'guest'}`;
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {}
}

export function getStoredStoreNotificationLogs(
  userId?: string
): StoreNotificationLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = `kanz_store_notification_logs_${userId || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredStoreNotificationLogs(
  logs: StoreNotificationLog[],
  userId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `kanz_store_notification_logs_${userId || 'guest'}`;
    localStorage.setItem(key, JSON.stringify(logs.slice(-30)));
  } catch {}
}

export function getNotificationPermissionState():
  | NotificationPermission
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  try {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission !== 'denied') {
      const res = await Notification.requestPermission();
      return res === 'granted';
    }
  } catch {}
  return false;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (window.__waslaSwRegistration) {
    return window.__waslaSwRegistration;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function showMobileServiceWorkerNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const icon = params.icon || '/pwa-192x192.png';
  const targetUrl = params.url || '/';

  try {
    const reg = await getActiveSwRegistration();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(params.title, {
        body: params.body,
        icon,
        badge: '/pwa-192x192.png',
        dir: 'rtl',
        lang: 'ar',
        tag: params.tag || `kanz-${Date.now()}`,
        data: { url: targetUrl },
      });
      return true;
    }
  } catch {
    // Fall back to standard Notification constructor on desktop browsers without SW
  }

  try {
    new Notification(params.title, {
      body: params.body,
      icon,
      dir: 'rtl',
      lang: 'ar',
      tag: params.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendBrowserPushNotification(
  title: string,
  body: string,
  icon?: string,
  url?: string,
  tag?: string
): Promise<boolean> {
  return showMobileServiceWorkerNotification({ title, body, icon, url, tag });
}

export async function subscribeBrowserToWebPush(params: {
  authHeaders: () => Headers;
}): Promise<{ ok: boolean; error?: string; subscribed?: boolean }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, error: 'متصفحك أو جهازك لا يدعم إشعارات التنبيه.' };
  }
  const granted = await requestBrowserNotificationPermission();
  if (!granted) {
    return {
      ok: false,
      error: 'يرجى السماح بإذن الإشعارات من إعدادات المتصفح أو التطبيق على الجوال.',
    };
  }

  try {
    const reg = await getActiveSwRegistration();
    if (!reg || !('pushManager' in reg)) {
      return { ok: true, subscribed: false };
    }

    const keyRes = await fetch('/api/push/vapid-public-key', {
      credentials: 'include',
      headers: params.authHeaders(),
    });
    if (!keyRes.ok) {
      return { ok: true, subscribed: false };
    }
    const keyData = (await keyRes.json()) as {
      enabled?: boolean;
      publicKey?: string | null;
    };
    if (!keyData.enabled || !keyData.publicKey) {
      return { ok: true, subscribed: false };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as unknown as BufferSource,
      });
    }

    const subJson = sub.toJSON();
    if (subJson?.endpoint && subJson?.keys?.p256dh && subJson?.keys?.auth) {
      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: (() => {
          const h = params.authHeaders();
          h.set('Content-Type', 'application/json');
          return h;
        })(),
        body: JSON.stringify({ subscription: subJson }),
      });
      if (!saveRes.ok) {
        return { ok: false, error: 'تعذر تسجيل اشتراك الجهاز على الخادم.' };
      }
      return { ok: true, subscribed: true };
    }
    return { ok: true, subscribed: false };
  } catch {
    return { ok: true, subscribed: false };
  }
}

export async function unsubscribeBrowserWebPush(params: {
  authHeaders: () => Headers;
}): Promise<void> {
  try {
    const reg = await getActiveSwRegistration();
    const sub = reg && 'pushManager' in reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint;
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    if (endpoint) {
      const h = params.authHeaders();
      h.set('Content-Type', 'application/json');
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        credentials: 'include',
        headers: h,
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // ignore cleanup failure
  }
}

export type NotificationTone =
  | 'default'
  | 'order'
  | 'transport'
  | 'healthcare'
  | 'urgent';

export interface NotificationAudioCandidate {
  id?: string;
  title?: string;
  body?: string;
  section?: string;
  eventType?: string;
  kind?: string;
  type?: string;
  priority?: 'normal' | 'high' | 'urgent';
}

export function resolveNotificationTone(
  notif: NotificationAudioCandidate
): NotificationTone {
  const kind = String(notif.kind || notif.type || '').toLowerCase();
  if (
    notif.priority === 'urgent' ||
    kind.includes('healthcare_call') ||
    kind.includes('healthcare:call') ||
    kind.includes('dispute')
  ) {
    return 'urgent';
  }
  if (
    notif.section === 'healthcare' ||
    notif.section === 'doctor' ||
    notif.eventType === 'healthcare_activity' ||
    kind.includes('healthcare')
  ) {
    return 'healthcare';
  }
  if (
    notif.section === 'driver' ||
    notif.section === 'transport' ||
    notif.eventType === 'transport_activity' ||
    kind.includes('transport')
  ) {
    return 'transport';
  }
  if (
    notif.section === 'merchant' ||
    notif.eventType === 'order_status' ||
    kind.includes('order')
  ) {
    return 'order';
  }
  return 'default';
}

export function shouldSpeakNotification(
  notif: NotificationAudioCandidate,
  prefs?: {
    enabled?: boolean;
    voiceReadoutEnabled?: boolean;
    voiceReadoutUrgentOnly?: boolean;
  } | null
): boolean {
  if (!prefs) return false;
  if (prefs.enabled === false) return false;
  if (!prefs.voiceReadoutEnabled) return false;
  if (prefs.voiceReadoutUrgentOnly) {
    const tone = resolveNotificationTone(notif);
    return (
      notif.priority === 'urgent' ||
      notif.priority === 'high' ||
      tone === 'urgent' ||
      tone === 'order' ||
      tone === 'transport' ||
      tone === 'healthcare'
    );
  }
  return true;
}

export function buildSpokenNotificationText(
  notif: NotificationAudioCandidate
): string {
  const clean = (value?: string) =>
    String(value || '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[\u200f\u200e]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const title = clean(notif.title);
  const body = clean(notif.body);
  const tone = resolveNotificationTone(notif);

  let prefix = '';
  if (tone === 'urgent') {
    prefix = 'تنبيه عاجل: ';
  } else if (tone === 'healthcare') {
    prefix = 'تنبيه طبي: ';
  } else if (tone === 'transport') {
    prefix = 'تنبيه توصيل: ';
  } else if (tone === 'order' && String(notif.kind || '').includes('created')) {
    prefix = 'طلب جديد: ';
  }

  const combined =
    body && !title.includes(body) ? `${prefix}${title}. ${body}` : `${prefix}${title || body}`;
  return combined.slice(0, 220).trim();
}

export interface RoleNotificationSummary {
  title: string;
  subtitle: string;
  badge: string;
  highlights: string[];
  sampleVoiceMessage: string;
}

export function getRoleNotificationSummary(
  role?: string | null
): RoleNotificationSummary {
  switch (role) {
    case 'driver':
      return {
        badge: 'وضع السائق والكابتن',
        title: 'تنبيهات الرحلات والتوصيل الفورية',
        subtitle: 'تصلك رحلات التوصيل والشحن القريبة مع قراءة صوتية واضحة أثناء القيادة دون الحاجة للنظر للشاشة.',
        highlights: ['إشعار فوري لرحلات التوصيل القريبة', 'نغمة ثلاثية واضحة على الطريق', 'قراءة صوتية تلقائية للمسار والسعر'],
        sampleVoiceMessage: 'تنبيه توصيل: طلب توصيل جاهز للاستلام بالقرب منك.',
      };
    case 'merchant':
    case 'staff':
      return {
        badge: 'وضع التاجر والمتجر',
        title: 'تنبيهات الطلبات الجديدة والتجهيز',
        subtitle: 'لا يفوتك أي طلب جديد أو تأكيد دفع أو وصول كابتن للاستلام مع نغمة مميزة وقراءة صوتية فورية.',
        highlights: ['تنبيه فوري للطلبات الجديدة', 'إشعار وصول الكابتن والحوالات', 'قراءة صوتية أثناء التغليف والتجهيز'],
        sampleVoiceMessage: 'طلب جديد: وصل طلب عميل جديد إلى متجرك وهو بانتظار الاعتماد.',
      };
    case 'hospital':
    case 'clinic':
    case 'doctor':
    case 'pharmacy':
    case 'medical_wholesaler':
      return {
        badge: 'الوضع الطبي والمستشفيات',
        title: 'تنبيهات المواعيد والاستشارات ومكالمات الفيديو',
        subtitle: 'تزامن فوري للمواعيد الجديدة وتأكيدات الدفع والمكالمات المباشرة وطلبات التوريد الطبي.',
        highlights: ['رنين عاجل لمكالمات الفيديو المباشرة', 'إشعار فوري لحجوزات المرضى والمدفوعات', 'قراءة صوتية لحالات الاستقبال والعيادات'],
        sampleVoiceMessage: 'تنبيه طبي: لديك حجز موعد جديد في المنشأة بانتظار التأكيد.',
      };
    default:
      return {
        badge: 'وضع العميل والمتابعة',
        title: 'تحديثات طلباتك وعروضك لحظة بلحظة',
        subtitle: 'تابع تجهيز طلباتك ووصول الكابتن ومواعيدك الطبية وتخفيضات المتاجر التي تتابعها فور حدوثها.',
        highlights: ['تتبع صوتي ومرئي لحالة الطلب', 'تأكيد فوري لمواعيد المستشفيات', 'تنبيهات التخفيضات للمتاجر المتابعة'],
        sampleVoiceMessage: 'تنبيه من كنز اليمن: تم تفعيل القراءة الصوتية لتنبيهاتك بنجاح.',
      };
  }
}

export function playNotificationChime(tone: NotificationTone = 'default'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const scheduleBeep = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      duration: number,
      volume: number,
      type: OscillatorType = 'sine'
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      osc.frequency.exponentialRampToValueAtTime(
        freqEnd,
        now + startOffset + duration * 0.65
      );
      gain.gain.setValueAtTime(volume, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (tone === 'urgent') {
      scheduleBeep(880, 1046, 0, 0.16, 0.18, 'triangle');
      scheduleBeep(880, 1046, 0.2, 0.16, 0.18, 'triangle');
      scheduleBeep(1046, 1175, 0.4, 0.22, 0.18, 'triangle');
    } else if (tone === 'transport') {
      scheduleBeep(659, 880, 0, 0.12, 0.15, 'sine');
      scheduleBeep(784, 988, 0.15, 0.12, 0.15, 'sine');
      scheduleBeep(988, 1175, 0.3, 0.18, 0.15, 'sine');
    } else if (tone === 'healthcare') {
      scheduleBeep(587, 784, 0, 0.18, 0.14, 'sine');
      scheduleBeep(784, 988, 0.22, 0.24, 0.14, 'sine');
    } else if (tone === 'order') {
      scheduleBeep(523, 659, 0, 0.14, 0.14, 'sine');
      scheduleBeep(659, 880, 0.16, 0.22, 0.14, 'sine');
    } else {
      scheduleBeep(660, 880, 0, 0.22, 0.11, 'sine');
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 850);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

const spokenNotificationIds = new Set<string>();
const voiceQueue: Array<{ text: string; rate: number; id?: string }> = [];
let isProcessingVoiceQueue = false;
let voiceQueueAbort: AbortController | null = null;

function rememberSpokenId(id?: string): void {
  if (!id) return;
  spokenNotificationIds.add(id);
  if (spokenNotificationIds.size > 200) {
    const first = spokenNotificationIds.values().next().value;
    if (first) spokenNotificationIds.delete(first);
  }
}

export function hasNotificationBeenSpoken(id?: string): boolean {
  return Boolean(id && spokenNotificationIds.has(id));
}

export function stopNotificationVoiceQueue(): void {
  voiceQueue.length = 0;
  if (voiceQueueAbort) {
    voiceQueueAbort.abort();
    voiceQueueAbort = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

async function processVoiceQueue(options?: {
  authHeaders?: () => Headers;
}): Promise<void> {
  if (isProcessingVoiceQueue || typeof window === 'undefined') return;
  isProcessingVoiceQueue = true;

  try {
    const { playArabicSpeech } = await import('./arabicSpeechPlayer');
    while (voiceQueue.length > 0) {
      const next = voiceQueue.shift();
      if (!next?.text) continue;
      const controller = new AbortController();
      voiceQueueAbort = controller;
      try {
        await playArabicSpeech({
          text: next.text,
          speechRate: next.rate,
          signal: controller.signal,
        });
      } catch {
        // Silently continue queue if a single announcement fails
      } finally {
        if (voiceQueueAbort === controller) {
          voiceQueueAbort = null;
        }
      }
    }
  } catch {
    // Dynamic import fallback ignored
  } finally {
    isProcessingVoiceQueue = false;
  }
}

export function enqueueNotificationVoiceAnnouncement(
  notif: NotificationAudioCandidate,
  options?: {
    rate?: number;
    force?: boolean;
    authHeaders?: () => Headers;
  }
): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && notif.id && spokenNotificationIds.has(notif.id)) {
    return false;
  }
  const text = buildSpokenNotificationText(notif);
  if (!text) return false;
  if (!options?.force) {
    rememberSpokenId(notif.id);
  }
  const rate = Math.min(1.4, Math.max(0.85, Number(options?.rate) || 1.1));
  if (voiceQueue.length >= 5) {
    voiceQueue.shift();
  }
  voiceQueue.push({ text, rate, id: notif.id });
  void processVoiceQueue({ authHeaders: options?.authHeaders });
  return true;
}

export async function testVoiceNotificationReadout(options?: {
  message?: string;
  role?: string | null;
  rate?: number;
  authHeaders?: () => Headers;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const { unlockArabicAudioPlayback } = await import('./arabicSpeechPlayer');
    unlockArabicAudioPlayback();
  } catch {
    // ignore unlock error
  }
  const text =
    options?.message ||
    getRoleNotificationSummary(options?.role).sampleVoiceMessage;
  playNotificationChime(
    options?.role === 'driver'
      ? 'transport'
      : options?.role === 'merchant'
        ? 'order'
        : options?.role === 'hospital' ||
            options?.role === 'clinic' ||
            options?.role === 'doctor' ||
            options?.role === 'pharmacy'
          ? 'healthcare'
          : 'default'
  );
  return enqueueNotificationVoiceAnnouncement(
    { title: text, body: '' },
    { rate: options?.rate, force: true, authHeaders: options?.authHeaders }
  );
}


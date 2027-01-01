import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Package,
  Search,
  Send,
  Smartphone,
  Store,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  NotificationEventType,
  NotificationSection,
  PlatformUser,
  ProductItem,
  RealtimeNotification,
  StoreVendor,
  UserNotificationPreferences,
} from '../types/platform';
import {
  ALL_NOTIFICATION_EVENT_TYPES,
  ALL_NOTIFICATION_SECTIONS,
  canUserAccessNotificationSection,
  createDefaultNotificationPreferences,
} from '../utils/notificationEngine';
import {
  enqueueNotificationVoiceAnnouncement,
  getNotificationPermissionState,
  getRoleNotificationSummary,
  resolveNotificationTone,
  stopNotificationVoiceQueue,
  subscribeBrowserToWebPush,
  testVoiceNotificationReadout,
  unsubscribeBrowserWebPush,
} from '../utils/storeNotificationEngine';

interface StoreNotificationPrefsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stores: StoreVendor[];
  products?: ProductItem[];
  favoriteStoreIds?: string[];
  currentUser?: PlatformUser | null;
  notifications?: RealtimeNotification[];
  preferences?: UserNotificationPreferences | null;
  authHeaders?: () => Headers;
  onSavePreferences?: (
    prefs: Partial<UserNotificationPreferences>
  ) => Promise<void>;
  onToggleFollowTarget?: (
    targetType: 'store' | 'product',
    targetId: string,
    action?: 'follow' | 'unfollow' | 'toggle'
  ) => Promise<void>;
  onMarkNotificationRead?: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead?: () => Promise<void>;
  onDeleteNotification?: (notificationId: string) => Promise<void>;
  onSendTestNotification?: () => Promise<void>;
  onNavigateNotification?: (notification: RealtimeNotification) => void;
}

type ModalTabId = 'inbox' | 'settings' | 'following';

const SECTION_LABELS = new Map<NotificationSection, string>(
  ALL_NOTIFICATION_SECTIONS.map((s) => [s.id, s.label])
);

const MATCH_REASON_LABELS: Record<
  NonNullable<RealtimeNotification['matchReason']>,
  string
> = {
  followed_product: 'سلعة تتابعها',
  followed_store: 'متجر تتابعه',
  direct_recipient: 'تنبيه مباشر',
  section_subscription: 'اشتراك القسم',
};

export const StoreNotificationPrefsModal: React.FC<
  StoreNotificationPrefsModalProps
> = ({
  isOpen,
  onClose,
  stores,
  products = [],
  currentUser,
  notifications = [],
  preferences,
  authHeaders,
  onSavePreferences,
  onToggleFollowTarget,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onSendTestNotification,
  onNavigateNotification,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTabId>('inbox');
  const [sectionFilter, setSectionFilter] = useState<NotificationSection | 'all'>('all');
  const [followTypeTab, setFollowTypeTab] = useState<'store' | 'product'>('store');
  const [followSearch, setFollowSearch] = useState('');
  const [permissionState, setPermissionState] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const effectivePrefs = useMemo<UserNotificationPreferences>(() => {
    if (preferences) return preferences;
    return createDefaultNotificationPreferences(
      currentUser?.id || 'guest',
      currentUser?.role
    );
  }, [preferences, currentUser?.id, currentUser?.role]);

  const roleSummary = useMemo(
    () => getRoleNotificationSummary(currentUser?.role),
    [currentUser?.role]
  );

  const handleToggleVoiceReadout = async () => {
    const nextEnabled = !effectivePrefs.voiceReadoutEnabled;
    if (!nextEnabled) {
      stopNotificationVoiceQueue();
    } else {
      void testVoiceNotificationReadout({
        role: currentUser?.role,
        rate: effectivePrefs.voiceReadoutRate,
        authHeaders,
      });
    }
    await handleUpdatePrefs(
      {
        enabled: true,
        soundEnabled: true,
        voiceReadoutEnabled: nextEnabled,
      },
      nextEnabled
        ? 'تم تفعيل القراءة الصوتية الفورية للتنبيهات ومزامنتها على أجهزتك.'
        : 'تم إيقاف القراءة الصوتية التلقائية للتنبيهات.'
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    setPermissionState(getNotificationPermissionState());
    setFeedback('');
    setErrorMsg('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const showToast = (msg: string) => {
    setErrorMsg('');
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  const showError = (msg: string) => {
    setFeedback('');
    setErrorMsg(msg);
  };

  const accessibleSections = useMemo(() => {
    if (!currentUser) return ALL_NOTIFICATION_SECTIONS;
    return ALL_NOTIFICATION_SECTIONS.filter((s) =>
      canUserAccessNotificationSection(currentUser, s.id)
    );
  }, [currentUser]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (sectionFilter !== 'all' && n.section !== sectionFilter) return false;
      return true;
    });
  }, [notifications, sectionFilter]);

  const followedStoreIdSet = useMemo(
    () => new Set(effectivePrefs.followedStores.map((f) => f.targetId)),
    [effectivePrefs.followedStores]
  );
  const followedProductIdSet = useMemo(
    () => new Set(effectivePrefs.followedProducts.map((f) => f.targetId)),
    [effectivePrefs.followedProducts]
  );

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const filteredCatalogStores = useMemo(() => {
    const q = followSearch.trim().toLowerCase();
    return stores
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.governorate.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [stores, followSearch]);

  const filteredCatalogProducts = useMemo(() => {
    const q = followSearch.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!q) return true;
        const storeName = storeById.get(p.storeId)?.name || '';
        return (
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          storeName.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [products, storeById, followSearch]);

  const handleEnableMobilePush = async () => {
    if (!authHeaders) return;
    setBusyAction(true);
    try {
      const result = await subscribeBrowserToWebPush({ authHeaders });
      setPermissionState(getNotificationPermissionState());
      if (!result.ok) {
        showError(result.error || 'تعذر تفعيل إشعارات الجوال.');
        return;
      }
      await onSavePreferences?.({
        enabled: true,
        mobilePushEnabled: true,
      });
      showToast(
        result.subscribed
          ? 'تم ربط هذا الجهاز بإشعارات الجوال المتزامنة بنجاح!'
          : 'تم تفعيل إشعارات المتصفح والتنبيهات الفورية بنجاح!'
      );
    } catch {
      showError('حدث خطأ أثناء تفعيل إشعارات الجوال.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDisableMobilePush = async () => {
    setBusyAction(true);
    try {
      if (authHeaders) {
        await unsubscribeBrowserWebPush({ authHeaders });
      }
      await onSavePreferences?.({ mobilePushEnabled: false });
      showToast('تم إيقاف دفع الإشعارات لهذا الجهاز.');
    } catch {
      showError('تعذر إيقاف دفع الإشعارات.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdatePrefs = async (
    patch: Partial<UserNotificationPreferences>,
    toastLabel?: string
  ) => {
    if (!onSavePreferences) return;
    setBusyAction(true);
    try {
      await onSavePreferences(patch);
      if (toastLabel) showToast(toastLabel);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'تعذر حفظ إعدادات الإشعارات.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleSection = (sectionId: NotificationSection) => {
    const exists = effectivePrefs.enabledSections.includes(sectionId);
    const nextSections = exists
      ? effectivePrefs.enabledSections.filter((s) => s !== sectionId)
      : [...effectivePrefs.enabledSections, sectionId];
    void handleUpdatePrefs(
      { enabledSections: nextSections },
      'تم تحديث الأقسام المشتركة في الإشعارات.'
    );
  };

  const handleToggleEventType = (eventTypeId: NotificationEventType) => {
    const exists = effectivePrefs.enabledEventTypes.includes(eventTypeId);
    const nextTypes = exists
      ? effectivePrefs.enabledEventTypes.filter((e) => e !== eventTypeId)
      : [...effectivePrefs.enabledEventTypes, eventTypeId];
    void handleUpdatePrefs(
      { enabledEventTypes: nextTypes },
      'تم تحديث أنواع التنبيهات المختارة.'
    );
  };

  const handleFollowToggle = async (
    targetType: 'store' | 'product',
    targetId: string,
    label: string
  ) => {
    if (!onToggleFollowTarget) return;
    setBusyAction(true);
    try {
      const currentlyFollowing =
        targetType === 'store'
          ? followedStoreIdSet.has(targetId)
          : followedProductIdSet.has(targetId);
      await onToggleFollowTarget(
        targetType,
        targetId,
        currentlyFollowing ? 'unfollow' : 'follow'
      );
      showToast(
        currentlyFollowing
          ? `تم إلغاء متابعة تنبيهات "${label}".`
          : `ستصلك إشعارات كل جديد وتخفيض لـ "${label}".`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'تعذر تحديث قائمة المتابعة.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleTriggerTest = async () => {
    if (!onSendTestNotification) return;
    setBusyAction(true);
    try {
      await onSendTestNotification();
      showToast('تم إرسال إشعار تجريبي متزامن لحسابك.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'تعذر إرسال الإشعار التجريبي.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="notification-center-modal"
      role="dialog"
      aria-modal="true"
      aria-label="مركز التنبيهات وإعدادات الإشعارات المتزامنة"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="w-full max-w-3xl bg-[#F7F6F2] border border-[#E2DFD7] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#121619] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B]/20 border border-[#0E7C5B]/40 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-[#34D399]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  مركز التنبيهات وإشعارات الجوال
                </h2>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-num shrink-0">
                    {unreadCount} جديد
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-gray-300 truncate">
                إشعارات متزامنة لجميع الأقسام مع متابعة المتاجر والسلع
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق مركز الإشعارات"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="تبويبات مركز الإشعارات"
          className="px-3 sm:px-6 py-2.5 bg-white border-b border-[#E2DFD7] flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inbox'}
            data-testid="notif-tab-inbox"
            onClick={() => setActiveTab('inbox')}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'inbox'
                ? 'bg-[#0E7C5B] text-white'
                : 'bg-[#F7F6F2] text-[#4B5563] hover:bg-[#ECEAE3]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>التنبيهات الواردة ({notifications.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            data-testid="notif-tab-settings"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'settings'
                ? 'bg-[#0E7C5B] text-white'
                : 'bg-[#F7F6F2] text-[#4B5563] hover:bg-[#ECEAE3]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>أنواع التنبيهات والأقسام</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'following'}
            data-testid="notif-tab-following"
            onClick={() => setActiveTab('following')}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'following'
                ? 'bg-[#0E7C5B] text-white'
                : 'bg-[#F7F6F2] text-[#4B5563] hover:bg-[#ECEAE3]'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>
              متابعة متجر أو سلعة (
              {effectivePrefs.followedStores.length +
                effectivePrefs.followedProducts.length}
              )
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {feedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {/* TAB 1: Synchronized Cross-Section Inbox */}
          {activeTab === 'inbox' && (
            <div className="space-y-4">
              {/* Role-Aware Quick Voice Alerts Strip */}
              <div
                className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  effectivePrefs.voiceReadoutEnabled
                    ? 'bg-emerald-50/80 border-[#0E7C5B]/40'
                    : 'bg-white border-[#E2DFD7]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold text-[#0E7C5B]">
                      {roleSummary.badge}
                    </span>
                    <span className="text-xs font-extrabold text-[#121619]">
                      · {roleSummary.title}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#4B5563] leading-relaxed">
                    {roleSummary.subtitle}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction}
                    data-testid="modal-toggle-voice-alerts-btn"
                    onClick={() => void handleToggleVoiceReadout()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                      effectivePrefs.voiceReadoutEnabled
                        ? 'bg-[#0E7C5B] text-white hover:bg-[#0B6449]'
                        : 'bg-[#121619] text-white hover:bg-[#272D33]'
                    }`}
                  >
                    {effectivePrefs.voiceReadoutEnabled ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>القراءة الصوتية نشطة ✓</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>تفعيل القراءة الصوتية</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => {
                      void testVoiceNotificationReadout({
                        role: currentUser?.role,
                        rate: effectivePrefs.voiceReadoutRate,
                        authHeaders,
                      });
                      showToast('تم تشغيل تجربة النغمة والقراءة الصوتية.');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#D1CEC5] text-[#121619] text-xs font-bold hover:bg-[#F7F6F2] cursor-pointer disabled:opacity-50"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>تجربة الصوت</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor="notif-section-filter"
                    className="text-xs font-bold text-[#121619] shrink-0"
                  >
                    القسم:
                  </label>
                  <select
                    id="notif-section-filter"
                    value={sectionFilter}
                    onChange={(e) =>
                      setSectionFilter(
                        e.target.value as NotificationSection | 'all'
                      )
                    }
                    className="h-9 px-2.5 text-xs font-semibold bg-white border border-[#D1CEC5] rounded-xl text-[#121619]"
                  >
                    <option value="all">جميع الأقسام ({notifications.length})</option>
                    {accessibleSections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {onSendTestNotification && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleTriggerTest}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-white border border-[#D1CEC5] text-[#121619] hover:bg-[#ECEAE3] rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>تنبيه تجريبي</span>
                    </button>
                  )}
                  {unreadCount > 0 && onMarkAllNotificationsRead && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void onMarkAllNotificationsRead()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-[#0E7C5B] text-white hover:bg-[#0B6449] rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>تحديد الكل كمقروء</span>
                    </button>
                  )}
                </div>
              </div>

              {filteredNotifications.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center space-y-3">
                  <Bell className="w-9 h-9 text-[#9CA3AF] mx-auto" />
                  <div className="text-sm font-bold text-[#121619]">
                    لا توجد تنبيهات في هذا القسم حالياً
                  </div>
                  <p className="text-xs text-[#4B5563] max-w-md mx-auto">
                    سيتم مزامنة كل طلب جديد أو عرض أو تحديث سعر في المتاجر أو
                    العقارات أو الحراج هنا فوراً وعلى جهازك الجوال.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('following')}
                      className="px-4 py-2 text-xs font-bold bg-[#0E7C5B] text-white rounded-xl cursor-pointer"
                    >
                      اختر متجر أو سلعة للمتابعة
                    </button>
                    {onSendTestNotification && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleTriggerTest}
                        className="px-4 py-2 text-xs font-bold bg-white border border-[#D1CEC5] text-[#121619] rounded-xl cursor-pointer"
                      >
                        اختبار وصول التنبيهات
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredNotifications.map((notif) => {
                    const tone = resolveNotificationTone(notif);
                    const isUrgent = tone === 'urgent';
                    return (
                      <article
                        key={notif.id}
                        className={`p-3.5 sm:p-4 rounded-2xl border transition-colors ${
                          isUrgent && !notif.read
                            ? 'bg-rose-50/75 border-rose-300'
                            : notif.read
                              ? 'bg-white border-[#E2DFD7]'
                              : 'bg-[#ECFDF5]/60 border-[#0E7C5B]/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px]">
                              <span className="px-2 py-0.5 rounded-md bg-[#121619] text-white font-bold">
                                {notif.section
                                  ? SECTION_LABELS.get(notif.section) || notif.section
                                  : 'إشعار عام'}
                              </span>
                              {isUrgent && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-bold">
                                  عاجل
                                </span>
                              )}
                              {notif.matchReason && (
                                <span className="px-2 py-0.5 rounded-md bg-[#0E7C5B]/15 text-[#065F46] font-bold">
                                  {MATCH_REASON_LABELS[notif.matchReason]}
                                </span>
                              )}
                              {!notif.read && !isUrgent && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-bold">
                                  جديد
                                </span>
                              )}
                              <span className="text-[#6B7280] font-mono-num">
                                {new Date(notif.createdAt).toLocaleString('ar-YE', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  day: 'numeric',
                                  month: 'short',
                                })}
                              </span>
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-[#121619]">
                              {notif.title}
                            </h3>
                            <p className="text-xs text-[#4B5563] leading-relaxed">
                              {notif.body}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                void enqueueNotificationVoiceAnnouncement(notif, {
                                  force: true,
                                  rate: effectivePrefs.voiceReadoutRate,
                                  authHeaders,
                                });
                              }}
                              title="قراءة التنبيه صوتياً"
                              aria-label={`قراءة صوتية: ${notif.title}`}
                              className="p-2 rounded-lg bg-white border border-[#D1CEC5] text-[#0E7C5B] hover:bg-[#ECFDF5] cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                            {onNavigateNotification && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!notif.read && onMarkNotificationRead) {
                                    void onMarkNotificationRead(notif.id);
                                  }
                                  onNavigateNotification(notif);
                                  onClose();
                                }}
                                title="الانتقال للتفاصيل"
                                aria-label={`عرض تفاصيل: ${notif.title}`}
                                className="p-2 rounded-lg bg-[#0E7C5B] text-white hover:bg-[#0B6449] cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!notif.read && onMarkNotificationRead && (
                              <button
                                type="button"
                                onClick={() => void onMarkNotificationRead(notif.id)}
                                title="تحديد كمقروء"
                                aria-label={`تحديد الإشعار كمقروء: ${notif.title}`}
                                className="p-2 rounded-lg bg-white border border-[#D1CEC5] text-[#0E7C5B] hover:bg-[#ECEAE3] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteNotification && (
                              <button
                                type="button"
                                onClick={() => void onDeleteNotification(notif.id)}
                                title="حذف التنبيه"
                                aria-label={`حذف الإشعار: ${notif.title}`}
                                className="p-2 rounded-lg bg-white border border-[#D1CEC5] text-[#6B7280] hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Mobile Push + Types + Sections Preferences */}
          {activeTab === 'settings' && (
            <div className="space-y-5">
              {/* Mobile & PWA Push Activation Card */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#121619]">
                      <Smartphone className="w-4 h-4 text-[#0E7C5B]" />
                      <span>إشعارات تطبيق الجوال والمزامنة الفورية (PWA)</span>
                    </div>
                    <p className="text-xs text-[#4B5563]">
                      {permissionState === 'granted' &&
                      effectivePrefs.mobilePushEnabled
                        ? 'إشعارات الجوال مفعلة وتستقبل التنبيهات حتى في الخلفية.'
                        : permissionState === 'denied'
                          ? 'تم حظر إذن الإشعارات في المتصفح — يمكنك السماح به من إعدادات الموقع في المتصفح.'
                          : 'فعّل إشعارات الجوال لتصل التنبيهات لشاشة الهاتف عند إضافة عروض أو طلبات جديدة.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {permissionState !== 'granted' ||
                    !effectivePrefs.mobilePushEnabled ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        data-testid="activate-mobile-push-btn"
                        onClick={handleEnableMobilePush}
                        className="px-4 py-2.5 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        تفعيل إشعارات الجوال
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleDisableMobilePush}
                        className="px-3.5 py-2 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 text-xs font-bold rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        إشعارات الجوال نشطة ✓ (إيقاف)
                      </button>
                    )}
                    {onSendTestNotification && (
                      <button
                        type="button"
                        disabled={busyAction}
                        data-testid="send-test-notif-btn"
                        onClick={handleTriggerTest}
                        className="px-3.5 py-2.5 bg-[#121619] hover:bg-[#232A2F] text-white text-xs font-bold rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        تجربة التنبيه
                      </button>
                    )}
                  </div>
                </div>

                {/* Master & Sound Toggles */}
                <div className="pt-3 border-t border-[#E2DFD7] flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleUpdatePrefs(
                        { enabled: !effectivePrefs.enabled },
                        effectivePrefs.enabled
                          ? 'تم كتم جميع الإشعارات مؤقتاً.'
                          : 'تم تشغيل جميع الإشعارات.'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      effectivePrefs.enabled
                        ? 'bg-[#ECFDF5] border-[#0E7C5B]/40 text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {effectivePrefs.enabled ? (
                      <Bell className="w-3.5 h-3.5" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {effectivePrefs.enabled
                        ? 'استقبال التنبيهات: مفعل'
                        : 'استقبال التنبيهات: متوقف'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleUpdatePrefs(
                        { soundEnabled: !effectivePrefs.soundEnabled },
                        effectivePrefs.soundEnabled
                          ? 'تم كتم صوت التنبيهات.'
                          : 'تم تفعيل صوت التنبيهات.'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      effectivePrefs.soundEnabled
                        ? 'bg-white border-[#0E7C5B]/40 text-[#121619]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {effectivePrefs.soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {effectivePrefs.soundEnabled
                        ? 'صوت النغمة: مفعل'
                        : 'صوت النغمة: صامت'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction}
                    data-testid="settings-toggle-voice-readout-btn"
                    onClick={() => void handleToggleVoiceReadout()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      effectivePrefs.voiceReadoutEnabled
                        ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
                    }`}
                  >
                    {effectivePrefs.voiceReadoutEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {effectivePrefs.voiceReadoutEnabled
                        ? 'القراءة الصوتية الفورية: مفعلة'
                        : 'القراءة الصوتية الفورية: متوقفة'}
                    </span>
                  </button>
                </div>

                {/* Voice Readout Tuning (Urgent Filter & Speed) */}
                <div className="pt-3 border-t border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-[#121619] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(effectivePrefs.voiceReadoutUrgentOnly)}
                      onChange={() =>
                        void handleUpdatePrefs(
                          {
                            voiceReadoutUrgentOnly:
                              !effectivePrefs.voiceReadoutUrgentOnly,
                          },
                          'تم تحديث تصفية القراءة الصوتية.'
                        )
                      }
                      className="rounded text-[#0E7C5B] focus:ring-[#0E7C5B]"
                    />
                    <span>قراءة التنبيهات الهامة والعاجلة فقط (طلبات، رحلات، مواعيد، مكالمات)</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[#4B5563] font-semibold">السرعة:</span>
                    {[
                      { rate: 0.95, label: 'هادئة' },
                      { rate: 1.1, label: 'طبيعية' },
                      { rate: 1.25, label: 'سريعة' },
                    ].map((opt) => {
                      const active =
                        Math.abs((effectivePrefs.voiceReadoutRate || 1.1) - opt.rate) < 0.05;
                      return (
                        <button
                          key={opt.rate}
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void handleUpdatePrefs(
                              { voiceReadoutRate: opt.rate },
                              `تم ضبط سرعة القراءة الصوتية: ${opt.label}.`
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer border transition-colors ${
                            active
                              ? 'bg-[#121619] text-white border-[#121619]'
                              : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:border-[#0E7C5B]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Event Types Selection */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#121619]">
                      أنواع التنبيهات والإشعارات التي تصلك
                    </h3>
                    <p className="text-[11px] text-[#4B5563]">
                      اختر بدقة نوع التحديثات التي ترغب في استلامها
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleUpdatePrefs(
                        {
                          enabledEventTypes:
                            effectivePrefs.enabledEventTypes.length ===
                            ALL_NOTIFICATION_EVENT_TYPES.length
                              ? []
                              : ALL_NOTIFICATION_EVENT_TYPES.map((e) => e.id),
                        },
                        'تم تحديث جميع أنواع التنبيهات.'
                      )
                    }
                    className="text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    {effectivePrefs.enabledEventTypes.length ===
                    ALL_NOTIFICATION_EVENT_TYPES.length
                      ? 'إلغاء تحديد الكل'
                      : 'تحديد جميع الأنواع'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_NOTIFICATION_EVENT_TYPES.map((evt) => {
                    const checked = effectivePrefs.enabledEventTypes.includes(
                      evt.id
                    );
                    return (
                      <label
                        key={evt.id}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#ECFDF5]/60 border-[#0E7C5B]/40'
                            : 'bg-[#FAF9F6] border-[#E2DFD7]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleEventType(evt.id)}
                          className="mt-0.5 rounded text-[#0E7C5B] focus:ring-[#0E7C5B]"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#121619]">
                            {evt.label}
                          </div>
                          <div className="text-[11px] text-[#4B5563] leading-snug">
                            {evt.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Sections Selection */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#121619]">
                      الأقسام المفعلة للإشعارات
                    </h3>
                    <p className="text-[11px] text-[#4B5563]">
                      تنطبق الإشعارات على جميع الأقسام المختارة وتُزامن تلقائياً بين أجهزتك
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleUpdatePrefs(
                        {
                          enabledSections:
                            effectivePrefs.enabledSections.length >=
                            accessibleSections.length
                              ? []
                              : accessibleSections.map((s) => s.id),
                        },
                        'تم تحديث الأقسام المفعلة.'
                      )
                    }
                    className="text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    {effectivePrefs.enabledSections.length >=
                    accessibleSections.length
                      ? 'إلغاء جميع الأقسام'
                      : 'تفعيل جميع الأقسام'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {accessibleSections.map((sec) => {
                    const checked = effectivePrefs.enabledSections.includes(
                      sec.id
                    );
                    return (
                      <label
                        key={sec.id}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#ECFDF5]/60 border-[#0E7C5B]/40'
                            : 'bg-[#FAF9F6] border-[#E2DFD7]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleSection(sec.id)}
                          className="mt-0.5 rounded text-[#0E7C5B] focus:ring-[#0E7C5B]"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#121619]">
                            {sec.label}
                          </div>
                          <div className="text-[11px] text-[#4B5563] leading-snug">
                            {sec.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Follow Specific Store or Product */}
          {activeTab === 'following' && (
            <div className="space-y-4">
              {/* Followed Summary */}
              {(effectivePrefs.followedStores.length > 0 ||
                effectivePrefs.followedProducts.length > 0) && (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold text-[#121619]">
                    المتابعات الحالية لتنبيهات الجديد والعروض:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {effectivePrefs.followedStores.map((item) => (
                      <button
                        key={`fs-${item.targetId}`}
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void handleFollowToggle('store', item.targetId, item.label)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#0E7C5B]/40 text-[#065F46] text-xs font-bold cursor-pointer hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300"
                      >
                        <Store className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                        <X className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ))}
                    {effectivePrefs.followedProducts.map((item) => (
                      <button
                        key={`fp-${item.targetId}`}
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void handleFollowToggle('product', item.targetId, item.label)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300"
                      >
                        <Package className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                        <X className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Search & Picker */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="follow-picker-stores-btn"
                      onClick={() => setFollowTypeTab('store')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        followTypeTab === 'store'
                          ? 'bg-[#121619] text-white'
                          : 'bg-[#F7F6F2] text-[#4B5563]'
                      }`}
                    >
                      اختيار متجر ({stores.length})
                    </button>
                    <button
                      type="button"
                      data-testid="follow-picker-products-btn"
                      onClick={() => setFollowTypeTab('product')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        followTypeTab === 'product'
                          ? 'bg-[#121619] text-white'
                          : 'bg-[#F7F6F2] text-[#4B5563]'
                      }`}
                    >
                      اختيار سلعة ({products.length})
                    </button>
                  </div>

                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={followSearch}
                      onChange={(e) => setFollowSearch(e.target.value)}
                      placeholder={
                        followTypeTab === 'store'
                          ? 'ابحث عن اسم المتجر أو المحافظة...'
                          : 'ابحث عن اسم السلعة أو المتجر...'
                      }
                      aria-label="بحث لاختيار متجر أو سلعة"
                      className="w-full h-9 pr-9 pl-3 text-xs bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl text-[#121619]"
                    />
                  </div>
                </div>

                {followTypeTab === 'store' ? (
                  <div className="divide-y divide-[#E2DFD7] max-h-80 overflow-y-auto">
                    {filteredCatalogStores.map((store) => {
                      const isFollowed = followedStoreIdSet.has(store.id);
                      return (
                        <div
                          key={store.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={store.image}
                              alt={store.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-lg object-cover border border-[#E2DFD7] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#121619] truncate">
                                {store.name}
                              </div>
                              <div className="text-[11px] text-[#4B5563] truncate">
                                {store.category} · {store.governorate}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void handleFollowToggle('store', store.id, store.name)
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              isFollowed
                                ? 'bg-[#0E7C5B] text-white'
                                : 'bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>{isFollowed ? 'تتابع ✓' : 'متابعة التنبيهات'}</span>
                          </button>
                        </div>
                      );
                    })}
                    {filteredCatalogStores.length === 0 && (
                      <div className="py-6 text-center text-xs text-[#4B5563]">
                        لا توجد متاجر مطابقة للبحث.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] max-h-80 overflow-y-auto">
                    {filteredCatalogProducts.map((product) => {
                      const isFollowed = followedProductIdSet.has(product.id);
                      const parentStore = storeById.get(product.storeId);
                      return (
                        <div
                          key={product.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={product.image}
                              alt={product.title}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-lg object-cover border border-[#E2DFD7] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#121619] truncate">
                                {product.title}
                              </div>
                              <div className="text-[11px] text-[#4B5563] truncate">
                                {parentStore?.name || 'متجر'} ·{' '}
                                {product.price.toLocaleString()} ر.ي
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void handleFollowToggle(
                                'product',
                                product.id,
                                product.title
                              )
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              isFollowed
                                ? 'bg-amber-600 text-white'
                                : 'bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] hover:bg-[#ECEAE3]'
                            }`}
                          >
                            <Bell className="w-3.5 h-3.5" />
                            <span>{isFollowed ? 'تتابع ✓' : 'متابعة السلعة'}</span>
                          </button>
                        </div>
                      );
                    })}
                    {filteredCatalogProducts.length === 0 && (
                      <div className="py-6 text-center text-xs text-[#4B5563]">
                        لا توجد سلع مطابقة للبحث.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

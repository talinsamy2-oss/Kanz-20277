import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  HeartHandshake,
  HelpCircle,
  LayoutGrid,
  Menu,
  MoreHorizontal,
  PackageSearch,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Store,
  Tag,
  Truck,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  AppShellModeId,
  CurrencyConfig,
  PlatformUser,
  SiteContentConfig,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  CURRENCY_META,
  DEFAULT_CURRENCY_CONFIG,
  sanitizeCurrencyConfig,
} from '../utils/currencyEngine';
import {
  buildDefaultDisplayPreferences,
  type UserDisplayPreferences,
} from '../utils/displayPreferences';
import { hasPermission } from '../utils/permissions';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import { resolvePlatformSurfaceTheme } from '../utils/storefrontLayoutEngine';
import { ApkDownloadButton } from './PWAInstallButton';
import { SidebarDisplayControls } from './SidebarDisplayControls';
import type { AppSection } from './TopNavbar';
import { preloadSectionBundle } from '../utils/sectionLoader';
import { PORTAL_LABELS } from '../utils/arabicTextHelper';

export interface WorkspaceNavItem {
  id: AppSection;
  label: string;
  group: 'markets' | 'portals' | 'admin';
  icon: React.ReactNode;
}

interface AppWorkspaceShellProps {
  shellMode: AppShellModeId;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onPrefetchSection?: (section: AppSection) => void;
  currentUser: PlatformUser;
  hasBusinessAccess: boolean;
  onOpenAuth: () => void;
  onOpenAiAssistant: () => void;
  onOpenStoreNotifications?: () => void;
  unreadNotificationsCount?: number;
  voiceAlertsEnabled?: boolean;
  onToggleVoiceAlerts?: () => void;
  onOpenEnhancements?: () => void;
  onOpenRoleGuide?: (tab?: 'current' | 'role' | 'all') => void;
  liteMode: boolean;
  onToggleLiteMode: () => void;
  easyMode?: boolean;
  onToggleEasyMode?: () => void;
  apkDownloadUrl?: string;
  siteContent?: SiteContentConfig;
  announcementBar?: React.ReactNode;
  displayPrefs?: UserDisplayPreferences;
  onChangeDisplayPrefs?: (next: UserDisplayPreferences) => void;
  onResetDisplayPrefs?: () => void;
  currencyConfig?: CurrencyConfig;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  children: React.ReactNode;
}

const GROUP_LABELS: Record<WorkspaceNavItem['group'], string> = {
  markets: 'تسوّق وخدمات',
  portals: 'إدارة حسابك',
  admin: 'إدارة المنصة',
};

export const AppWorkspaceShell: React.FC<AppWorkspaceShellProps> = ({
  shellMode,
  activeSection,
  onSelectSection,
  onPrefetchSection,
  currentUser,
  hasBusinessAccess,
  onOpenAuth,
  onOpenAiAssistant,
  onOpenStoreNotifications,
  unreadNotificationsCount = 0,
  voiceAlertsEnabled = false,
  onToggleVoiceAlerts,
  onOpenEnhancements,
  onOpenRoleGuide,
  liteMode,
  onToggleLiteMode,
  easyMode,
  onToggleEasyMode,
  apkDownloadUrl,
  siteContent: rawSiteContent,
  announcementBar,
  displayPrefs: rawDisplayPrefs,
  onChangeDisplayPrefs,
  onResetDisplayPrefs,
  currencyConfig,
  activeCurrency,
  onChangeCurrency,
  children,
}) => {
  const resolvedCurrencyCfg = useMemo(
    () => sanitizeCurrencyConfig(currencyConfig || DEFAULT_CURRENCY_CONFIG),
    [currencyConfig]
  );
  const currentCurrency: SupportedCurrencyCode =
    activeCurrency && resolvedCurrencyCfg.enabledCurrencies.includes(activeCurrency)
      ? activeCurrency
      : resolvedCurrencyCfg.defaultDisplayCurrency || 'YER';
  const siteContent = useMemo(
    () => mergeSiteContent(rawSiteContent),
    [rawSiteContent]
  );
  const surfaceTheme = useMemo(
    () => resolvePlatformSurfaceTheme(siteContent.platformSurfaceTheme),
    [siteContent.platformSurfaceTheme]
  );
  const logoSrc =
    sanitizeSafeMediaUrl(siteContent.siteLogoUrl, '/icon.svg') || '/icon.svg';

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [drawerDisplaySettingsOpen, setDrawerDisplaySettingsOpen] = useState(false);
  const [topMoreOpen, setTopMoreOpen] = useState(false);
  const [focusBarHidden, setFocusBarHidden] = useState(false);

  useEffect(() => {
    if ((!sidebarDrawerOpen && !topMoreOpen) || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarDrawerOpen(false);
        setTopMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarDrawerOpen, topMoreOpen]);

  const effectiveDisplayPrefs = useMemo(
    () => rawDisplayPrefs || buildDefaultDisplayPreferences(siteContent),
    [rawDisplayPrefs, siteContent]
  );

  const handleChangePrefs = (next: UserDisplayPreferences) => {
    onChangeDisplayPrefs?.(next);
  };

  const handleResetPrefs = () => {
    onResetDisplayPrefs?.();
  };

  const visibleNavItems = useMemo<WorkspaceNavItem[]>(() => {
    const all: (WorkspaceNavItem & { allowed: boolean })[] = [
      {
        id: 'storefront',
        label: 'المتاجر والخدمات',
        group: 'markets',
        icon: <Store className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'view_storefront'),
      },
      {
        id: 'transport',
        label: 'النقل والتوصيل',
        group: 'markets',
        icon: <Truck className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'direct_transport'),
      },
      {
        id: 'haraj',
        label: 'بيع وشراء',
        group: 'markets',
        icon: <Tag className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'haraj_market'),
      },
      {
        id: 'real_estate',
        label: 'العقارات',
        group: 'markets',
        icon: <Building2 className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'real_estate_market'),
      },
      {
        id: 'healthcare',
        label: 'المستشفيات والعيادات',
        group: 'markets',
        icon: <Stethoscope className="w-4 h-4 shrink-0" />,
        allowed: true,
      },
      {
        id: 'jobs',
        label: 'الوظائف',
        group: 'markets',
        icon: <Briefcase className="w-4 h-4 shrink-0" />,
        allowed: true,
      },
      {
        id: 'tracking',
        label: 'طلباتي',
        group: 'markets',
        icon: <PackageSearch className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'track_orders'),
      },
      {
        id: 'merchant',
        label: PORTAL_LABELS.merchant.full,
        group: 'portals',
        icon: <Briefcase className="w-4 h-4 shrink-0" />,
        allowed:
          (hasPermission(currentUser, 'merchant_portal') || hasBusinessAccess) &&
          currentUser.role !== 'craftsman',
      },
      {
        id: 'craftsman',
        label: 'إدارة مهنتي',
        group: 'portals',
        icon: <Wrench className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'craftsman_portal') ||
          currentUser.role === 'craftsman',
      },
      {
        id: 'medical',
        label: 'بوابة المنشأة الطبية',
        group: 'portals',
        icon: <Stethoscope className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'medical_portal'),
      },
      {
        id: 'doctor',
        label: 'بوابة الطبيب والاستشارات',
        group: 'portals',
        icon: <UserCheck className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'doctor_portal') ||
          currentUser.role === 'doctor',
      },
      {
        id: 'driver',
        label: 'طلبات التوصيل',
        group: 'portals',
        icon: <Compass className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'driver_portal'),
      },
      {
        id: 'admin',
        label: 'لوحة التحكم',
        group: 'admin',
        icon: <Shield className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard'),
      },
    ];
    return all.filter((item) => item.allowed);
  }, [currentUser, hasBusinessAccess]);

  const normalizedActiveSection =
    activeSection === 'business' ? 'merchant' : activeSection;

  const activeNavItem =
    visibleNavItems.find((item) => item.id === normalizedActiveSection) ||
    visibleNavItems[0];

  const groupedItems = useMemo(() => {
    const groups: { group: WorkspaceNavItem['group']; items: WorkspaceNavItem[] }[] = [
      {
        group: 'markets',
        items: visibleNavItems.filter((i) => i.group === 'markets'),
      },
      {
        group: 'portals',
        items: visibleNavItems.filter((i) => i.group === 'portals'),
      },
      {
        group: 'admin',
        items: visibleNavItems.filter((i) => i.group === 'admin'),
      },
    ];
    return groups.filter((g) => g.items.length > 0);
  }, [visibleNavItems]);

  const roleLabel = useMemo(() => {
    if (currentUser.role === 'admin' || currentUser.role === 'staff') {
      return 'الإدارة المركزية';
    }
    if (currentUser.role === 'doctor') return 'بوابة الطبيب / المستشار';
    if (
      currentUser.role === 'hospital' ||
      currentUser.role === 'clinic' ||
      currentUser.role === 'pharmacy' ||
      currentUser.role === 'medical_wholesaler'
    ) {
      return 'حساب منشأة طبية';
    }
    if (currentUser.role === 'driver') return 'حساب كابتن';
    if (currentUser.role === 'craftsman') return 'حساب مهني';
    if (currentUser.role === 'merchant') return 'حساب تاجر';
    return 'حساب عميل';
  }, [currentUser.role]);

  const selectAndClose = (section: AppSection) => {
    onSelectSection(section);
    setSidebarDrawerOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const triggerPrefetch = (section: AppSection) => {
    preloadSectionBundle(section);
    onPrefetchSection?.(section);
  };

  // Universal Slide-Over Sidebar Drawer (Accessible on Desktop & Mobile across ALL shell modes)
  const universalSidebarDrawer = sidebarDrawerOpen && (
    <div
      data-testid="sidebar-drawer"
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="القائمة الجانبية وتخصيص العرض"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={() => setSidebarDrawerOpen(false)}
      />
      <aside
        className="relative z-10 w-80 max-w-[88vw] h-full overflow-y-auto p-4 space-y-5 border-l kanz-theme-surface shadow-2xl"
        style={{
          backgroundColor: surfaceTheme.surfaceBg,
          borderColor: surfaceTheme.borderColor,
          color: surfaceTheme.textColor,
        }}
      >
        <div
          className="flex items-center justify-between pb-3 border-b"
          style={{ borderColor: surfaceTheme.borderColor }}
        >
          <div className="flex items-center gap-2.5">
            <img
              src={logoSrc}
              alt={siteContent.siteName}
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fbApplied) {
                  img.dataset.fbApplied = '1';
                  img.src = '/icon.svg';
                }
              }}
              className="w-8 h-8 rounded-lg border object-cover"
              style={{ borderColor: surfaceTheme.borderColor }}
            />
            <div>
              <div className="text-sm font-bold">{siteContent.siteName}</div>
              <div
                className="text-[11px]"
                style={{ color: surfaceTheme.textMutedColor }}
              >
                {roleLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-sidebar-drawer-btn"
            onClick={() => setSidebarDrawerOpen(false)}
            aria-label="إغلاق القائمة"
            className="p-2 rounded-lg border cursor-pointer"
            style={{ borderColor: surfaceTheme.borderColor }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Display Zoom, Fit & Bottom Nav Customization Collapsible Button */}
        <div className="space-y-2">
          <button
            type="button"
            data-testid="toggle-drawer-display-settings-btn"
            onClick={() => setDrawerDisplaySettingsOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold hover:opacity-95 transition-all cursor-pointer"
            style={{
              borderColor: surfaceTheme.borderColor,
              backgroundColor: surfaceTheme.surfaceMutedBg,
              color: surfaceTheme.textColor,
            }}
          >
            <span className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal
                className="w-4 h-4 shrink-0"
                style={{ color: surfaceTheme.accentColor }}
              />
              <span className="truncate">إعدادات العرض والشريط السفلي</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span
                className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded-md"
                style={{ backgroundColor: `${surfaceTheme.accentColor}15`, color: surfaceTheme.accentColor }}
              >
                {effectiveDisplayPrefs.zoomPercent}%
              </span>
              {drawerDisplaySettingsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" style={{ color: surfaceTheme.textMutedColor }} />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" style={{ color: surfaceTheme.textMutedColor }} />
              )}
            </span>
          </button>

          {drawerDisplaySettingsOpen && (
            <SidebarDisplayControls
              prefs={effectiveDisplayPrefs}
              onChangePrefs={handleChangePrefs}
              onResetPrefs={handleResetPrefs}
              currentUser={currentUser}
              hasBusinessAccess={hasBusinessAccess}
              accentColor={surfaceTheme.accentColor}
              borderColor={surfaceTheme.borderColor}
              mutedColor={surfaceTheme.textMutedColor}
              surfaceMutedBg={surfaceTheme.surfaceMutedBg}
            />
          )}
        </div>

        {onOpenRoleGuide && (
          <button
            type="button"
            data-testid="drawer-open-role-guide-btn"
            onClick={() => {
              setSidebarDrawerOpen(false);
              onOpenRoleGuide('role');
            }}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
            style={{
              borderColor: `${surfaceTheme.accentColor}40`,
              backgroundColor: `${surfaceTheme.accentColor}12`,
              color: surfaceTheme.accentColor,
            }}
          >
            <span className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="truncate">دليل الاستخدام وخريطة دوري</span>
            </span>
            <span className="text-[11px] font-medium opacity-80 shrink-0">؟</span>
          </button>
        )}

        {groupedItems.map((grp) => (
          <div key={grp.group} className="space-y-1.5">
            <div
              className="text-[11px] font-bold px-2"
              style={{ color: surfaceTheme.textMutedColor }}
            >
              {GROUP_LABELS[grp.group]}
            </div>
            <div className="space-y-1">
              {grp.items.map((item) => {
                const isActive = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectAndClose(item.id)}
                    onMouseEnter={() => triggerPrefetch(item.id)}
                    onFocus={() => triggerPrefetch(item.id)}
                    onTouchStart={() => triggerPrefetch(item.id)}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-right"
                    style={
                      isActive
                        ? {
                            backgroundColor: surfaceTheme.accentColor,
                            color: '#FFFFFF',
                          }
                        : {
                            color: surfaceTheme.textColor,
                          }
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </aside>
    </div>
  );

  const headerUtilityActions = (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button
        type="button"
        onClick={onToggleLiteMode}
        aria-pressed={liteMode}
        title="وضع الاستخدام السريع"
        aria-label="وضع الاستخدام السريع"
        className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-semibold border rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          liteMode
            ? 'bg-[#FEF3C7] text-[#78350F] border-[#D4A459]'
            : 'kanz-theme-surface border'
        }`}
      >
        <Zap className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline">وضع سريع</span>
      </button>
      {onToggleVoiceAlerts && (
        <button
          type="button"
          data-testid="toggle-voice-alerts-btn"
          onClick={onToggleVoiceAlerts}
          aria-pressed={voiceAlertsEnabled}
          title={
            voiceAlertsEnabled
              ? 'إيقاف القراءة الصوتية الفورية للتنبيهات'
              : 'تفعيل القراءة الصوتية الفورية للتنبيهات'
          }
          aria-label={
            voiceAlertsEnabled
              ? 'إيقاف القراءة الصوتية للتنبيهات'
              : 'تفعيل القراءة الصوتية للتنبيهات'
          }
          className={`relative p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
            voiceAlertsEnabled
              ? 'bg-emerald-50 border-[#0E7C5B]/50 text-[#0E7C5B]'
              : 'kanz-theme-surface border text-[#6B7280] hover:opacity-90'
          }`}
        >
          {voiceAlertsEnabled ? (
            <>
              <Volume2 className="w-4 h-4" />
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
              />
            </>
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
        </button>
      )}
      {onOpenStoreNotifications && (
        <button
          type="button"
          data-testid="open-notifications-btn"
          onClick={onOpenStoreNotifications}
          title="مركز الإشعارات والتنبيهات المتزامنة"
          aria-label={`مركز الإشعارات${unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} غير مقروء)` : ''}`}
          className="relative p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl kanz-theme-surface border hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Bell className="w-4 h-4" style={{ color: surfaceTheme.accentColor }} />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-1 -left-1 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[11px] leading-none font-bold font-mono-num flex items-center justify-center shadow-xs">
              {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
            </span>
          )}
        </button>
      )}
      {onOpenRoleGuide && (
        <button
          type="button"
          data-testid="open-role-guide-btn"
          onClick={() => onOpenRoleGuide('current')}
          title="دليل الاستخدام وخريطة الأقسام (اضغط ?)"
          aria-label="دليل الاستخدام"
          className="inline-flex items-center gap-1 p-2 sm:px-2.5 min-h-[40px] min-w-[40px] justify-center rounded-xl kanz-theme-surface border text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
        >
          <HelpCircle className="w-4 h-4 shrink-0" style={{ color: surfaceTheme.accentColor }} />
          <span className="hidden xl:inline">دليل</span>
        </button>
      )}
      {onToggleEasyMode && (
        <button
          type="button"
          onClick={onToggleEasyMode}
          aria-pressed={easyMode}
          title="الوضع الميسّر لكبار السن وذوي التعليم المحدود"
          aria-label="الوضع الميسّر"
          className={`inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-2 min-h-[40px] min-w-[40px] text-[11px] sm:text-xs font-extrabold border rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            easyMode
              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
              : 'bg-[#ECFDF5] text-[#065F46] border-[#0E7C5B]/40'
          }`}
        >
          <HeartHandshake className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline lg:hidden">{easyMode ? 'ميسّر ✓' : 'ميسّر'}</span>
          <span className="hidden lg:inline">{easyMode ? 'الوضع الميسّر ✓' : 'الوضع الميسّر'}</span>
        </button>
      )}
      <ApkDownloadButton apkUrl={apkDownloadUrl} compactMobile />
      <button
        type="button"
        onClick={onOpenAuth}
        className="px-2.5 sm:px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        style={{ backgroundColor: surfaceTheme.accentColor }}
      >
        حسابي<span className="hidden sm:inline">{` · ${currentUser.name.split(' ')[0]}`}</span>
      </button>
    </div>
  );

  // MODE 1: Smart Collapsible Sidebar Rail (Compact 248px / 72px)
  const sidebarRailAside =
    shellMode === 'sidebar_rail' ? (
          <aside
            data-testid="app-sidebar-rail"
            aria-label="شريط البوابات الجانبي"
            className={`hidden lg:flex flex-col shrink-0 border-l sticky top-0 h-screen transition-[width] duration-200 ${
              sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
            }`}
            style={{
              backgroundColor: surfaceTheme.surfaceBg,
              borderColor: surfaceTheme.borderColor,
              color: surfaceTheme.textColor,
            }}
          >
            {/* Brand + Collapse */}
            <div
              className="h-16 px-3.5 flex items-center justify-between gap-2 border-b shrink-0"
              style={{ borderColor: surfaceTheme.borderColor }}
            >
              <button
                type="button"
                onClick={() => selectAndClose(visibleNavItems[0]?.id || 'storefront')}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
              >
                <img
                  src={logoSrc}
                  alt={siteContent.siteName}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fbApplied) {
                      img.dataset.fbApplied = '1';
                      img.src = '/icon.svg';
                    }
                  }}
                  className="w-8 h-8 rounded-xl border shrink-0 object-cover"
                  style={{ borderColor: surfaceTheme.borderColor }}
                />
                {!sidebarCollapsed && (
                  <div className="min-w-0 text-right">
                    <div className="text-sm font-bold truncate">
                      {siteContent.siteName}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: surfaceTheme.accentColor }}
                    >
                      {roleLabel}
                    </div>
                  </div>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                aria-label={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
                title={sidebarCollapsed ? 'توسيع القائمة' : 'طي القائمة'}
                className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer shrink-0"
                style={{
                  borderColor: surfaceTheme.borderColor,
                  color: surfaceTheme.textMutedColor,
                }}
              >
                {sidebarCollapsed ? (
                  <ChevronLeft className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Grouped Navigation + Compact Display & Bottom Bar Quick Controls */}
            <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
              {groupedItems.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div
                      className="px-2.5 pb-1 text-[11px] font-bold tracking-wide"
                      style={{ color: surfaceTheme.textMutedColor }}
                    >
                      {GROUP_LABELS[grp.group]}
                    </div>
                  )}
                  {grp.items.map((item) => {
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectAndClose(item.id)}
                        onMouseEnter={() => triggerPrefetch(item.id)}
                        onFocus={() => triggerPrefetch(item.id)}
                        onTouchStart={() => triggerPrefetch(item.id)}
                        title={sidebarCollapsed ? item.label : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full flex items-center ${
                          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2.5 min-h-[40px] rounded-xl text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer`}
                        style={
                          isActive
                            ? {
                                backgroundColor: surfaceTheme.accentColor,
                                color: '#FFFFFF',
                              }
                            : {
                                color: surfaceTheme.textColor,
                              }
                        }
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          {!sidebarCollapsed && (
                            <span className="truncate whitespace-nowrap">
                              {item.label}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {sidebarCollapsed ? (
                <div className="pt-2 border-t flex justify-center" style={{ borderColor: surfaceTheme.borderColor }}>
                  <button
                    type="button"
                    data-testid="rail-open-display-drawer-btn"
                    onClick={() => setSidebarDrawerOpen(true)}
                    title="تخصيص العرض والشريط السفلي"
                    aria-label="تخصيص العرض والشريط السفلي"
                    className="p-2.5 rounded-xl border hover:opacity-80 cursor-pointer"
                    style={{
                      borderColor: surfaceTheme.borderColor,
                      color: surfaceTheme.accentColor,
                    }}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  className="pt-3 border-t space-y-2"
                  style={{ borderColor: surfaceTheme.borderColor }}
                >
                  <button
                    type="button"
                    data-testid="rail-open-display-drawer-btn"
                    onClick={() => setSidebarDrawerOpen(true)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                    style={{
                      borderColor: surfaceTheme.borderColor,
                      backgroundColor: surfaceTheme.surfaceMutedBg,
                      color: surfaceTheme.textColor,
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <SlidersHorizontal
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: surfaceTheme.accentColor }}
                      />
                      <span className="truncate">إعدادات العرض والشريط</span>
                    </span>
                    <span
                      className="font-mono-num text-[11px] font-bold shrink-0"
                      style={{ color: surfaceTheme.accentColor }}
                    >
                      {effectiveDisplayPrefs.zoomPercent}%
                    </span>
                  </button>
                </div>
              )}
            </nav>

            {/* User Quick Footer */}
            {!sidebarCollapsed && (
              <div
                className="p-3 border-t text-xs space-y-1 shrink-0"
                style={{
                  borderColor: surfaceTheme.borderColor,
                  backgroundColor: surfaceTheme.surfaceMutedBg,
                }}
              >
                <div className="font-bold truncate">{currentUser.name}</div>
                <div
                  className="text-[11px] truncate"
                  style={{ color: surfaceTheme.textMutedColor }}
                >
                  {currentUser.governorate} · {currentUser.district}
                </div>
              </div>
            )}
          </aside>
    ) : null;

  const sidebarRailHeader =
    shellMode === 'sidebar_rail' ? (
            <header
              data-testid="app-shell-header"
              className="sticky top-0 z-40 h-14 md:h-16 px-3 sm:px-6 border-b backdrop-blur-md flex items-center justify-between gap-3"
              style={{
                backgroundColor: surfaceTheme.headerBg,
                borderColor: surfaceTheme.borderColor,
                color: surfaceTheme.textColor,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  data-testid="open-sidebar-drawer-btn"
                  onClick={() => setSidebarDrawerOpen(true)}
                  aria-label="فتح القائمة الجانبية وتخصيص العرض"
                  className="lg:hidden p-2 rounded-xl border cursor-pointer shrink-0"
                  style={{ borderColor: surfaceTheme.borderColor }}
                >
                  <Menu className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2 min-w-0 lg:hidden">
                  <img
                    src={logoSrc}
                    alt={siteContent.siteName}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fbApplied) {
                        img.dataset.fbApplied = '1';
                        img.src = '/icon.svg';
                      }
                    }}
                    className="w-7 h-7 rounded-lg border shrink-0 object-cover"
                    style={{ borderColor: surfaceTheme.borderColor }}
                  />
                  <span className="text-sm font-bold truncate">
                    {siteContent.siteName}
                  </span>
                </div>
                <div className="hidden lg:flex items-center gap-2 text-xs sm:text-sm min-w-0">
                  <span style={{ color: surfaceTheme.textMutedColor }}>
                    {siteContent.siteName}
                  </span>
                  <span style={{ color: surfaceTheme.textMutedColor }}>/</span>
                  <span className="font-bold truncate">
                    {activeNavItem?.label}
                  </span>
                </div>
              </div>

              {headerUtilityActions}
            </header>
    ) : null;

  // MODE 2: Clean Single Top Bar (Full-width 1520px Canvas + Overflow Menu)
  const primaryTopItems = visibleNavItems.slice(0, 5);
  const overflowTopItems = visibleNavItems.slice(5);
  const activeInOverflow = overflowTopItems.some((item) => item.id === activeSection);
  const topBarHeader =
    shellMode === 'top_bar' ? (
        <header
          data-testid="app-top-bar"
          className="sticky top-0 z-40 border-b backdrop-blur-md"
          style={{
            backgroundColor: surfaceTheme.headerBg,
            borderColor: surfaceTheme.borderColor,
            color: surfaceTheme.textColor,
          }}
        >
          <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 sm:gap-5">
            {/* Zone 1: Brand + Mobile Drawer Trigger */}
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <button
                type="button"
                data-testid="open-sidebar-drawer-btn"
                onClick={() => setSidebarDrawerOpen(true)}
                aria-label="فتح القائمة الجانبية وتخصيص العرض"
                title="القائمة الجانبية وتخصيص العرض"
                className="lg:hidden p-2 rounded-xl border cursor-pointer shrink-0"
                style={{ borderColor: surfaceTheme.borderColor }}
              >
                <Menu className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => selectAndClose(visibleNavItems[0]?.id || 'storefront')}
                className="flex items-center gap-2 text-sm sm:text-base font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <img
                  src={logoSrc}
                  alt={siteContent.siteName}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fbApplied) {
                      img.dataset.fbApplied = '1';
                      img.src = '/icon.svg';
                    }
                  }}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border object-cover shrink-0"
                  style={{ borderColor: surfaceTheme.borderColor }}
                />
                <span>{siteContent.siteName}</span>
              </button>
            </div>

            {/* Zone 2: Clean Single-Row Primary Portals + "المزيد" Overflow */}
            <nav
              aria-label="البوابات الرئيسية"
              className="hidden lg:flex items-center gap-1 min-w-0"
            >
              {primaryTopItems.map((item) => {
                const isActive = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectAndClose(item.id)}
                    onMouseEnter={() => triggerPrefetch(item.id)}
                    onFocus={() => triggerPrefetch(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-1.5 px-3 min-h-[42px] text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-lg ${
                      isActive ? 'font-bold' : 'hover:opacity-80'
                    }`}
                    style={{
                      color: isActive ? surfaceTheme.accentColor : surfaceTheme.textMutedColor,
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        className="absolute bottom-0 inset-x-3 h-0.5 rounded-full"
                        style={{ backgroundColor: surfaceTheme.accentColor }}
                      />
                    )}
                  </button>
                );
              })}

              {overflowTopItems.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setTopMoreOpen((o) => !o)}
                    aria-expanded={topMoreOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1 px-2.5 min-h-[42px] text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      color: activeInOverflow
                        ? surfaceTheme.accentColor
                        : surfaceTheme.textMutedColor,
                      backgroundColor:
                        topMoreOpen || activeInOverflow
                          ? surfaceTheme.surfaceMutedBg
                          : 'transparent',
                    }}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                    <span>المزيد</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {topMoreOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setTopMoreOpen(false)}
                      />
                      <div
                        role="menu"
                        className="absolute left-0 mt-1.5 z-50 w-52 rounded-2xl border shadow-xl p-1.5 space-y-0.5"
                        style={{
                          backgroundColor: surfaceTheme.surfaceBg,
                          borderColor: surfaceTheme.borderColor,
                        }}
                      >
                        {overflowTopItems.map((item) => {
                          const isActive = item.id === activeSection;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setTopMoreOpen(false);
                                selectAndClose(item.id);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-right transition-colors cursor-pointer"
                              style={
                                isActive
                                  ? {
                                      backgroundColor: surfaceTheme.accentSoftBg,
                                      color: surfaceTheme.accentColor,
                                    }
                                  : { color: surfaceTheme.textColor }
                              }
                            >
                              {item.icon}
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </nav>

            {/* Zone 3: Utilities & Account */}
            {headerUtilityActions}
          </div>
        </header>
    ) : null;

  // MODE 3: Focus Canvas + Collapsible Floating Bar (92%+ Viewport for Media & Listings)
  const floatingDockHeader =
    shellMode === 'floating_dock' ? (
        <header
          data-testid="app-shell-header"
          className="sticky top-0 z-40 border-b backdrop-blur-md"
          style={{
            backgroundColor: surfaceTheme.headerBg,
            borderColor: surfaceTheme.borderColor,
            color: surfaceTheme.textColor,
          }}
        >
          <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                data-testid="open-sidebar-drawer-btn"
                onClick={() => setSidebarDrawerOpen(true)}
                aria-label="فتح القائمة الجانبية وتخصيص العرض"
                title="القائمة الجانبية وتخصيص العرض والشريط السفلي"
                className="p-2 rounded-xl border cursor-pointer shrink-0"
                style={{ borderColor: surfaceTheme.borderColor }}
              >
                <SlidersHorizontal className="w-4 h-4" style={{ color: surfaceTheme.accentColor }} />
              </button>
              <button
                type="button"
                onClick={() => selectAndClose(visibleNavItems[0]?.id || 'storefront')}
                className="flex items-center gap-2 text-sm sm:text-base font-extrabold whitespace-nowrap min-w-0 cursor-pointer"
              >
                <img
                  src={logoSrc}
                  alt={siteContent.siteName}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fbApplied) {
                      img.dataset.fbApplied = '1';
                      img.src = '/icon.svg';
                    }
                  }}
                  className="w-7 h-7 rounded-lg border object-cover shrink-0"
                  style={{ borderColor: surfaceTheme.borderColor }}
                />
                <span className="truncate">{siteContent.siteName}</span>
              </button>
              <span
                className="hidden sm:inline text-xs font-semibold border-r pr-2.5"
                style={{
                  borderColor: surfaceTheme.borderColor,
                  color: surfaceTheme.accentColor,
                }}
              >
                {activeNavItem?.label}
              </span>
            </div>

            {headerUtilityActions}
          </div>
        </header>
    ) : null;

  const floatingDockBar =
    shellMode === 'floating_dock' ? (
        <div
          data-testid="app-floating-dock"
          className="no-print hidden lg:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-40 items-center gap-1.5"
        >
          {focusBarHidden ? (
            <button
              type="button"
              onClick={() => setFocusBarHidden(false)}
              aria-label="إظهار شريط البوابات العائم"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border shadow-lg backdrop-blur-xl text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: surfaceTheme.headerBg,
                borderColor: surfaceTheme.borderColor,
                color: surfaceTheme.textColor,
              }}
            >
              <Eye className="w-3.5 h-3.5" style={{ color: surfaceTheme.accentColor }} />
              <span>البوابات</span>
            </button>
          ) : (
            <nav
              aria-label="شريط التركيز العائم"
              className="max-w-[92vw] overflow-x-auto no-scrollbar flex items-center gap-0.5 px-2 py-1.5 rounded-2xl border shadow-xl backdrop-blur-xl"
              style={{
                backgroundColor: surfaceTheme.headerBg,
                borderColor: surfaceTheme.borderColor,
                color: surfaceTheme.textColor,
              }}
            >
              {visibleNavItems.map((item) => {
                const isActive = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectAndClose(item.id)}
                    onMouseEnter={() => triggerPrefetch(item.id)}
                    onFocus={() => triggerPrefetch(item.id)}
                    onTouchStart={() => triggerPrefetch(item.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 min-h-[36px] rounded-xl text-[11px] lg:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    style={
                      isActive
                        ? {
                            backgroundColor: surfaceTheme.accentColor,
                            color: '#FFFFFF',
                          }
                        : {
                            color: surfaceTheme.textColor,
                          }
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setFocusBarHidden(true)}
                title="إخفاء الشريط العائم للتركيز الكامل"
                aria-label="إخفاء الشريط العائم"
                className="p-2 rounded-xl hover:opacity-75 cursor-pointer shrink-0 border-r mr-1 pr-2"
                style={{
                  borderColor: surfaceTheme.borderColor,
                  color: surfaceTheme.textMutedColor,
                }}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </nav>
          )}
        </div>
    ) : null;

  // MODE 4: Dual-Tier Operations Bar (Compact 48px + 44px = 92px total)
  const commandBarHeader =
    shellMode === 'command_bar' ? (
      <header
        data-testid="app-command-bar"
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          backgroundColor: surfaceTheme.headerBg,
          borderColor: surfaceTheme.borderColor,
          color: surfaceTheme.textColor,
        }}
      >
        <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              data-testid="open-sidebar-drawer-btn"
              onClick={() => setSidebarDrawerOpen(true)}
              aria-label="فتح القائمة الجانبية وتخصيص العرض"
              title="القائمة الجانبية وتخصيص العرض والشريط السفلي"
              className="p-1.5 rounded-xl border cursor-pointer shrink-0"
              style={{ borderColor: surfaceTheme.borderColor }}
            >
              <SlidersHorizontal className="w-4 h-4" style={{ color: surfaceTheme.accentColor }} />
            </button>
            <button
              type="button"
              onClick={() => selectAndClose(visibleNavItems[0]?.id || 'storefront')}
              className="flex items-center gap-2 text-sm sm:text-base font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src={logoSrc}
                alt={siteContent.siteName}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.fbApplied) {
                    img.dataset.fbApplied = '1';
                    img.src = '/icon.svg';
                  }
                }}
                className="w-7 h-7 rounded-lg border object-cover shrink-0"
                style={{ borderColor: surfaceTheme.borderColor }}
              />
              <span>{siteContent.siteName}</span>
            </button>
            <span
              className="hidden sm:inline text-xs font-medium border-r pr-2.5"
              style={{
                borderColor: surfaceTheme.borderColor,
                color: surfaceTheme.textMutedColor,
              }}
            >
              {roleLabel}
            </span>
          </div>

          {headerUtilityActions}
        </div>

        {/* Tier 2: Crisp 44px Segmented Portal Rail */}
        <nav
          aria-label="شريط بوابات المنصة"
          className="hidden lg:block border-t h-11"
          style={{
            borderColor: surfaceTheme.borderColor,
            backgroundColor: surfaceTheme.surfaceMutedBg,
          }}
        >
          <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-full flex items-center gap-1 overflow-x-auto no-scrollbar">
            {visibleNavItems.map((item) => {
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectAndClose(item.id)}
                  onMouseEnter={() => triggerPrefetch(item.id)}
                  onFocus={() => triggerPrefetch(item.id)}
                  onTouchStart={() => triggerPrefetch(item.id)}
                  className="relative inline-flex items-center gap-1.5 px-3 h-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={
                    isActive
                      ? {
                          color: surfaceTheme.accentColor,
                          fontWeight: 700,
                        }
                      : {
                          color: surfaceTheme.textMutedColor,
                        }
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      className="absolute bottom-0 inset-x-2 h-0.5 rounded-full"
                      style={{ backgroundColor: surfaceTheme.accentColor }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>
    ) : null;

  return (
    <div className="min-h-screen flex flex-col">
      {announcementBar}
      {topBarHeader}
      {floatingDockHeader}
      {commandBarHeader}
      <div className="flex-1 flex items-stretch">
        {sidebarRailAside}
        <div className="flex-1 min-w-0 flex flex-col">
          {sidebarRailHeader}
          <div
            className={`flex-1 min-w-0 ${
              shellMode === 'floating_dock'
                ? focusBarHidden
                  ? 'pb-4'
                  : 'lg:pb-20'
                : ''
            }`}
          >
            {children}
          </div>
        </div>
      </div>
      {floatingDockBar}
      {universalSidebarDrawer}
    </div>
  );
};

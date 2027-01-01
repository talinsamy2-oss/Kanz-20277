import React, { useMemo } from 'react';
import { Bell, Compass, HeartHandshake, HelpCircle, SlidersHorizontal, Sparkles, Zap } from 'lucide-react';
import type {
  CurrencyConfig,
  PlatformSectionId,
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
  ROLE_CATALOG,
  canUserAccessSection,
  resolveDefaultSectionForUser,
} from '../utils/roleArchitecture';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import { ApkDownloadButton } from './PWAInstallButton';
import { AndroidApkNavButton } from './AndroidApkDownloadModal';
import { preloadSectionBundle } from '../utils/sectionLoader';
import { PORTAL_LABELS } from '../utils/arabicTextHelper';

export type AppSection = PlatformSectionId;

interface TopNavbarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onPrefetchSection?: (section: AppSection) => void;
  currentUser: PlatformUser | null;
  hasBusinessAccess?: boolean;
  onOpenAuth: () => void;
  onOpenAiAssistant?: () => void;
  onOpenStoreNotifications?: () => void;
  unreadNotificationsCount?: number;
  onOpenEnhancements?: () => void;
  onOpenRoleGuide?: (tab?: 'current' | 'role' | 'all') => void;
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
  easyMode?: boolean;
  onToggleEasyMode?: () => void;
  apkDownloadUrl?: string;
  siteContent?: SiteContentConfig;
  onOpenSidebarDrawer?: () => void;
  currencyConfig?: CurrencyConfig;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = React.memo(({
  activeSection,
  onSelectSection,
  onPrefetchSection,
  currentUser,
  hasBusinessAccess = false,
  onOpenAuth,
  onOpenAiAssistant,
  onOpenStoreNotifications,
  unreadNotificationsCount = 0,
  onOpenEnhancements,
  onOpenRoleGuide,
  liteMode = false,
  onToggleLiteMode,
  easyMode = false,
  onToggleEasyMode,
  apkDownloadUrl,
  siteContent: rawSiteContent,
  onOpenSidebarDrawer,
  currencyConfig: rawCurrencyConfig,
  activeCurrency = 'YER',
  onChangeCurrency,
}) => {
  const resolvedCurrencyCfg = useMemo(
    () => sanitizeCurrencyConfig(rawCurrencyConfig, DEFAULT_CURRENCY_CONFIG),
    [rawCurrencyConfig]
  );
  const currentCurrency = resolvedCurrencyCfg.enabledCurrencies.includes(activeCurrency)
    ? activeCurrency
    : resolvedCurrencyCfg.defaultDisplayCurrency;
  const siteContent = useMemo(
    () => mergeSiteContent(rawSiteContent),
    [rawSiteContent]
  );
  const logoSrc = sanitizeSafeMediaUrl(siteContent.siteLogoUrl, '/icon.svg') || '/icon.svg';
  const visibleNavItems = useMemo(() => {
    const candidates: { id: AppSection; label: string }[] = [
      { id: 'storefront', label: PORTAL_LABELS.storefront.full },
      { id: 'transport', label: PORTAL_LABELS.transport.full },
      { id: 'haraj', label: PORTAL_LABELS.haraj.full },
      { id: 'real_estate', label: PORTAL_LABELS.realEstate.full },
      { id: 'healthcare', label: PORTAL_LABELS.healthcare.full },
      { id: 'jobs', label: PORTAL_LABELS.jobs.full },
      { id: 'tracking', label: PORTAL_LABELS.orders.full },
      { id: 'driver', label: PORTAL_LABELS.driver.full },
      { id: 'merchant', label: PORTAL_LABELS.merchant.full },
      { id: 'craftsman', label: PORTAL_LABELS.craftsman.full },
      { id: 'medical', label: PORTAL_LABELS.medical.full },
      { id: 'doctor', label: PORTAL_LABELS.doctor.full },
      { id: 'admin', label: PORTAL_LABELS.admin.full },
    ];
    return candidates.filter((item) => {
      if (item.id === 'merchant' && currentUser?.role === 'craftsman' && !hasBusinessAccess) {
        return false;
      }
      return canUserAccessSection(currentUser, item.id, hasBusinessAccess);
    });
  }, [currentUser, hasBusinessAccess]);

  const roleWorkspaceLabel = useMemo(() => {
    if (!currentUser) return '';
    return currentUser.staffTitle || ROLE_CATALOG[currentUser.role]?.workspaceLabelAr || 'واجهة العميل';
  }, [currentUser]);

  const homeSection = resolveDefaultSectionForUser(currentUser, hasBusinessAccess);

  return (
    <header className="sticky top-0 z-40 bg-[#F7F6F2]/95 dark:bg-[#131920]/95 backdrop-blur-md border-b border-[#E2DFD7] dark:border-slate-800 transition-colors">
      <div className="max-w-[1520px] mx-auto px-3 sm:px-6 h-[52px] md:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
        {/* Zone 1: Sidebar Trigger + Brand Wordmark + Dedicated Role Interface Label */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {onOpenSidebarDrawer && (
            <button
              type="button"
              data-testid="open-sidebar-drawer-btn"
              onClick={onOpenSidebarDrawer}
              title="القائمة الجانبية وتخصيص العرض والشريط السفلي"
              aria-label="فتح القائمة الجانبية وتخصيص العرض"
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-700 text-[#121619] dark:text-slate-100 hover:bg-[#EEECE6] dark:hover:bg-slate-700 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0E7C5B]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectSection(homeSection)}
            className="text-base sm:text-lg font-bold tracking-tight text-[#121619] whitespace-nowrap shrink-0 min-h-[44px] flex items-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
          >
            <img
              src={logoSrc}
              alt={siteContent.siteName}
              className="w-7 h-7 rounded-lg border border-[#E2DFD7] shrink-0 object-cover"
            />
            <span>{siteContent.siteName}</span>
            {roleWorkspaceLabel && (
              <span
                className={`text-xs font-semibold text-[#0E7C5B] border-r border-[#D1CEC5] pr-2 ${
                  visibleNavItems.length > 7 ? 'hidden 2xl:inline' : 'hidden sm:inline'
                }`}
              >
                {roleWorkspaceLabel}
              </span>
            )}
          </button>
        </div>

        {/* Zone 2: Desktop Navigation Links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden lg:flex items-center gap-2.5 xl:gap-3.5 text-xs xl:text-[13px] font-medium min-w-0 overflow-x-auto no-scrollbar"
        >
          {visibleNavItems.map((item) => {
            const isActive =
              activeSection === item.id ||
              (item.id === 'merchant' && activeSection === 'business');
            const handlePrefetch = () => {
              preloadSectionBundle(item.id);
              onPrefetchSection?.(item.id);
            };
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                onMouseEnter={handlePrefetch}
                onFocus={handlePrefetch}
                onTouchStart={handlePrefetch}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                  isActive
                    ? 'text-[#0E7C5B] border-[#0E7C5B] font-semibold'
                    : 'text-[#4B5563] border-transparent hover:text-[#121619] hover:border-[#D1CEC5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Utilities (AI Assistant, Lite Mode, APK, Account) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {onToggleLiteMode && (
            <button
              type="button"
              onClick={onToggleLiteMode}
              aria-pressed={liteMode}
              title="وضع الاستخدام السريع لتقليل استهلاك البيانات"
              aria-label="وضع الاستخدام السريع"
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-2 min-h-[44px] text-xs font-semibold border rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                liteMode
                  ? 'bg-[#FEF3C7] text-[#78350F] border-[#D4A459]'
                  : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#EEECE6]'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">وضع سريع</span>
            </button>
          )}
          {onOpenStoreNotifications && (
            <button
              type="button"
              data-testid="open-notifications-btn"
              onClick={onOpenStoreNotifications}
              title="مركز الإشعارات والتنبيهات المتزامنة"
              aria-label={`مركز الإشعارات${unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} غير مقروء)` : ''}`}
              className="relative p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white border border-[#D1CEC5] text-[#121619] hover:bg-[#EEECE6] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <Bell className="w-4 h-4 text-[#0E7C5B]" />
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
              data-testid="topnav-open-role-guide-btn"
              onClick={() => onOpenRoleGuide('current')}
              title="دليل الاستخدام وخريطة الأقسام (اضغط ?)"
              aria-label="دليل الاستخدام"
              className="inline-flex items-center gap-1 p-2.5 min-h-[44px] min-w-[44px] justify-center rounded-xl bg-white border border-[#D1CEC5] text-[#121619] hover:bg-[#EEECE6] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <HelpCircle className="w-4 h-4 text-[#0E7C5B]" />
              <span className="hidden xl:inline text-xs font-semibold">دليل</span>
            </button>
          )}
          {onToggleEasyMode && (
            <button
              type="button"
              onClick={onToggleEasyMode}
              aria-pressed={easyMode}
              title="الوضع الميسّر لكبار السن وذوي التعليم المحدود"
              aria-label="الوضع الميسّر"
              className={`inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-2 min-h-[42px] sm:min-h-[44px] min-w-[42px] text-[11px] sm:text-xs font-extrabold border rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                easyMode
                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                  : 'bg-[#ECFDF5] text-[#065F46] border-[#0E7C5B]/40 hover:bg-[#D1FAE5]'
              }`}
            >
              <HeartHandshake className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline lg:hidden">{easyMode ? 'ميسّر ✓' : 'ميسّر'}</span>
              <span className="hidden lg:inline">{easyMode ? 'الوضع الميسّر ✓' : 'الوضع الميسّر'}</span>
            </button>
          )}
          {onOpenEnhancements && (
            <button
              type="button"
              onClick={onOpenEnhancements}
              title="مركز التطوير والخدمات الذكية"
              aria-label="مركز الخدمات الذكية"
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 min-h-[44px] text-xs font-bold bg-[#0E7C5B]/10 text-[#0E7C5B] border border-[#0E7C5B]/30 rounded-xl hover:bg-[#0E7C5B]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">خدمات ذكية</span>
            </button>
          )}
          <AndroidApkNavButton isAdmin={currentUser?.role === 'admin' || currentUser?.role === 'staff'} />
          <ApkDownloadButton apkUrl={apkDownloadUrl} compactMobile />
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-2.5 sm:px-4 py-2 min-h-[44px] text-xs sm:text-sm font-semibold text-white bg-[#0E7C5B] rounded-xl hover:bg-[#0B6449] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#121619]"
          >
            {currentUser ? (
              <>
                حسابي
                <span className="hidden sm:inline">{` · ${currentUser.name.split(' ')[0]}`}</span>
              </>
            ) : (
              'دخول'
            )}
          </button>
        </div>
      </div>
    </header>
  );
});

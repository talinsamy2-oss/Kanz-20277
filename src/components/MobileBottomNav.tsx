import React, { useMemo } from 'react';
import {
  Briefcase,
  Building2,
  Compass,
  PackageCheck,
  Shield,
  Store,
  Tag,
  Truck,
  Wrench,
} from 'lucide-react';
import type {
  AppShellModeId,
  BottomNavItemId,
  PlatformUser,
  SiteContentConfig,
} from '../types/platform';
import {
  buildDefaultDisplayPreferences,
  resolveBottomNavVisibility,
  type UserDisplayPreferences,
} from '../utils/displayPreferences';
import { hasPermission } from '../utils/permissions';
import { mergeSiteContent } from '../utils/siteContentEngine';
import { resolvePlatformSurfaceTheme } from '../utils/storefrontLayoutEngine';
import { preloadSectionBundle } from '../utils/sectionLoader';
import { PORTAL_LABELS } from '../utils/arabicTextHelper';
import type { AppSection } from './TopNavbar';

interface MobileBottomNavProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onPrefetchSection?: (section: AppSection) => void;
  currentUser: PlatformUser | null;
  hasBusinessAccess?: boolean;
  siteContent?: SiteContentConfig;
  activeOrdersCount?: number;
  displayPrefs?: UserDisplayPreferences;
  shellMode?: AppShellModeId;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onSelectSection,
  onPrefetchSection,
  currentUser,
  hasBusinessAccess = false,
  siteContent: rawSiteContent,
  activeOrdersCount = 0,
  displayPrefs,
  shellMode,
}) => {
  const siteContent = useMemo(
    () => mergeSiteContent(rawSiteContent),
    [rawSiteContent]
  );
  const surfaceTheme = useMemo(
    () => resolvePlatformSurfaceTheme(siteContent.platformSurfaceTheme),
    [siteContent.platformSurfaceTheme]
  );

  const effectivePrefs = useMemo(
    () => displayPrefs || buildDefaultDisplayPreferences(siteContent),
    [displayPrefs, siteContent]
  );

  const navItems = useMemo(() => {
    const portalTarget: {
      section: AppSection;
      label: string;
      icon: React.ReactNode;
      allowed: boolean;
    } = (() => {
      if (currentUser && hasPermission(currentUser, 'admin_dashboard')) {
        return {
          section: 'admin',
          label: PORTAL_LABELS.admin.short,
          icon: <Shield className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (
        currentUser &&
        hasPermission(currentUser, 'merchant_portal') &&
        currentUser.role !== 'craftsman'
      ) {
        return {
          section: 'merchant',
          label: PORTAL_LABELS.merchant.short,
          icon: <Briefcase className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (
        currentUser &&
        (hasPermission(currentUser, 'craftsman_portal') ||
          currentUser.role === 'craftsman')
      ) {
        return {
          section: 'craftsman',
          label: PORTAL_LABELS.craftsman.short,
          icon: <Wrench className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (currentUser && hasPermission(currentUser, 'driver_portal')) {
        return {
          section: 'driver',
          label: PORTAL_LABELS.driver.short,
          icon: <Compass className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (hasBusinessAccess) {
        return {
          section: 'business',
          label: PORTAL_LABELS.business.short,
          icon: <Briefcase className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      return {
        section: 'storefront',
        label: 'حسابي',
        icon: <Briefcase className="w-4 h-4 shrink-0" />,
        allowed: false,
      };
    })();

    const candidates: {
      id: BottomNavItemId;
      section: AppSection;
      label: string;
      icon: React.ReactNode;
      allowed: boolean;
      badge?: number;
    }[] = [
      {
        id: 'storefront',
        section: 'storefront',
        label: PORTAL_LABELS.storefront.short,
        icon: <Store className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'view_storefront'),
      },
      {
        id: 'haraj',
        section: 'haraj',
        label: PORTAL_LABELS.haraj.short,
        icon: <Tag className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'haraj_market'),
      },
      {
        id: 'real_estate',
        section: 'real_estate',
        label: PORTAL_LABELS.realEstate.short,
        icon: <Building2 className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'real_estate_market'),
      },
      {
        id: 'transport',
        section: 'transport',
        label: PORTAL_LABELS.transport.short,
        icon: <Truck className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'direct_transport'),
      },
      {
        id: 'tracking',
        section: 'tracking',
        label: PORTAL_LABELS.orders.short,
        icon: <PackageCheck className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'track_orders'),
        badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
      },
      {
        id: 'portal',
        section: portalTarget.section,
        label: portalTarget.label,
        icon: portalTarget.icon,
        allowed: portalTarget.allowed,
      },
    ];

    return resolveBottomNavVisibility(candidates, effectivePrefs);
  }, [currentUser, hasBusinessAccess, activeOrdersCount, effectivePrefs]);

  if (!effectivePrefs.bottomNavEnabled || navItems.length === 0) {
    return null;
  }

  const showOnDesktop =
    effectivePrefs.bottomNavDesktopVisible && shellMode !== 'floating_dock';

  return (
    <nav
      data-testid="mobile-bottom-nav"
      aria-label="شريط التنقل السفلي"
      className={`no-print fixed bottom-0 inset-x-0 z-40 border-t px-1.5 py-0.5 pb-[max(0.25rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1 backdrop-blur-md shadow-[0_-4px_16px_rgba(0,0,0,0.06)] ${
        showOnDesktop
          ? 'md:bottom-3 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:rounded-2xl md:border md:px-2.5 md:py-1 md:min-w-[440px] md:max-w-[92vw] md:shadow-lg'
          : 'md:hidden'
      }`}
      style={{
        backgroundColor: surfaceTheme.headerBg,
        borderColor: surfaceTheme.borderColor,
        color: surfaceTheme.textColor,
      }}
    >
      {navItems.map((item) => {
        const isActive = activeSection === item.section;
        const handlePrefetch = () => {
          preloadSectionBundle(item.section);
          onPrefetchSection?.(item.section);
        };
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`bottom-nav-item-${item.id}`}
            onClick={() => {
              onSelectSection(item.section);
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            onMouseEnter={handlePrefetch}
            onFocus={handlePrefetch}
            onTouchStart={handlePrefetch}
            aria-current={isActive ? 'page' : undefined}
            className="relative flex-1 min-w-0 min-h-[46px] px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer"
            style={
              isActive
                ? {
                    backgroundColor: surfaceTheme.accentSoftBg,
                    color: surfaceTheme.accentColor,
                  }
                : {
                    color: surfaceTheme.textMutedColor,
                  }
            }
          >
            <div className="relative flex items-center justify-center">
              {item.icon}
              {item.badge !== undefined && (
                <span
                  className="absolute -top-1.5 -left-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-[11px] leading-none font-bold text-white flex items-center justify-center font-mono-num"
                  style={{ backgroundColor: surfaceTheme.accentColor }}
                >
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-tight truncate ${
                isActive ? 'font-bold' : 'font-semibold'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

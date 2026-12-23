import { lazy, type ComponentType } from 'react';
import type { AppSection } from '../components/TopNavbar';

function isChunkImportFailure(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /ChunkLoadError/i.test(msg)
  );
}

function retryImport<T>(fn: () => Promise<T>, retries = 2, interval = 450): Promise<T> {
  return new Promise((resolve, reject) => {
    fn()
      .then(resolve)
      .catch((error) => {
        const isDynamicImportError = isChunkImportFailure(error);
        if (retries > 0 && isDynamicImportError) {
          setTimeout(() => {
            retryImport(fn, retries - 1, Math.round(interval * 1.5)).then(resolve, reject);
          }, interval);
        } else if (isDynamicImportError && typeof window !== 'undefined') {
          const alreadyReloaded = window.sessionStorage.getItem('kanz_err_chunk_reloaded');
          if (!alreadyReloaded) {
            window.sessionStorage.setItem('kanz_err_chunk_reloaded', '1');
            void import('../hooks/usePWAInstall')
              .then(({ applyAppUpdate }) => applyAppUpdate())
              .catch(() => window.location.reload());
          }
          reject(error);
        } else {
          reject(error);
        }
      });
  });
}

function toDefaultExport<T = ComponentType<any>>(mod: any, namedExportName: string): { default: T } {
  const component = mod?.[namedExportName] || mod?.default || mod;
  return { default: component as T };
}

const importers = {
  easy_mode: () =>
    retryImport(() =>
      import('../components/EasyModeView').then((m) =>
        toDefaultExport(m, 'EasyModeView')
      )
    ),
  storefront: () =>
    retryImport(() =>
      import('../components/StorefrontView').then((m) =>
        toDefaultExport(m, 'StorefrontView')
      )
    ),
  transport: () =>
    retryImport(() =>
      import('../components/DirectTransportView').then((m) =>
        toDefaultExport(m, 'DirectTransportView')
      )
    ),
  haraj: () =>
    retryImport(() =>
      import('../components/HarajMarketplaceView').then((m) =>
        toDefaultExport(m, 'HarajMarketplaceView')
      )
    ),
  real_estate: () =>
    retryImport(() =>
      import('../components/RealEstateView').then((m) =>
        toDefaultExport(m, 'RealEstateView')
      )
    ),
  healthcare: () =>
    retryImport(() =>
      import('../components/HealthcareView').then((m) =>
        toDefaultExport(m, 'HealthcareView')
      )
    ),
  jobs: () =>
    retryImport(() =>
      import('../components/JobsView').then((m) =>
        toDefaultExport(m, 'JobsView')
      )
    ),
  tracking: () =>
    retryImport(() =>
      import('../components/OrderTrackingView').then((m) =>
        toDefaultExport(m, 'OrderTrackingView')
      )
    ),
  driver: () =>
    retryImport(() =>
      import('../components/DriverPortalView').then((m) =>
        toDefaultExport(m, 'DriverPortalView')
      )
    ),
  merchant: () =>
    retryImport(() =>
      import('../components/MerchantPortalView').then((m) =>
        toDefaultExport(m, 'MerchantPortalView')
      )
    ),
  craftsman: () =>
    retryImport(() =>
      import('../components/CraftsmanPortalView').then((m) =>
        toDefaultExport(m, 'CraftsmanPortalView')
      )
    ),
  medical: () =>
    retryImport(() =>
      import('../components/MedicalPortalView').then((m) =>
        toDefaultExport(m, 'MedicalPortalView')
      )
    ),
  doctor: () =>
    retryImport(() =>
      import('../components/DoctorPortalView').then((m) =>
        toDefaultExport(m, 'DoctorPortalView')
      )
    ),
  admin: () =>
    retryImport(() =>
      import('../components/AdminDashboardView').then((m) =>
        toDefaultExport(m, 'AdminDashboardView')
      )
    ),
  business: () =>
    retryImport(() =>
      import('../components/business/WaslaBusinessView').then((m) =>
        toDefaultExport(m, 'WaslaBusinessView')
      )
    ),
  auth_gateway: () =>
    retryImport(() =>
      import('../components/AuthGatewayView').then((m) =>
        toDefaultExport(m, 'AuthGatewayView')
      )
    ),
  pending_approval: () =>
    retryImport(() =>
      import('../components/PendingApprovalView').then((m) =>
        toDefaultExport(m, 'PendingApprovalView')
      )
    ),
  auth_modal: () =>
    retryImport(() =>
      import('../components/AuthOtpModal').then((m) =>
        toDefaultExport(m, 'AuthOtpModal')
      )
    ),
  ai_widget: () =>
    retryImport(() =>
      import('../components/AiAssistantWidget').then((m) =>
        toDefaultExport(m, 'AiAssistantWidget')
      )
    ),
  ai_companion: () =>
    retryImport(() =>
      import('../components/KanzAICompanion').then((m) =>
        toDefaultExport(m, 'KanzAICompanion')
      )
    ),
  store_notifications_modal: () =>
    retryImport(() =>
      import('../components/StoreNotificationPrefsModal').then((m) =>
        toDefaultExport(m, 'StoreNotificationPrefsModal')
      )
    ),
  enhancements_modal: () =>
    retryImport(() =>
      import('../components/PlatformEnhancementsModal').then((m) =>
        toDefaultExport(m, 'PlatformEnhancementsModal')
      )
    ),
  role_guide: () =>
    retryImport(() =>
      import('../components/guide/RoleGuideDrawer').then((m) =>
        toDefaultExport(m, 'RoleGuideDrawer')
      )
    ),
};

export const LazyEasyModeView = lazy<ComponentType<any>>(importers.easy_mode);
export const LazyStorefrontView = lazy<ComponentType<any>>(importers.storefront);
export const LazyDirectTransportView = lazy<ComponentType<any>>(importers.transport);
export const LazyHarajMarketplaceView = lazy<ComponentType<any>>(importers.haraj);
export const LazyRealEstateView = lazy<ComponentType<any>>(importers.real_estate);
export const LazyHealthcareView = lazy<ComponentType<any>>(importers.healthcare);
export const LazyJobsView = lazy<ComponentType<any>>(importers.jobs);
export const LazyOrderTrackingView = lazy<ComponentType<any>>(importers.tracking);
export const LazyDriverPortalView = lazy<ComponentType<any>>(importers.driver);
export const LazyMerchantPortalView = lazy<ComponentType<any>>(importers.merchant);
export const LazyCraftsmanPortalView = lazy<ComponentType<any>>(importers.craftsman);
export const LazyMedicalPortalView = lazy<ComponentType<any>>(importers.medical);
export const LazyDoctorPortalView = lazy<ComponentType<any>>(importers.doctor);
export const LazyAdminDashboardView = lazy<ComponentType<any>>(importers.admin);
export const LazyWaslaBusinessView = lazy<ComponentType<any>>(importers.business);
export const LazyAuthGatewayView = lazy<ComponentType<any>>(importers.auth_gateway);
export const LazyPendingApprovalView = lazy<ComponentType<any>>(importers.pending_approval);
export const LazyAuthOtpModal = lazy<ComponentType<any>>(importers.auth_modal);
export const LazyAiAssistantWidget = lazy<ComponentType<any>>(importers.ai_widget);
export const LazyKanzAICompanion = lazy<ComponentType<any>>(importers.ai_companion);
export const LazyStoreNotificationPrefsModal = lazy<ComponentType<any>>(
  importers.store_notifications_modal
);
export const LazyPlatformEnhancementsModal = lazy<ComponentType<any>>(importers.enhancements_modal);
export const LazyRoleGuideDrawer = lazy<ComponentType<any>>(importers.role_guide);

const prefetchedChunks = new Set<string>();

export function preloadSectionBundle(
  section: AppSection | 'easy_mode' | 'auth_gateway'
): void {
  if (prefetchedChunks.has(section)) return;
  const loader = importers[section as keyof typeof importers];
  if (!loader) return;
  prefetchedChunks.add(section);
  void loader().catch(() => {
    prefetchedChunks.delete(section);
  });
}

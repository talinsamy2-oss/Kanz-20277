import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Package,
  Printer,
  Receipt,
  RefreshCw,
  ScanBarcode,
  Settings,
  ShoppingBag,
  Tag,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  CommissionConfig,
  PlatformCategory,
  PlatformUser,
  StorePermissionKey,
  StoreVendor,
  YemenGovernorate,
} from '../../types/platform';
import {
  STORE_STAFF_ROLE_LABELS,
  computeStoreFinancialSummary,
  computeTrialBalance,
  evaluateOfferEffectiveStatus,
  generateOperationId,
  hasStorePermission,
} from '../../utils/businessEngine';
import { formatYER } from '../../utils/commissionEngine';
import { buildFinancialReportPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { computeUnifiedMerchantAccountingSummary } from '../../utils/merchantStorefrontHelpers';
import { UnifiedAccountingBridge } from '../merchant/UnifiedAccountingBridge';
import type {
  AccessibleBusinessStore,
  BusinessTabId,
  StoreWorkspaceData,
} from './businessTypes';

const LazyDocumentExportModal = lazy(() =>
  import('./DocumentExportModal').then((m) => ({
    default: m.DocumentExportModal,
  }))
);
const LazyPosSalePanel = lazy(() =>
  import('./PosSalePanel').then((m) => ({ default: m.PosSalePanel }))
);
const LazyInventoryPanel = lazy(() =>
  import('./InventoryPanel').then((m) => ({ default: m.InventoryPanel }))
);
const LazyInvoicesPanel = lazy(() =>
  import('./InvoicesPanel').then((m) => ({ default: m.InvoicesPanel }))
);
const LazyContactsPanel = lazy(() =>
  import('./StocktakeAndContactsPanel').then((m) => ({
    default: m.ContactsPanel,
  }))
);
const LazyStocktakePanel = lazy(() =>
  import('./StocktakeAndContactsPanel').then((m) => ({
    default: m.StocktakePanel,
  }))
);
const LazyFinanceReportsPanel = lazy(() =>
  import('./FinanceReportsPanel').then((m) => ({
    default: m.FinanceReportsPanel,
  }))
);
const LazyOffersPanel = lazy(() =>
  import('./OffersPanel').then((m) => ({ default: m.OffersPanel }))
);
const LazyWholesalePanel = lazy(() =>
  import('./WholesalePanel').then((m) => ({ default: m.WholesalePanel }))
);
const LazyStoreManagerControlPanel = lazy(() =>
  import('./StoreManagerControlPanel').then((m) => ({
    default: m.StoreManagerControlPanel,
  }))
);
const LazyVouchersPanel = lazy(() =>
  import('./VouchersPanel').then((m) => ({ default: m.VouchersPanel }))
);

const BusinessPanelFallback: React.FC = () => (
  <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-sm text-[#5C666E]">
    جاري تحميل القسم...
  </div>
);

interface QueuedBusinessOp {
  id: string;
  storeId: string;
  kind: 'pos_sale' | 'invoice' | 'stock_movement' | 'expense';
  endpoint: string;
  payload: Record<string, unknown>;
  label: string;
  createdAt: string;
  status: 'pending' | 'conflict';
  errorMessage?: string;
}

const OFFLINE_QUEUE_KEY = 'wasla_business_offline_ops_v1';

function readQueuedOps(): QueuedBusinessOp[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedBusinessOp[]) : [];
  } catch {
    return [];
  }
}

function writeQueuedOps(ops: QueuedBusinessOp[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore storage quota errors
  }
}

interface WaslaBusinessViewProps {
  currentUser: PlatformUser;
  authHeaders: (extra?: HeadersInit) => Headers;
  categories: PlatformCategory[];
  stores: StoreVendor[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  initialTab?: BusinessTabId;
  preferredStoreId?: string;
  embedded?: boolean;
  onOpenMerchantStorefront?: () => void;
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }) => Promise<PlatformCategory | void | undefined>;
  onRefreshPlatformState: () => Promise<void>;
  onInspectOrder: (orderId: string) => void;
}

export const WaslaBusinessView: React.FC<WaslaBusinessViewProps> = ({
  currentUser,
  authHeaders,
  categories,
  stores,
  governorates,
  config,
  initialTab,
  preferredStoreId,
  embedded = false,
  onOpenMerchantStorefront,
  onCreateCategory,
  onRefreshPlatformState,
  onInspectOrder,
}) => {
  const [accessibleStores, setAccessibleStores] = useState<
    AccessibleBusinessStore[]
  >([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    preferredStoreId || ''
  );
  const [workspace, setWorkspace] = useState<StoreWorkspaceData | null>(null);
  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<BusinessTabId>(
    initialTab || 'overview'
  );
  const [invoiceComposePreset, setInvoiceComposePreset] = useState<
    'sale' | 'purchase' | null
  >(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedOps, setQueuedOps] = useState<QueuedBusinessOp[]>(() =>
    readQueuedOps()
  );
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [successToast, setSuccessToast] = useState('');
  const [errorToast, setErrorToast] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  const apiRequest = useCallback(
    async <T = unknown,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = authHeaders(options.headers);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...options,
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        let msg = 'تعذر إتمام الطلب مع الخادم.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) msg = data.error;
        } catch {
          // keep default message
        }
        throw new Error(msg);
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return (await res.json()) as T;
      }
      return (await res.text()) as unknown as T;
    },
    [authHeaders]
  );

  const loadAccessibleStores = useCallback(async () => {
    setLoadingStores(true);
    setLoadError('');
    try {
      const data = await apiRequest<{ stores: AccessibleBusinessStore[] }>(
        '/api/business/my-stores'
      );
      const list = data.stores || [];
      setAccessibleStores(list);
      setSelectedStoreId((prev) => {
        if (preferredStoreId && list.some((s) => s.store.id === preferredStoreId)) {
          return preferredStoreId;
        }
        return prev && list.some((s) => s.store.id === prev)
          ? prev
          : list[0]?.store.id || '';
      });
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'تعذر تحميل المتاجر المصرح بها.'
      );
    } finally {
      setLoadingStores(false);
    }
  }, [apiRequest, preferredStoreId]);

  const loadWorkspace = useCallback(
    async (storeId: string) => {
      if (!storeId) return;
      setLoadingWorkspace(true);
      setLoadError('');
      try {
        const raw = await apiRequest<
          StoreWorkspaceData & { members?: StoreWorkspaceData['storeMembers'] }
        >(`/api/business/${encodeURIComponent(storeId)}/workspace`);
        setWorkspace({
          ...raw,
          permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
          products: Array.isArray(raw.products) ? raw.products : [],
          stockMovements: Array.isArray(raw.stockMovements) ? raw.stockMovements : [],
          contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
          invoices: Array.isArray(raw.invoices) ? raw.invoices : [],
          stocktakes: Array.isArray(raw.stocktakes) ? raw.stocktakes : [],
          accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
          accountEntries: Array.isArray(raw.accountEntries) ? raw.accountEntries : [],
          expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
          offers: Array.isArray(raw.offers) ? raw.offers : [],
          wholesaleListings: Array.isArray(raw.wholesaleListings)
            ? raw.wholesaleListings
            : [],
          wholesaleOrders: Array.isArray(raw.wholesaleOrders) ? raw.wholesaleOrders : [],
          wholesaleMessages: Array.isArray(raw.wholesaleMessages)
            ? raw.wholesaleMessages
            : [],
          storeMembers: Array.isArray(raw.storeMembers)
            ? raw.storeMembers
            : Array.isArray(raw.members)
            ? raw.members
            : [],
          auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
          platformOrders: Array.isArray(raw.platformOrders) ? raw.platformOrders : [],
        });
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'تعذر تحميل مساحة عمل المتجر.'
        );
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [apiRequest]
  );

  useEffect(() => {
    void loadAccessibleStores();
  }, [loadAccessibleStores]);

  useEffect(() => {
    if (
      preferredStoreId &&
      accessibleStores.some((s) => s.store.id === preferredStoreId) &&
      selectedStoreId !== preferredStoreId
    ) {
      setSelectedStoreId(preferredStoreId);
    }
  }, [preferredStoreId, accessibleStores, selectedStoreId]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (selectedStoreId) {
      void loadWorkspace(selectedStoreId);
    }
  }, [selectedStoreId, loadWorkspace]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshAll = useCallback(async () => {
    if (selectedStoreId) {
      await Promise.all([
        loadWorkspace(selectedStoreId),
        onRefreshPlatformState(),
      ]);
    } else {
      await onRefreshPlatformState();
    }
  }, [selectedStoreId, loadWorkspace, onRefreshPlatformState]);

  const handleQueueOffline = useCallback(
    (
      storeId: string,
      kind: QueuedBusinessOp['kind'],
      endpoint: string,
      payload: Record<string, unknown>,
      label: string
    ) => {
      const nextOp: QueuedBusinessOp = {
        id: String(payload.operationId || generateOperationId('offline')),
        storeId,
        kind,
        endpoint,
        payload,
        label,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };
      setQueuedOps((prev) => {
        const updated = [...prev, nextOp];
        writeQueuedOps(updated);
        return updated;
      });
    },
    []
  );

  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline || syncingQueue || queuedOps.length === 0) return;
    setSyncingQueue(true);
    let syncedCount = 0;
    const remaining: QueuedBusinessOp[] = [];

    for (const op of queuedOps) {
      try {
        await apiRequest(op.endpoint, {
          method: 'POST',
          body: JSON.stringify(op.payload),
        });
        syncedCount += 1;
      } catch (err) {
        remaining.push({
          ...op,
          status: 'conflict',
          errorMessage:
            err instanceof Error ? err.message : 'فشلت مزامنة العملية.',
        });
      }
    }

    setQueuedOps(remaining);
    writeQueuedOps(remaining);
    setSyncingQueue(false);

    if (syncedCount > 0) {
      setSuccessToast(`تمت مزامنة ${syncedCount} عملية معلّقة مع الخادم بنجاح.`);
      await refreshAll();
    }
    if (remaining.length > 0) {
      setErrorToast(
        `يوجد ${remaining.length} عملية لم تكتمل بسبب تعارض مخزون أو صلاحية؛ راجع تفاصيلها أدناه.`
      );
    }
  }, [isOnline, syncingQueue, queuedOps, apiRequest, refreshAll]);

  useEffect(() => {
    if (isOnline && queuedOps.some((q) => q.status === 'pending')) {
      void syncOfflineQueue();
    }
  }, [isOnline, queuedOps, syncOfflineQueue]);

  const handleExportContactsCsv = useCallback(async () => {
    if (!workspace) return;
    const res = await fetch(
      `/api/business/${encodeURIComponent(workspace.store.id)}/contacts/export`,
      {
        credentials: 'include',
        headers: authHeaders(),
      }
    );
    if (!res.ok) {
      throw new Error('تعذر تصدير سجل العملاء والموردين.');
    }
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contacts-${workspace.store.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [workspace, authHeaders]);

  const memberAccess = useMemo(() => {
    if (!workspace) return null;
    return {
      storeRole:
        workspace.storeRole === 'platform_admin'
          ? ('owner' as const)
          : workspace.storeRole,
      permissions: workspace.permissions,
      active: true,
    };
  }, [workspace]);

  const canPerm = useCallback(
    (perm: StorePermissionKey) =>
      memberAccess ? hasStorePermission(memberAccess, perm) : false,
    [memberAccess]
  );

  const visibleTabs = useMemo(() => {
    if (!memberAccess) return [];
    const tabs: {
      id: BusinessTabId;
      label: string;
      icon: React.ReactNode;
      allowed: boolean;
    }[] = [
      {
        id: 'overview',
        label: 'ملخص المتجر',
        icon: <LayoutDashboard className="w-4 h-4" />,
        allowed: true,
      },
      {
        id: 'pos',
        label: 'بيع بالباركود',
        icon: <ScanBarcode className="w-4 h-4" />,
        allowed: canPerm('pos_sale'),
      },
      {
        id: 'inventory',
        label: 'المنتجات والمخزون',
        icon: <Package className="w-4 h-4" />,
        allowed: canPerm('manage_inventory') || canPerm('adjust_stock'),
      },
      {
        id: 'invoices',
        label: 'فواتير البيع والشراء',
        icon: <FileText className="w-4 h-4" />,
        allowed:
          canPerm('manage_sales_invoices') ||
          canPerm('manage_purchase_invoices') ||
          canPerm('return_credit_note'),
      },
      {
        id: 'stocktake',
        label: 'جرد المخزون',
        icon: <ClipboardCheck className="w-4 h-4" />,
        allowed: canPerm('manage_stocktake'),
      },
      {
        id: 'contacts',
        label: 'العملاء والموردون',
        icon: <Users className="w-4 h-4" />,
        allowed: canPerm('manage_contacts'),
      },
      {
        id: 'finance',
        label: 'الماليات والتقارير',
        icon: <BarChart3 className="w-4 h-4" />,
        allowed: canPerm('view_financial_reports') || canPerm('manage_expenses'),
      },
      {
        id: 'vouchers',
        label: 'سندات سحب وتوريد',
        icon: <Receipt className="w-4 h-4" />,
        allowed: canPerm('manage_store_accounting') || canPerm('manage_expenses'),
      },
      {
        id: 'offers',
        label: 'العروض والمتجر العام',
        icon: <Tag className="w-4 h-4" />,
        allowed: canPerm('manage_offers'),
      },
      {
        id: 'wholesale',
        label: 'كنز جملة',
        icon: <Building2 className="w-4 h-4" />,
        allowed: canPerm('manage_wholesale'),
      },
      {
        id: 'manager',
        label: 'لوحة تحكم مدير المتجر',
        icon: <Settings className="w-4 h-4" />,
        allowed:
          canPerm('manage_store_settings') ||
          canPerm('manage_store_staff') ||
          canPerm('manage_store_accounting') ||
          canPerm('manage_store_categories'),
      },
    ];
    return tabs.filter((t) => t.allowed);
  }, [memberAccess, canPerm]);

  const overviewStats = useMemo(() => {
    if (!workspace) return null;
    const directSales = workspace.invoices
      .filter((i) => i.invoiceType === 'sale' && i.status !== 'cancelled')
      .reduce((sum, i) => sum + i.grandTotal, 0);
    const platformSalesNet = workspace.platformOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.financials.merchantNetPayout, 0);
    const activePlatformOrders = workspace.platformOrders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    );
    const lowStockProducts = workspace.products.filter(
      (p) =>
        !p.isService &&
        p.trackInventory !== false &&
        Math.round(p.stockQty ?? 0) <= Math.round(p.minStock ?? 5)
    );
    const dueInvoices = workspace.invoices.filter(
      (i) =>
        (i.invoiceType === 'sale' || i.invoiceType === 'purchase') &&
        (i.status === 'credit' || i.status === 'partial') &&
        i.dueAmount > 0
    );
    const dueAmountTotal = dueInvoices.reduce((s, i) => s + i.dueAmount, 0);
    const activeOffers = workspace.offers.filter((o) => {
      const p = workspace.products.find((pr) => pr.id === o.productId);
      return evaluateOfferEffectiveStatus(o, p) === 'active';
    });

    const financialSummary = computeStoreFinancialSummary({
      store: workspace.store,
      invoices: workspace.invoices,
      expenses: workspace.expenses,
      platformOrders: workspace.platformOrders,
      products: workspace.products,
      contacts: workspace.contacts,
    });
    const trialBalance = computeTrialBalance(
      workspace.accounts,
      workspace.accountEntries
    );
    const unifiedAccounting = computeUnifiedMerchantAccountingSummary({
      store: workspace.store,
      products: workspace.products,
      orders: workspace.platformOrders,
      ownerWalletBalance: currentUser.walletBalance,
      storeFinancialSummary: financialSummary,
      trialBalance: trialBalance
        ? {
            totalDebit: trialBalance.totalDebits,
            totalCredit: trialBalance.totalCredits,
            isBalanced: trialBalance.isBalanced,
          }
        : null,
    });

    return {
      directSales,
      platformSalesNet,
      activePlatformOrdersCount: activePlatformOrders.length,
      totalPlatformOrdersCount: workspace.platformOrders.length,
      lowStockProducts,
      dueInvoices,
      dueAmountTotal,
      activeOffersCount: activeOffers.length,
      unifiedAccounting,
    };
  }, [workspace, currentUser.walletBalance]);

  const showToastSuccess = useCallback((msg: string) => {
    setErrorToast('');
    setSuccessToast(msg);
  }, []);

  const showToastError = useCallback((msg: string) => {
    setSuccessToast('');
    setErrorToast(msg);
  }, []);

  const storePendingOps = useMemo(
    () => queuedOps.filter((o) => !selectedStoreId || o.storeId === selectedStoreId),
    [queuedOps, selectedStoreId]
  );

  if (loadingStores) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#E2DFD7] rounded-xl text-sm text-[#4B5563]">
          <RefreshCw className="w-4 h-4 animate-spin text-[#0E7C5B]" />
          <span>جاري تحميل وحدة كنز أعمال...</span>
        </div>
      </div>
    );
  }

  if (accessibleStores.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 sm:p-8 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-[#0E7C5B] mx-auto" />
          <h1 className="text-lg font-bold text-[#121619]">
            لا يوجد متجر مرتبط بحسابك في «كنز أعمال»
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
            يتاح الدخول إلى كنز أعمال لمالكي المتاجر أو الموظفين المضافين
            من قِبل مدير المتجر. إذا كنت موظفاً، اطلب من مالك المتجر إضافتك من
            «لوحة تحكم مدير المتجر ← الموظفون والصلاحيات».
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'max-w-[1320px] mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5'
      }
    >
      {/* Header Strip (full dark banner in standalone mode, compact toolbar when embedded inside MerchantPortalView) */}
      {!embedded ? (
        <header className="bg-[#1C1917] text-white rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#342F2A]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4AF5A] font-semibold">
              <Briefcase className="w-4 h-4" />
              <span>كنز أعمال · النظام المحاسبي وإدارة المتجر المتكامل</span>
              {workspace && (
                <span className="px-2 py-0.5 bg-white/10 text-white rounded-md">
                  {workspace.storeRole === 'platform_admin'
                    ? 'صلاحية مدير المنصة'
                    : STORE_STAFF_ROLE_LABELS[workspace.storeRole]}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              {workspace?.store.name || 'متجرك في كنز أعمال'}
            </h1>
            <p className="text-xs text-[#D6CEC2]">
              {workspace?.store.governorate} · {workspace?.store.district} ·
              مخزون موحد مع المتجر العام وطلبات الجملة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenMerchantStorefront && (
              <button
                type="button"
                onClick={onOpenMerchantStorefront}
                className="min-h-[44px] px-4 py-2 bg-[#C8A24D] hover:bg-[#B89038] text-[#171614] rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>واجهة متجر التاجر</span>
              </button>
            )}

            {accessibleStores.length > 1 && (
              <div className="min-w-[200px]">
                <label htmlFor="wb-store-select" className="sr-only">
                  اختر المتجر النشط
                </label>
                <select
                  id="wb-store-select"
                  value={selectedStoreId}
                  onChange={(e) => {
                    setSelectedStoreId(e.target.value);
                    setActiveTab('overview');
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-[#2A2622] text-white border border-white/20 rounded-xl"
                >
                  {accessibleStores.map((entry) => (
                    <option key={entry.store.id} value={entry.store.id}>
                      {entry.store.name} ({entry.store.governorate})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl text-xs font-semibold ${
                isOnline
                  ? 'bg-[#0E7C5B]/25 text-[#A7F3D0] border border-[#0E7C5B]/50'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
              }`}
            >
              {isOnline ? (
                <Wifi className="w-4 h-4" />
              ) : (
                <WifiOff className="w-4 h-4" />
              )}
              <span>{isOnline ? 'متصل بالخادم' : 'وضع عدم الاتصال'}</span>
            </span>

            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loadingWorkspace}
              className="min-h-[44px] px-3.5 py-2 bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingWorkspace ? 'animate-spin' : ''}`}
              />
              <span>تحديث</span>
            </button>
          </div>
        </header>
      ) : (
        <div className="bg-[#FAF6EE] border border-[#E5DEC9] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Briefcase className="w-4 h-4 text-[#0E7C5B]" />
            <span>نظام كنز أعمال المحاسبي ونقاط البيع — {workspace?.store.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                isOnline
                  ? 'bg-[#E6F4EF] text-[#065F46]'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'مزامنة مباشرة' : 'عمل محلي'}</span>
            </span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loadingWorkspace}
              className="min-h-[36px] px-3 bg-white hover:bg-[#F3ECE1] border border-[#D8CDB8] rounded-xl text-xs font-bold text-[#1C1917] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`}
              />
              <span>مزامنة الأرصدة</span>
            </button>
          </div>
        </div>
      )}

      {/* Offline / Pending Sync Queue Banner */}
      {storePendingOps.length > 0 && (
        <div
          role="status"
          className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-950 font-bold text-xs sm:text-sm">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                بانتظار المزامنة ({storePendingOps.length}) — سيتم إرسالها تلقائياً
                فور عودة الاتصال
              </span>
            </div>
            <button
              type="button"
              disabled={!isOnline || syncingQueue}
              onClick={() => void syncOfflineQueue()}
              className="min-h-[40px] px-4 py-1.5 bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {syncingQueue ? 'جاري المزامنة...' : 'مزامنة الآن'}
            </button>
          </div>
          <div className="space-y-1.5">
            {storePendingOps.map((op) => (
              <div
                key={op.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs"
              >
                <div>
                  <span className="font-semibold text-[#121619]">{op.label}</span>
                  {op.errorMessage && (
                    <div className="text-[#B91C1C] mt-0.5">{op.errorMessage}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = queuedOps.filter((item) => item.id !== op.id);
                    setQueuedOps(next);
                    writeQueuedOps(next);
                  }}
                  aria-label="إزالة العملية المعلقة"
                  className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feedback Alerts */}
      {loadError && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError('')}
            aria-label="إغلاق"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorToast && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2"
        >
          <span>{errorToast}</span>
          <button
            type="button"
            onClick={() => setErrorToast('')}
            aria-label="إغلاق"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successToast && (
        <div
          role="status"
          className="p-3.5 bg-[#E6F4EF] border border-[#A7F3D0] text-[#065F46] rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessToast('')}
            aria-label="إغلاق"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      {workspace && visibleTabs.length > 0 && (
        <nav
          aria-label="أقسام كنز أعمال"
          className="bg-white border border-[#E2DFD7] rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto lg:flex-wrap no-scrollbar"
        >
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== 'invoices') setInvoiceComposePreset(null);
                  setActiveTab(tab.id);
                }}
                className={`min-h-[40px] px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0E7C5B] text-white'
                    : 'text-[#4B5563] hover:bg-[#F7F6F2] hover:text-[#121619]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Tab Content */}
      {workspace && activeTab === 'overview' && overviewStats && (
        <div className="space-y-5">
          {/* Unified Accounting Bridge connecting Storefront & Kanz Business Ledger */}
          <UnifiedAccountingBridge
            storeName={workspace.store.name}
            summary={overviewStats.unifiedAccounting}
            formatPrice={formatYER}
            onJumpToBusinessTab={(tab, preset) => {
              if (tab === 'invoices' && preset) {
                setInvoiceComposePreset(preset);
              }
              setActiveTab(tab);
            }}
          />

          {/* 5 Mandatory Quick Actions + Manager Panel Shortcut */}
          <section
            aria-label="الإجراءات السريعة"
            className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-sm sm:text-base font-bold text-[#121619]">
              إجراءات سريعة
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {canPerm('pos_sale') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className="min-h-[54px] p-3 bg-[#0E7C5B] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0B6449] cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 shrink-0" />
                  <span>بيع بالباركود</span>
                </button>
              )}
              {canPerm('manage_sales_invoices') && (
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceComposePreset('sale');
                    setActiveTab('invoices');
                  }}
                  className="min-h-[54px] p-3 bg-[#121619] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#272D33] cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4 shrink-0" />
                  <span>فاتورة بيع</span>
                </button>
              )}
              {canPerm('manage_purchase_invoices') && (
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceComposePreset('purchase');
                    setActiveTab('invoices');
                  }}
                  className="min-h-[54px] p-3 bg-[#F7F6F2] text-[#121619] border border-[#D1CEC5] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:border-[#0E7C5B] cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                  <span>فاتورة شراء</span>
                </button>
              )}
              {canPerm('manage_stocktake') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('stocktake')}
                  className="min-h-[54px] p-3 bg-[#F7F6F2] text-[#121619] border border-[#D1CEC5] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:border-[#0E7C5B] cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                  <span>جرد المخزون</span>
                </button>
              )}
              {canPerm('manage_offers') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('offers')}
                  className="min-h-[54px] p-3 bg-[#F7F6F2] text-[#121619] border border-[#D1CEC5] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:border-[#0E7C5B] cursor-pointer"
                >
                  <Tag className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                  <span>إضافة عرض</span>
                </button>
              )}
              {(canPerm('manage_store_settings') ||
                canPerm('manage_store_staff') ||
                canPerm('manage_store_accounting')) && (
                <button
                  type="button"
                  onClick={() => setActiveTab('manager')}
                  className="min-h-[54px] p-3 bg-[#FAF9F6] text-[#121619] border border-[#D4A459] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#FEF3C7]/40 cursor-pointer"
                >
                  <Settings className="w-4 h-4 shrink-0 text-[#B4741E]" />
                  <span>لوحة مدير المتجر</span>
                </button>
              )}
              {canPerm('view_financial_reports') && (
                <button
                  type="button"
                  onClick={() => {
                    const summary = computeStoreFinancialSummary({
                      store: workspace.store,
                      invoices: workspace.invoices,
                      expenses: workspace.expenses,
                      platformOrders: workspace.platformOrders,
                      products: workspace.products,
                      contacts: workspace.contacts,
                    });
                    setExportSpec(
                      buildFinancialReportPdfSpec(
                        workspace.store,
                        summary,
                        '',
                        '',
                        workspace.expenses,
                        workspace.products
                      )
                    );
                  }}
                  className="min-h-[54px] p-3 bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#D1FAE5] cursor-pointer col-span-2 sm:col-span-3 lg:col-span-6"
                >
                  <Printer className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                  <span>طباعة أو تصدير التقرير المالي للمتجر PDF وإرساله للواتساب</span>
                </button>
              )}
            </div>
          </section>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4">
              <div className="text-xs text-[#4B5563]">المبيعات المباشرة (POS/فواتير)</div>
              <div className="text-lg sm:text-xl font-bold text-[#0E7C5B] font-mono-num mt-1">
                {formatYER(overviewStats.directSales)}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
                + صافي المنصة: {formatYER(overviewStats.platformSalesNet)}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4">
              <div className="text-xs text-[#4B5563]">طلبات المنصة الجارية</div>
              <div className="text-lg sm:text-xl font-bold text-[#121619] font-mono-num mt-1">
                {overviewStats.activePlatformOrdersCount}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
                إجمالي الطلبات: {overviewStats.totalPlatformOrdersCount}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4">
              <div className="text-xs text-[#4B5563]">أصناف منخفضة المخزون</div>
              <div
                className={`text-lg sm:text-xl font-bold font-mono-num mt-1 ${
                  overviewStats.lowStockProducts.length > 0
                    ? 'text-[#B91C1C]'
                    : 'text-[#0E7C5B]'
                }`}
              >
                {overviewStats.lowStockProducts.length}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">
                من أصل {workspace.products.length} صنف
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4">
              <div className="text-xs text-[#4B5563]">فواتير مستحقة / آجلة</div>
              <div className="text-lg sm:text-xl font-bold text-[#B4741E] font-mono-num mt-1">
                {overviewStats.dueInvoices.length}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
                المتبقي: {formatYER(overviewStats.dueAmountTotal)}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 col-span-2 lg:col-span-1">
              <div className="text-xs text-[#4B5563]">العروض النشطة حالياً</div>
              <div className="text-lg sm:text-xl font-bold text-[#0E7C5B] font-mono-num mt-1">
                {overviewStats.activeOffersCount}
              </div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">
                من أصل {workspace.offers.length} عرض مسجل
              </div>
            </div>
          </div>

          {/* Actionable Alerts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#B4741E]" />
                  <span>تنبيهات انخفاض المخزون</span>
                </h3>
                {canPerm('manage_inventory') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('inventory')}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    عرض المخزون
                  </button>
                )}
              </div>
              {overviewStats.lowStockProducts.length === 0 ? (
                <p className="text-xs text-[#4B5563] py-4 text-center">
                  جميع الأصناف ضمن الحد الآمن للمخزون.
                </p>
              ) : (
                <div className="divide-y divide-[#E2DFD7]">
                  {overviewStats.lowStockProducts.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[#121619] truncate">
                        {p.title}
                      </span>
                      <span className="font-mono-num font-bold text-[#B91C1C] shrink-0">
                        المتاح: {Math.round(p.stockQty ?? 0)} {p.baseUnit || p.unitLabel}{' '}
                        (الحد: {p.minStock ?? 5})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0E7C5B]" />
                  <span>أحدث الفواتير المستحقة / الآجلة</span>
                </h3>
                {(canPerm('manage_sales_invoices') ||
                  canPerm('manage_purchase_invoices')) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('invoices')}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    إدارة الفواتير
                  </button>
                )}
              </div>
              {overviewStats.dueInvoices.length === 0 ? (
                <p className="text-xs text-[#4B5563] py-4 text-center">
                  لا توجد فواتير آجلة أو متبقية حالياً.
                </p>
              ) : (
                <div className="divide-y divide-[#E2DFD7]">
                  {overviewStats.dueInvoices.slice(0, 5).map((inv) => (
                    <div
                      key={inv.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono-num font-bold text-[#121619]">
                          {inv.invoiceNumber}
                        </span>
                        <span className="text-[#4B5563] mr-2">
                          {inv.contactName || 'عميل / مورد'}
                        </span>
                      </div>
                      <span className="font-mono-num font-bold text-[#B4741E]">
                        متبقي: {formatYER(inv.dueAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {workspace && activeTab === 'pos' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyPosSalePanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'inventory' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyInventoryPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onCreateCategory={onCreateCategory}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'invoices' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyInvoicesPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            initialComposeType={invoiceComposePreset}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'stocktake' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyStocktakePanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'contacts' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyContactsPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onExportCsv={handleExportContactsCsv}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'finance' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyFinanceReportsPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'vouchers' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyVouchersPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'offers' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyOffersPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'wholesale' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyWholesalePanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            allStores={stores}
            platformConfig={config}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onInspectPlatformOrder={onInspectOrder}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {workspace && activeTab === 'manager' && (
        <Suspense fallback={<BusinessPanelFallback />}>
          <LazyStoreManagerControlPanel
            workspace={workspace}
            currentUser={currentUser}
            categories={categories}
            governorates={governorates}
            isOnline={isOnline}
            onRefresh={refreshAll}
            onApiRequest={apiRequest}
            onCreateCategory={onCreateCategory}
            onQueueOffline={handleQueueOffline}
            onSuccessToast={showToastSuccess}
            onErrorToast={showToastError}
          />
        </Suspense>
      )}

      {exportSpec && (
        <Suspense fallback={null}>
          <LazyDocumentExportModal
            spec={exportSpec}
            onClose={() => setExportSpec(null)}
          />
        </Suspense>
      )}
    </div>
  );
};

import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Store,
  CheckCircle2,
  Wallet,
  Settings,
  X,
  ShieldCheck,
  Briefcase,
  FileText,
  MessageCircle,
  PackageCheck,
  Bike,
  Clock,
  Boxes,
  BarChart3,
  ChevronDown,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  buildDuplicateProductDraft,
  normalizeProductVariants,
} from '../utils/productVariants';
import type {
  BarcodeCatalogItem,
  BusinessOffer,
  CommissionConfig,
  OrderStatus,
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  ProductVariant,
  StockMovementType,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreBusinessType,
  StoreDisplayLayoutId,
  StoreDisplayThemeId,
  StoreMember,
  StoreVendor,
  SupportedCurrencyCode,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import { userHasPermission } from '../utils/roleArchitecture';
import { resolveStoreType } from '../utils/storeThemeEngine';
import {
  WALLET_LABELS,
  formatYER,
  isStorePickupOrder,
} from '../utils/commissionEngine';
import {
  CURRENCY_META,
  DEFAULT_CURRENCY_CONFIG,
  formatCurrencyAmount,
  sanitizeCurrencyConfig,
} from '../utils/currencyEngine';
import {
  getMainCategories,
  getSubCategories,
} from '../utils/categoryEngine';
import {
  getTransactionsForUser,
} from '../utils/accountingEngine';
import { merchantCatalogAiLib } from '../lib/ai';
import { normalizeBarcode } from '../utils/catalogBarcode';
import {
  buildMerchantSalesReportPdfSpec,
  buildWalletStatementPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import {
  computeUnifiedMerchantAccountingSummary,
  moveProductInList,
  shouldShowMerchantLifecycleStrip,
  sortStorefrontProducts,
} from '../utils/merchantStorefrontHelpers';
import { KanzGoldEmblem } from './storefront/KanzLuxuryChrome';
import { BarcodeCameraModal } from './BarcodeCameraModal';
import { DocumentExportModal } from './business/DocumentExportModal';
import type { BusinessTabId } from './business/businessTypes';
import { AssortmentMediaControls } from './media/AssortmentMediaControls';
import { WhatsAppGroupSyncModal } from './media/WhatsAppGroupSyncModal';
import {
  RestaurantOrderStationModal,
  getDepartmentIcon,
  resolveStoreOrderPlan,
  type StationStageKey,
} from './merchant/RestaurantOrderStationModal';
import { MerchantInventoryStorageTab } from './merchant/MerchantInventoryStorageTab';
import { MerchantLuxuryCatalogView } from './merchant/MerchantLuxuryCatalogView';
import { MerchantProductEditorModal } from './merchant/MerchantProductEditorModal';
import { UnifiedAccountingBridge } from './merchant/UnifiedAccountingBridge';
import { ComprehensiveSalesReportPanel } from './business/ComprehensiveSalesReportPanel';

const LazyEmbeddedBusinessView = lazy(() =>
  import('./business/WaslaBusinessView').then((m) => ({
    default: m.WaslaBusinessView,
  }))
);

interface MerchantPortalViewProps {
  categories?: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  businessOffers?: BusinessOffer[];
  barcodeCatalog: BarcodeCatalogItem[];
  orders: PlatformOrder[];
  users: PlatformUser[];
  transactions?: WalletTransaction[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  authHeaders?: (extra?: HeadersInit) => Headers;
  storageRequests?: StorageRequest[];
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  onCreateStorageRequest?: (
    storeId: string,
    payload: {
      productId: string;
      requestType: StorageRequestType;
      requestedQty: number;
      warehouseZone?: string;
      assignedToUserId?: string;
      assignedToName?: string;
      priority?: StorageRequestPriority;
      notes?: string;
    }
  ) => Promise<StorageRequest>;
  onUpdateStorageRequest?: (
    storeId: string,
    requestId: string,
    payload: {
      status?: StorageRequestStatus;
      assignedToUserId?: string;
      assignedToName?: string;
      warehouseZone?: string;
      priority?: StorageRequestPriority;
      approvedQty?: number;
      notes?: string;
    }
  ) => Promise<StorageRequest>;
  onAdjustProductStock?: (
    storeId: string,
    payload: {
      productId: string;
      mode: 'add' | 'deduct' | 'set';
      qty: number;
      minStock?: number;
      movementType?: StockMovementType;
      reason?: string;
    }
  ) => Promise<ProductItem>;
  onAddProduct: (payload: {
    storeId: string;
    barcode?: string;
    title: string;
    description: string;
    price: number;
    unitLabel: string;
    stockQty?: number;
    minStock?: number;
    category?: string;
    subCategory?: string;
    categoryId?: string;
    subCategoryId?: string;
    image?: string;
    videoUrl?: string;
    variants?: ProductVariant[];
    isFeatured?: boolean;
    isService: boolean;
  }) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    payload: Partial<ProductItem>
  ) => Promise<void>;
  onReorderProducts?: (
    storeId: string,
    orderedProductIds: string[],
    featuredProductId?: string
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onCreateStore?: (payload: Partial<StoreVendor>) => Promise<StoreVendor | undefined>;
  onUpdateStore: (
    storeId: string,
    payload: Partial<StoreVendor>
  ) => Promise<void>;
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }) => Promise<PlatformCategory | void | undefined>;
  onUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => Promise<void>;
  onWithdrawPayout: (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string
  ) => Promise<void>;
  onRefreshState?: () => Promise<void>;
  onOpenBusinessPortal?: () => void;
  onInspectOrder?: (orderId: string) => void;
  initialTab?: 'catalog' | 'inventory_storage' | 'reports' | 'accounting';
  initialBusinessTab?: BusinessTabId;
  storeMemberships?: StoreMember[];
  hasBusinessAccess?: boolean;
}

export const MerchantPortalView: React.FC<MerchantPortalViewProps> = ({
  categories = [],
  stores,
  products,
  businessOffers = [],
  barcodeCatalog,
  orders,
  users,
  transactions = [],
  governorates,
  config,
  currentUser,
  authHeaders,
  storageRequests = [],
  activeCurrency = 'YER',
  onChangeCurrency,
  onCreateStorageRequest,
  onUpdateStorageRequest,
  onAdjustProductStock,
  onAddProduct,
  onUpdateProduct,
  onReorderProducts,
  onDeleteProduct,
  onUpdateStore,
  onCreateCategory,
  onUpdateOrderStatus,
  onWithdrawPayout,
  onRefreshState,
  onInspectOrder,
  initialTab,
  initialBusinessTab,
  storeMemberships = [],
  hasBusinessAccess = false,
}) => {
  const isPlatformAdminOrStaff =
    currentUser?.role === 'admin' || currentUser?.role === 'staff';

  const canManageCatalog = Boolean(
    currentUser &&
      (userHasPermission(currentUser, 'merchant_portal') ||
        isPlatformAdminOrStaff)
  );

  const memberStoreIdSet = useMemo(
    () =>
      new Set(
        storeMemberships
          .filter((m) => m.active !== false)
          .map((m) => m.storeId)
      ),
    [storeMemberships]
  );

  const accessibleStores = useMemo(() => {
    if (isPlatformAdminOrStaff) {
      return stores;
    }
    return stores.filter(
      (s) => s.ownerId === currentUser?.id || memberStoreIdSet.has(s.id)
    );
  }, [stores, isPlatformAdminOrStaff, currentUser, memberStoreIdSet]);

  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    accessibleStores[0]?.id || ''
  );

  useEffect(() => {
    if (
      accessibleStores.length > 0 &&
      !accessibleStores.some((s) => s.id === selectedStoreId)
    ) {
      setSelectedStoreId(accessibleStores[0].id);
    }
  }, [accessibleStores, selectedStoreId]);

  const activeStore =
    accessibleStores.find((s) => s.id === selectedStoreId) ||
    accessibleStores[0];
  const storeOwner =
    users.find((u) => u.id === activeStore?.ownerId) ||
    (currentUser?.id === activeStore?.ownerId ? currentUser : undefined);

  // Modals, Tabs & Drawers State
  const [merchantTab, setMerchantTab] = useState<
    'catalog' | 'inventory_storage' | 'reports' | 'accounting'
  >(() => {
    if (initialTab) return initialTab;
    return canManageCatalog ? 'catalog' : 'accounting';
  });
  const [businessInitialTab, setBusinessInitialTab] = useState<BusinessTabId>(
    initialBusinessTab || 'overview'
  );

  useEffect(() => {
    if (initialTab) {
      setMerchantTab(initialTab);
    } else if (!canManageCatalog) {
      setMerchantTab('accounting');
    }
  }, [initialTab, canManageCatalog]);

  useEffect(() => {
    if (initialBusinessTab) {
      setBusinessInitialTab(initialBusinessTab);
    }
  }, [initialBusinessTab]);
  const [orderStationOpen, setOrderStationOpen] = useState(false);
  const [orderStationInitialStage, setOrderStationInitialStage] =
    useState<StationStageKey>('all');
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'settings' | 'wallet'>('settings');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [whatsappSyncOpen, setWhatsappSyncOpen] = useState(false);
  const [whatsappSyncTab, setWhatsappSyncTab] = useState<'import' | 'export'>('import');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        toolsMenuRef.current &&
        !toolsMenuRef.current.contains(e.target as Node)
      ) {
        setToolsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [toolsMenuOpen]);

  // Unified Product Modal State (Create / Edit / Duplicate)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [productImage, setProductImage] = useState('');
  const [productVideoUrl, setProductVideoUrl] = useState('');
  const [barcodeLookupBusy, setBarcodeLookupBusy] = useState(false);
  const [barcodeNotice, setBarcodeNotice] = useState<{
    type: 'found' | 'new';
    text: string;
  } | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [unitLabel, setUnitLabel] = useState('وجبة / صنف');
  const [productVariants, setProductVariants] = useState<ProductVariant[]>([]);
  const [initialStockQty, setInitialStockQty] = useState('25');
  const [initialMinStock, setInitialMinStock] = useState('5');
  const [prodMainCatId, setProdMainCatId] = useState('');
  const [prodSubCatId, setProdSubCatId] = useState('');
  const [prodIsFeatured, setProdIsFeatured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPromoHint, setAiPromoHint] = useState('');
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Store Edit & Settings State
  const [storeName, setStoreName] = useState('');
  const [storeTagline, setStoreTagline] = useState('');
  const [storeDesc, setStoreDesc] = useState('');
  const [storeGov, setStoreGov] = useState('');
  const [storeDist, setStoreDist] = useState('');
  const [storeMinutes, setStoreMinutes] = useState('30');
  const [storeOpenFlag, setStoreOpenFlag] = useState(true);
  const [storeType, setStoreType] = useState<StoreBusinessType>('restaurant_cafe');
  const [storeDisplayTheme, setStoreDisplayTheme] =
    useState<StoreDisplayThemeId>('emerald_heritage');
  const [storeDisplayLayout, setStoreDisplayLayout] =
    useState<StoreDisplayLayoutId>('grid_cards');
  const [storeImage, setStoreImage] = useState('');
  const [storeCoverImage, setStoreCoverImage] = useState('');

  // Search Filter State
  const [prodSearch, setProdSearch] = useState('');

  // Payout State
  const [payoutAmount, setPayoutAmount] = useState('15000');

  const currencyConfig = useMemo(
    () => sanitizeCurrencyConfig(config.currencyConfig, DEFAULT_CURRENCY_CONFIG),
    [config.currencyConfig]
  );
  const enabledCurrencies = currencyConfig.enabledCurrencies || ['YER'];
  const currentCurrency: SupportedCurrencyCode = enabledCurrencies.includes(
    activeCurrency
  )
    ? activeCurrency
    : 'YER';
  const fmtPrice = (yer: number) =>
    formatCurrencyAmount(yer, currentCurrency, currencyConfig, {
      compactDecimals: true,
    });

  const hydratedStoreKeyRef = useRef<string>('');

  const mainCategories = useMemo(
    () => getMainCategories(categories, { activeOnly: true }),
    [categories]
  );

  const prodSubCategories = useMemo(
    () => getSubCategories(categories, prodMainCatId, { activeOnly: true }),
    [categories, prodMainCatId]
  );

  useEffect(() => {
    if (!activeStore) return;
    const nextKey = `${activeStore.id}:${activeStore.name}:${activeStore.description}:${activeStore.governorate}:${activeStore.district}:${activeStore.deliveryMinutes}:${activeStore.isOpen}:${activeStore.storeType || ''}:${activeStore.displayTheme || ''}:${activeStore.displayLayout || ''}:${activeStore.tagline || ''}:${activeStore.image || ''}:${activeStore.coverImage || ''}`;
    if (hydratedStoreKeyRef.current !== nextKey) {
      hydratedStoreKeyRef.current = nextKey;
      setStoreName(activeStore.name);
      setStoreTagline(activeStore.tagline || '');
      setStoreDesc(activeStore.description);
      setStoreGov(activeStore.governorate);
      setStoreDist(activeStore.district);
      setStoreMinutes(String(activeStore.deliveryMinutes));
      setStoreOpenFlag(activeStore.isOpen);
      setStoreType(
        resolveStoreType(activeStore.storeType, activeStore.vendorType).id
      );
      setStoreDisplayTheme(activeStore.displayTheme || 'emerald_heritage');
      setStoreDisplayLayout(activeStore.displayLayout || 'grid_cards');
      setStoreImage(activeStore.image || '');
      setStoreCoverImage(activeStore.coverImage || '');
      setProdMainCatId(activeStore.categoryId || '');
      setProdSubCatId(activeStore.subCategoryId || '');
    }
  }, [activeStore]);

  // Close drawers on Escape key
  useEffect(() => {
    if (!settingsDrawerOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsDrawerOpen]);

  const storeProducts = useMemo(
    () =>
      sortStorefrontProducts(
        products.filter((p) => p.storeId === activeStore?.id)
      ),
    [products, activeStore]
  );

  const storeOrders = useMemo(
    () => orders.filter((o) => o.storeId === activeStore?.id),
    [orders, activeStore]
  );

  const totalNetEarnings = useMemo(
    () =>
      storeOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.financials.merchantNetPayout, 0),
    [storeOrders]
  );

  const ownerTransactions = useMemo(
    () => (storeOwner ? getTransactionsForUser(storeOwner, transactions, stores) : []),
    [storeOwner, transactions, stores]
  );

  const fallbackAccountingSummary = useMemo(
    () =>
      computeUnifiedMerchantAccountingSummary({
        store: activeStore,
        products: storeProducts,
        orders: storeOrders,
        ownerWalletBalance: storeOwner?.walletBalance || 0,
      }),
    [activeStore, storeProducts, storeOrders, storeOwner?.walletBalance]
  );

  // Live order counts across stages for KPI strip
  const orderStageCounters = useMemo(() => {
    let pendingApproval = 0;
    let inPreparation = 0;
    let readyForPickup = 0;
    let readyPickupStoreOrders = 0;
    let withDriver = 0;
    let delivered = 0;
    let issues = 0;

    storeOrders.forEach((o) => {
      if (o.disputeStatus === 'open' || o.status === 'cancelled') {
        issues += 1;
      } else if (o.status === 'pending_review') {
        pendingApproval += 1;
      } else if (o.status === 'merchant_confirmed') {
        inPreparation += 1;
      } else if (o.status === 'awaiting_driver' || o.status === 'driver_assigned') {
        readyForPickup += 1;
        if (isStorePickupOrder(o)) {
          readyPickupStoreOrders += 1;
        }
      } else if (o.status === 'picked_up' || o.status === 'in_transit') {
        withDriver += 1;
      } else if (o.status === 'delivered') {
        delivered += 1;
      }
    });

    return {
      pendingApproval,
      inPreparation,
      readyForPickup,
      readyPickupStoreOrders,
      withDriver,
      delivered,
      issues,
    };
  }, [storeOrders]);

  const resetProductForm = () => {
    setEditingProductId(null);
    setBarcode('');
    setProductImage('');
    setProductVideoUrl('');
    setProductVariants([]);
    setBarcodeNotice(null);
    setTitle('');
    setDescription('');
    setPrice('');
    setUnitLabel(activeStore?.vendorType === 'craftsman' ? 'خدمة' : 'وجبة / صنف');
    setInitialStockQty('25');
    setInitialMinStock(
      String(activeStore?.businessSettings?.lowStockThresholdDefault ?? 5)
    );
    setProdMainCatId(activeStore?.categoryId || '');
    setProdSubCatId(activeStore?.subCategoryId || '');
    setProdIsFeatured(false);
    setAiPromoHint('');
  };

  const openCreateModal = () => {
    resetProductForm();
    setErrorNotice('');
    setProductModalOpen(true);
  };

  const openEditModal = (p: ProductItem) => {
    setEditingProductId(p.id);
    setBarcode(p.barcode || '');
    setTitle(p.title);
    setDescription(p.description || '');
    setPrice(String(p.price));
    setUnitLabel(p.unitLabel || 'وجبة / صنف');
    setInitialMinStock(String(p.minStock ?? 5));
    setProdMainCatId(p.categoryId || activeStore?.categoryId || '');
    setProdSubCatId(p.subCategoryId || activeStore?.subCategoryId || '');
    setProductImage(p.image || '');
    setProductVideoUrl(p.videoUrl || '');
    setProductVariants(p.variants ? [...p.variants] : []);
    setProdIsFeatured(Boolean(p.isFeatured));
    setBarcodeNotice(null);
    setAiPromoHint('');
    setErrorNotice('');
    setProductModalOpen(true);
  };

  const openDuplicateModal = (p: ProductItem) => {
    const draft = buildDuplicateProductDraft(p);
    setEditingProductId(null);
    setTitle(draft.title);
    setDescription(draft.description);
    setPrice(draft.price);
    setUnitLabel(draft.unitLabel);
    setProdMainCatId(draft.categoryId);
    setProdSubCatId(draft.subCategoryId);
    setProductImage(draft.image);
    setProductVideoUrl(draft.videoUrl);
    setProductVariants([]);
    setBarcode('');
    setInitialStockQty('25');
    setInitialMinStock(String(p.minStock ?? 5));
    setProdIsFeatured(false);
    setNotice(
      'تم نسخ بيانات الصنف والصورة — غيّر الحجم أو المقاس والسعر ثم اضغط نشر.'
    );
    setProductModalOpen(true);
  };

  const lookupBarcode = async (rawCode: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;
    setBarcode(clean);
    setBarcodeLookupBusy(true);
    setBarcodeNotice(null);
    try {
      const res = await fetch(`/api/barcodes/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          found: boolean;
          item?: BarcodeCatalogItem;
        };
        if (data.found && data.item) {
          setBarcode(data.item.barcode);
          setTitle(data.item.title);
          setDescription(data.item.description || '');
          setPrice(String(data.item.defaultPrice || ''));
          setUnitLabel(data.item.unitLabel || 'وجبة / صنف');
          if (data.item.categoryId) setProdMainCatId(data.item.categoryId);
          if (data.item.subCategoryId) setProdSubCatId(data.item.subCategoryId);
          setProductImage(data.item.image || '');
          setProductVideoUrl(data.item.videoUrl || '');
          setBarcodeNotice({
            type: 'found',
            text: 'تم استدعاء بيانات الصنف وصورته من قاعدة الباركود العامة.',
          });
          return;
        }
      }
      setBarcodeNotice({
        type: 'new',
        text: `الباركود (${clean}) جديد — أدخل بيانات الصنف لحفظها.`,
      });
    } catch {
      setBarcodeNotice({
        type: 'new',
        text: `تم قراءة الباركود (${clean}) — أكمل بيانات الصنف للحفظ.`,
      });
    } finally {
      setBarcodeLookupBusy(false);
    }
  };

  const handleSaveProductModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || !title.trim() || Number(price) <= 0) {
      setErrorNotice('يرجى إدخال اسم الصنف وسعر بيع صحيح.');
      return;
    }
    setSaving(true);
    setNotice('');
    setErrorNotice('');
    try {
      const cleanBarcode = normalizeBarcode(barcode);
      const resolvedMainId = prodMainCatId || activeStore.categoryId || undefined;
      const resolvedSubId = prodSubCatId || activeStore.subCategoryId || undefined;
      const isSvc = activeStore.vendorType === 'craftsman';

      if (editingProductId) {
        await onUpdateProduct(editingProductId, {
          title: title.trim(),
          price: Number(price),
          unitLabel: unitLabel.trim() || 'وجبة / صنف',
          description: description.trim(),
          barcode: cleanBarcode || undefined,
          minStock: isSvc
            ? undefined
            : Math.max(0, Math.round(Number(initialMinStock) || 0)),
          categoryId: resolvedMainId,
          subCategoryId: resolvedSubId,
          image: productImage.trim(),
          videoUrl: productVideoUrl.trim(),
          variants: normalizeProductVariants(productVariants, Number(price)),
          isFeatured: prodIsFeatured,
        });
        setNotice('تم تحديث بيانات الصنف ومظهره في المتجر بنجاح.');
      } else {
        await onAddProduct({
          storeId: activeStore.id,
          barcode: cleanBarcode || undefined,
          title: title.trim(),
          description: description.trim(),
          price: Number(price),
          unitLabel: unitLabel.trim() || 'وجبة / صنف',
          stockQty: isSvc ? 0 : Math.max(0, Math.round(Number(initialStockQty) || 0)),
          minStock: isSvc ? 0 : Math.max(0, Math.round(Number(initialMinStock) || 5)),
          categoryId: resolvedMainId,
          subCategoryId: resolvedSubId,
          image: productImage.trim() || undefined,
          videoUrl: productVideoUrl.trim() || undefined,
          variants: (() => {
            const clean = normalizeProductVariants(productVariants, Number(price));
            return clean.length > 0 ? clean : undefined;
          })(),
          isFeatured: prodIsFeatured,
          isService: isSvc,
        });
        setNotice('تمت إضافة الصنف ونشره في واجهة متجرك فوراً.');
      }
      resetProductForm();
      setProductModalOpen(false);
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر حفظ الصنف. تأكد من الحقول والصورة.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    setSaving(true);
    setNotice('');
    setErrorNotice('');
    try {
      await onUpdateStore(activeStore.id, {
        name: storeName,
        tagline: storeTagline.trim(),
        description: storeDesc,
        governorate: storeGov,
        district: storeDist,
        deliveryMinutes: Number(storeMinutes),
        isOpen: storeOpenFlag,
        storeType,
        displayTheme: storeDisplayTheme,
        displayLayout: storeDisplayLayout,
        image: storeImage.trim() || undefined,
        coverImage: storeCoverImage.trim() || undefined,
      });
      setSettingsDrawerOpen(false);
      setNotice('تم تحديث بيانات المتجر والغلاف بنجاح.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات المتجر.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleMoveProductOrder = async (
    productId: string,
    direction: 'up' | 'down' | 'top'
  ) => {
    if (!activeStore) return;
    const { orderedProductIds } = moveProductInList(
      storeProducts,
      productId,
      direction
    );
    try {
      if (onReorderProducts) {
        await onReorderProducts(activeStore.id, orderedProductIds);
      } else {
        await Promise.all(
          orderedProductIds.map((id, index) =>
            onUpdateProduct(id, { sortOrder: index + 1 })
          )
        );
      }
      setNotice('تم تحديث ترتيب عرض المنتجات في واجهة المتجر والعملاء.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر تحديث ترتيب المنتجات.'
      );
    }
  };

  const handleToggleFeaturedProduct = async (product: ProductItem) => {
    try {
      await onUpdateProduct(product.id, { isFeatured: !product.isFeatured });
      setNotice(
        !product.isFeatured
          ? `تم تثبيت «${product.title}» في أعلى واجهة متجرك.`
          : `تم إلغاء تثبيت «${product.title}» من المقدمة.`
      );
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر تغيير حالة تمييز الصنف.'
      );
    }
  };

  const handleQuickStockDelta = async (product: ProductItem, delta: 1 | -1) => {
    if (!activeStore || !onAdjustProductStock) return;
    try {
      await onAdjustProductStock(activeStore.id, {
        productId: product.id,
        mode: delta > 0 ? 'add' : 'deduct',
        qty: 1,
        movementType: 'adjustment',
        reason:
          delta > 0
            ? 'زيادة مخزون سريعة من واجهة المتجر'
            : 'خصم مخزون سريع من واجهة المتجر',
      });
      setNotice(
        `تم تحديث مخزون «${product.title}» (${delta > 0 ? '+1' : '-1'}) بنجاح.`
      );
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر تحديث كمية المخزون.'
      );
    }
  };

  const handleRequestWithdrawal = async () => {
    if (!storeOwner) return;
    setSaving(true);
    setNotice('');
    setErrorNotice('');
    try {
      await onWithdrawPayout(
        storeOwner.id,
        Number(payoutAmount),
        storeOwner.preferredWallet,
        storeOwner.walletNumber
      );
      setNotice(
        `تم إرسال طلب تحويل ${formatYER(Number(payoutAmount))} إلى محفظتك (${WALLET_LABELS[storeOwner.preferredWallet] || storeOwner.preferredWallet}).`
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'تعذر تنفيذ السحب.');
    } finally {
      setSaving(false);
    }
  };

  const handleAiAssistProduct = async () => {
    if (!title.trim()) {
      setErrorNotice('أدخل اسم الصنف أولاً ليتمكن المساعد الذكي من صياغة الوصف.');
      return;
    }
    setAiLoading(true);
    setErrorNotice('');
    setAiPromoHint('');
    try {
      const selectedCategoryName =
        categories.find((c) => c.id === prodMainCatId)?.name ||
        activeStore?.category ||
        undefined;
      const data = await merchantCatalogAiLib.draftProductCopy({
        productTitle: title.trim(),
        price: price ? Number(price) : undefined,
        category: selectedCategoryName,
        storeName: activeStore?.name,
        vendorType: activeStore?.vendorType,
      });
      const finalDescription = String(data.generatedDescription || '').trim();
      if (finalDescription) {
        setDescription(finalDescription);
      } else if (data.reply) {
        setDescription(String(data.reply).trim());
      }
      if (data.promoOfferText) {
        setAiPromoHint(String(data.promoOfferText));
      }
      setNotice(
        data.engineUsed === 'private_ai_model'
          ? 'تم توليد وصف الصنف عبر النموذج الخاص المتطور.'
          : data.engineUsed === 'gemini_cloud'
            ? 'تم توليد وصف تسويقي احترافي للصنف بالذكاء الاصطناعي.'
            : 'تم توليد وصف احترافي للصنف عبر المحرك المحلي الذكي.'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'تعذر استخدام المساعد الذكي.');
    } finally {
      setAiLoading(false);
    }
  };

  const openStationToStage = (stage: StationStageKey) => {
    setOrderStationInitialStage(stage);
    setOrderStationOpen(true);
  };

  if (!activeStore) {
    if (
      authHeaders &&
      currentUser &&
      (hasBusinessAccess || userHasPermission(currentUser, 'business_erp'))
    ) {
      return (
        <div
          className="max-w-[1360px] mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5"
          dir="rtl"
          data-testid="merchant-unified-business-fallback"
        >
          <Suspense
            fallback={
              <div className="bg-white border border-[#EAE2D3] rounded-2xl p-8 text-center text-sm text-[#575046]">
                جاري تحميل منظومة بوابة التاجر وكنز أعمال...
              </div>
            }
          >
            <LazyEmbeddedBusinessView
              currentUser={currentUser}
              authHeaders={authHeaders}
              categories={categories}
              stores={stores}
              governorates={governorates}
              config={config}
              initialTab={businessInitialTab}
              onCreateCategory={onCreateCategory}
              onRefreshPlatformState={async () => {
                await onRefreshState?.();
              }}
              onInspectOrder={(orderId) => {
                onInspectOrder?.(orderId);
              }}
            />
          </Suspense>
        </div>
      );
    }
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-12" dir="rtl">
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#F2FBF8] border border-[#A7F3D0] text-[#0E7C5B] flex items-center justify-center mx-auto">
            <Store className="w-8 h-8" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
              بوابة التاجر وكنز أعمال
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
              لا يوجد متجر مرتبط بحسابك حالياً. يرجى التواصل مع الإدارة لتفعيل متجرك على المنصة.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const rate =
    activeStore.vendorType === 'craftsman'
      ? config.craftsmanCommissionPercent
      : config.merchantCommissionPercent;

  const activeTypeMeta = resolveStoreType(
    activeStore.storeType,
    activeStore.vendorType
  );
  const orderPlan = resolveStoreOrderPlan(activeStore);
  const canEmbedBusiness =
    Boolean(authHeaders && currentUser) && activeStore.vendorType !== 'craftsman';
  const showOrderPipelineStrip = shouldShowMerchantLifecycleStrip(merchantTab);

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4" dir="rtl">
      <CharacterDialogueBanner
        section={merchantTab === 'accounting' ? 'business' : 'merchant'}
      />
      {/* Merchant workspace header — Kanz signature dark glass */}
      <header className="bg-[#1C1917] text-white border border-[#342F2A] rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 shadow-[0_12px_32px_rgba(28,25,23,0.18)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#27231E] border border-[#3D362E] flex items-center justify-center shrink-0 shadow-inner">
            <KanzGoldEmblem className="w-7 h-7" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-emerald-200 border border-white/15">
                بوابة التاجر
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF5A]/15 text-[#F0D78C] border border-[#D4AF5A]/30">
                كنز أعمال
              </span>
              {activeStore.verified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-400/25">
                  <ShieldCheck className="w-3 h-3" /> موثّق
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2 font-display">
              <span className="truncate">{activeStore.name}</span>
            </h1>
            <p className="text-xs text-[#CEC4B4] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{activeTypeMeta.labelAr}</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeStore.governorate} ({activeStore.district})
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  activeStore.isOpen
                    ? 'text-emerald-300 font-bold'
                    : 'text-amber-300 font-bold'
                }
              >
                {activeStore.isOpen ? 'مفتوح للعملاء' : 'مغلق مؤقتاً'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">عمولة {rate}%</span>
            </p>
          </div>
        </div>

        {/* Streamlined Header Controls: Store / Currency Selectors, Tools Menu & Order Station */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {accessibleStores.length > 1 && (
            <select
              aria-label="اختر المتجر"
              value={activeStore.id}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              className="h-[40px] px-3 text-xs font-bold bg-[#292521] text-white border border-[#443C33] rounded-xl cursor-pointer"
            >
              {accessibleStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.governorate})
                </option>
              ))}
            </select>
          )}

          {onChangeCurrency && enabledCurrencies.length > 1 && (
            <select
              aria-label="عملة العرض للتاجر"
              data-testid="merchant-currency-switcher"
              value={currentCurrency}
              onChange={(e) =>
                onChangeCurrency(e.target.value as SupportedCurrencyCode)
              }
              className="h-[40px] px-3 text-xs font-bold bg-[#292521] text-white border border-[#443C33] rounded-xl cursor-pointer"
            >
              {enabledCurrencies.map((c) => (
                <option key={c} value={c}>
                  {CURRENCY_META[c]?.labelAr || c} ({c})
                </option>
              ))}
            </select>
          )}

          {/* Overflow Store Tools Dropdown (Consolidating Settings, Wallet, WhatsApp, Sales PDF) */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsMenuOpen((prev) => !prev)}
              aria-expanded={toolsMenuOpen}
              aria-haspopup="menu"
              data-testid="merchant-tools-menu-btn"
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-bold bg-[#292521] hover:bg-[#36302B] border border-[#443C33] text-[#F5EFE6] rounded-xl cursor-pointer whitespace-nowrap transition-colors"
            >
              <Settings className="w-4 h-4 text-[#D4AF5A]" />
              <span>أدوات المتجر</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  toolsMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {toolsMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-2 w-60 bg-white text-[#1C1917] border border-[#EAE2D3] rounded-2xl shadow-xl py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setDrawerTab('settings');
                    setSettingsDrawerOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-right text-xs font-bold hover:bg-[#FAF6EE] flex items-center gap-2.5 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#8C703B] shrink-0" />
                  <span>إعدادات المتجر والغلاف</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setDrawerTab('wallet');
                    setSettingsDrawerOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-right text-xs font-bold hover:bg-[#FAF6EE] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                    <span>المحفظة وسحب الأرباح</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#0E7C5B]">
                    {fmtPrice(storeOwner?.walletBalance || totalNetEarnings)}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setWhatsappSyncTab('import');
                    setWhatsappSyncOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-right text-xs font-bold hover:bg-[#FAF6EE] flex items-center gap-2.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                  <span>مزامنة مجموعة واتساب</span>
                </button>
                <div className="my-1 border-t border-[#EFE8D8]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setExportSpec(
                      buildMerchantSalesReportPdfSpec(
                        activeStore,
                        storeOrders,
                        storeProducts
                      )
                    );
                  }}
                  className="w-full px-4 py-2.5 text-right text-xs font-bold hover:bg-[#FAF6EE] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#8C703B] shrink-0" />
                  <span>تقرير المبيعات PDF</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openStationToStage('all')}
            className="inline-flex items-center gap-2 px-4 min-h-[40px] text-xs font-bold bg-[#0E7C5B] hover:bg-[#0B6449] text-white rounded-xl cursor-pointer whitespace-nowrap transition-colors"
          >
            {getDepartmentIcon(orderPlan.iconKey, 'w-4 h-4 text-white')}
            <span>{orderPlan.headerButtonLabelAr}</span>
            {orderStageCounters.pendingApproval > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-mono-num text-[11px] font-black">
                {orderStageCounters.pendingApproval} جديد
              </span>
            ) : storeOrders.length > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-black/25 text-white font-mono-num text-[11px]">
                {storeOrders.length}
              </span>
            ) : null}
          </button>
        </div>
      </header>

      {/* Primary Workspace Navigation Tabs */}
      <nav
        aria-label="أقسام بوابة التاجر وكنز أعمال"
        className="bg-white border border-[#EAE2D3] rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto sm:flex-wrap no-scrollbar"
      >
        {canManageCatalog && (
          <>
            <button
              type="button"
              data-testid="merchant-catalog-tab"
              onClick={() => setMerchantTab('catalog')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                merchantTab === 'catalog'
                  ? 'bg-[#1C1917] text-[#F7F3EA]'
                  : 'text-[#575046] hover:bg-[#FAF6EE]'
              }`}
            >
              <Store className="w-4 h-4 text-[#D4AF5A]" />
              <span>واجهة متجري ({storeProducts.length})</span>
            </button>

            <button
              type="button"
              data-testid="merchant-inventory-tab"
              onClick={() => setMerchantTab('inventory_storage')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                merchantTab === 'inventory_storage'
                  ? 'bg-[#1C1917] text-[#F7F3EA]'
                  : 'text-[#575046] hover:bg-[#FAF6EE]'
              }`}
            >
              <Boxes className="w-4 h-4 text-[#0E7C5B]" />
              <span>المخزون وطلبات التخزين</span>
            </button>

            <button
              type="button"
              data-testid="merchant-reports-tab"
              onClick={() => setMerchantTab('reports')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                merchantTab === 'reports'
                  ? 'bg-[#1C1917] text-[#F7F3EA]'
                  : 'text-[#575046] hover:bg-[#FAF6EE]'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-[#0E7C5B]" />
              <span>تقارير المبيعات</span>
            </button>
          </>
        )}

        <button
          type="button"
          data-testid="merchant-accounting-tab"
          onClick={() => {
            setBusinessInitialTab('overview');
            setMerchantTab('accounting');
          }}
          className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            merchantTab === 'accounting'
              ? 'bg-[#0E7C5B] text-white'
              : 'text-[#0E7C5B] bg-[#F2FBF8] hover:bg-[#E1F6EE]'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>كنز أعمال والنظام المحاسبي</span>
        </button>
      </nav>

      {/* Compact Single-Bar Order Pipeline (Shown on Catalog & Inventory views only) */}
      {showOrderPipelineStrip && (
        <div className="bg-white border border-[#EAE2D3] rounded-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[#EFE8D8] overflow-hidden">
          <button
            type="button"
            onClick={() => openStationToStage('pending_approval')}
            className={`px-3.5 py-2.5 text-right transition-colors cursor-pointer ${
              orderStageCounters.pendingApproval > 0
                ? 'bg-amber-50/90 hover:bg-amber-50'
                : 'hover:bg-[#FAF8F4]'
            }`}
          >
            <div className="text-[11px] font-bold text-amber-800 flex items-center justify-between gap-1">
              <span className="truncate">{orderPlan.stageMeta.pending_approval.labelAr}</span>
              <Clock className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-lg font-extrabold text-[#1C1917] font-mono-num mt-0.5 flex items-baseline justify-between gap-1">
              <span>{orderStageCounters.pendingApproval}</span>
              <span className="text-[11px] text-amber-700 font-semibold truncate">
                {orderPlan.stageMeta.pending_approval.shortKpiLabelAr}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openStationToStage('in_preparation')}
            className="px-3.5 py-2.5 text-right hover:bg-[#FAF8F4] transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-bold text-orange-800 flex items-center justify-between gap-1">
              <span className="truncate">{orderPlan.stageMeta.in_preparation.labelAr}</span>
              <span className="text-orange-600 shrink-0">
                {getDepartmentIcon(orderPlan.iconKey, 'w-3.5 h-3.5')}
              </span>
            </div>
            <div className="text-lg font-extrabold text-orange-900 font-mono-num mt-0.5 flex items-baseline justify-between gap-1">
              <span>{orderStageCounters.inPreparation}</span>
              <span className="text-[11px] text-orange-700 truncate">
                {orderPlan.stageMeta.in_preparation.shortKpiLabelAr}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openStationToStage('ready_for_pickup')}
            className="px-3.5 py-2.5 text-right hover:bg-[#FAF8F4] transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-bold text-blue-800 flex items-center justify-between gap-1">
              <span className="truncate">
                {orderStageCounters.readyPickupStoreOrders > 0 &&
                orderStageCounters.readyPickupStoreOrders === orderStageCounters.readyForPickup
                  ? 'جاهز للاستلام من المتجر'
                  : orderPlan.stageMeta.ready_for_pickup.labelAr}
              </span>
              <PackageCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            </div>
            <div className="text-lg font-extrabold text-blue-900 font-mono-num mt-0.5 flex items-baseline justify-between gap-1">
              <span>{orderStageCounters.readyForPickup}</span>
              <span className="text-[11px] text-blue-700 truncate">
                {orderStageCounters.readyPickupStoreOrders > 0
                  ? 'جاهز للاستلام / التسليم ←'
                  : orderPlan.stageMeta.ready_for_pickup.shortKpiLabelAr}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openStationToStage('with_driver')}
            className="px-3.5 py-2.5 text-right hover:bg-[#FAF8F4] transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-bold text-indigo-800 flex items-center justify-between gap-1">
              <span className="truncate">{orderPlan.stageMeta.with_driver.labelAr}</span>
              <Bike className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            </div>
            <div className="text-lg font-extrabold text-indigo-900 font-mono-num mt-0.5 flex items-baseline justify-between gap-1">
              <span>{orderStageCounters.withDriver}</span>
              <span className="text-[11px] text-indigo-700 truncate">
                {orderPlan.stageMeta.with_driver.shortKpiLabelAr}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openStationToStage('delivered')}
            className="px-3.5 py-2.5 text-right hover:bg-[#FAF8F4] transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-bold text-emerald-800 flex items-center justify-between gap-1">
              <span className="truncate">{orderPlan.stageMeta.delivered.labelAr}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            </div>
            <div className="text-lg font-extrabold text-emerald-900 font-mono-num mt-0.5 flex items-baseline justify-between gap-1">
              <span>{orderStageCounters.delivered}</span>
              <span className="text-[11px] text-emerald-700 truncate">
                {orderPlan.stageMeta.delivered.shortKpiLabelAr}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('wallet');
              setSettingsDrawerOpen(true);
            }}
            className="px-3.5 py-2.5 text-right hover:bg-[#F2FBF8] transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-bold text-[#0E7C5B] flex items-center justify-between gap-1">
              <span className="truncate">الأرباح والمحفظة</span>
              <Wallet className="w-3.5 h-3.5 shrink-0" />
            </div>
            <div className="text-sm font-extrabold text-[#0E7C5B] font-mono-num mt-1 truncate">
              {fmtPrice(storeOwner?.walletBalance || totalNetEarnings)}
            </div>
          </button>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-sm font-medium rounded-xl flex items-center justify-between gap-2"
        >
          <span>{errorNotice}</span>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            aria-label="إغلاق التنبيه"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="p-3.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-sm font-medium rounded-xl flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="إغلاق الإشعار"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab 1: Customer-Replica Luxury Merchant Storefront & Catalog Studio */}
      {merchantTab === 'catalog' && (
        <MerchantLuxuryCatalogView
          store={activeStore}
          products={storeProducts}
          categories={categories}
          formatPrice={fmtPrice}
          onOpenCreateProduct={openCreateModal}
          onEditProduct={openEditModal}
          onDuplicateProduct={openDuplicateModal}
          onDeleteProduct={onDeleteProduct}
          onToggleInStock={(p) => onUpdateProduct(p.id, { inStock: !p.inStock })}
          onToggleFeatured={handleToggleFeaturedProduct}
          onMoveProduct={handleMoveProductOrder}
          onQuickStockDelta={
            onAdjustProductStock ? handleQuickStockDelta : undefined
          }
          onOpenStoreSettings={() => {
            setDrawerTab('settings');
            setSettingsDrawerOpen(true);
          }}
          searchQuery={prodSearch}
          onSearchQueryChange={setProdSearch}
        />
      )}

      {/* Tab 2: Inventory & Storage Requests */}
      {merchantTab === 'inventory_storage' && (
        <MerchantInventoryStorageTab
          store={activeStore}
          products={products}
          storageRequests={storageRequests}
          users={users}
          onAdjustProductStock={async (storeId, payload) => {
            if (!onAdjustProductStock) {
              throw new Error('خدمة تعديل المخزون غير متاحة حالياً.');
            }
            return onAdjustProductStock(storeId, payload);
          }}
          onCreateStorageRequest={async (storeId, payload) => {
            if (!onCreateStorageRequest) {
              throw new Error('خدمة طلبات التخزين غير متاحة حالياً.');
            }
            return onCreateStorageRequest(storeId, payload);
          }}
          onUpdateStorageRequest={async (storeId, requestId, payload) => {
            if (!onUpdateStorageRequest) {
              throw new Error('خدمة تحديث طلبات التخزين غير متاحة حالياً.');
            }
            return onUpdateStorageRequest(storeId, requestId, payload);
          }}
        />
      )}

      {/* Tab 3: Comprehensive Sales Reports */}
      {merchantTab === 'reports' && (
        <ComprehensiveSalesReportPanel
          orders={storeOrders}
          products={storeProducts}
          storageRequests={storageRequests.filter(
            (sr) => sr.storeId === activeStore.id
          )}
          config={config}
          activeCurrency={currentCurrency}
          onChangeCurrency={onChangeCurrency}
          scopeStoreId={activeStore.id}
          scopeTitle={`تقرير المبيعات الشامل — ${activeStore.name}`}
          onExportPdf={() =>
            setExportSpec(
              buildMerchantSalesReportPdfSpec(
                activeStore,
                storeOrders,
                storeProducts
              )
            )
          }
        />
      )}

      {/* Tab 4: Unified Kanz Business & Full Accounting Linkage */}
      {merchantTab === 'accounting' && (
        <div className="space-y-5" data-testid="merchant-accounting-panel">
          {canEmbedBusiness && authHeaders && currentUser ? (
            <Suspense
              fallback={
                <div className="bg-white border border-[#EAE2D3] rounded-2xl p-8 text-center text-sm text-[#575046]">
                  جاري تحميل منظومة كنز أعمال والنظام المحاسبي...
                </div>
              }
            >
              <LazyEmbeddedBusinessView
                currentUser={currentUser}
                authHeaders={authHeaders}
                categories={categories}
                stores={stores}
                governorates={governorates}
                config={config}
                preferredStoreId={activeStore.id}
                initialTab={businessInitialTab}
                embedded
                onCreateCategory={onCreateCategory}
                onRefreshPlatformState={async () => {
                  await onRefreshState?.();
                }}
                onInspectOrder={(orderId) => {
                  onInspectOrder?.(orderId);
                }}
              />
            </Suspense>
          ) : (
            <UnifiedAccountingBridge
              storeName={activeStore.name}
              summary={fallbackAccountingSummary}
              formatPrice={fmtPrice}
              onOpenWalletDrawer={() => {
                setDrawerTab('wallet');
                setSettingsDrawerOpen(true);
              }}
            />
          )}
        </div>
      )}

      {/* Spacious Product Create / Edit Modal */}
      <MerchantProductEditorModal
        open={productModalOpen}
        mode={editingProductId ? 'edit' : 'create'}
        store={activeStore}
        rate={rate}
        saving={saving}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProductId(null);
        }}
        onSubmit={handleSaveProductModal}
        title={title}
        setTitle={setTitle}
        price={price}
        setPrice={setPrice}
        description={description}
        setDescription={setDescription}
        unitLabel={unitLabel}
        setUnitLabel={setUnitLabel}
        initialStockQty={initialStockQty}
        setInitialStockQty={setInitialStockQty}
        initialMinStock={initialMinStock}
        setInitialMinStock={setInitialMinStock}
        barcode={barcode}
        setBarcode={setBarcode}
        barcodeLookupBusy={barcodeLookupBusy}
        barcodeNotice={barcodeNotice}
        onLookupBarcode={lookupBarcode}
        onOpenBarcodeScanner={() => setScannerOpen(true)}
        prodMainCatId={prodMainCatId}
        setProdMainCatId={setProdMainCatId}
        prodSubCatId={prodSubCatId}
        setProdSubCatId={setProdSubCatId}
        mainCategories={mainCategories}
        subCategories={prodSubCategories}
        image={productImage}
        setImage={setProductImage}
        videoUrl={productVideoUrl}
        setVideoUrl={setProductVideoUrl}
        variants={productVariants}
        setVariants={setProductVariants}
        isFeatured={prodIsFeatured}
        setIsFeatured={setProdIsFeatured}
        aiLoading={aiLoading}
        aiPromoHint={aiPromoHint}
        onAiAssist={handleAiAssistProduct}
        errorNotice={errorNotice}
        onErrorNotice={setErrorNotice}
      />

      {/* Department-Tailored Orders Dispatch Station Modal */}
      <RestaurantOrderStationModal
        open={orderStationOpen}
        onClose={() => setOrderStationOpen(false)}
        store={activeStore}
        products={products}
        orders={orders}
        currentUser={currentUser}
        onUpdateOrderStatus={onUpdateOrderStatus}
        onOpenPdfSpec={(spec) => setExportSpec(spec)}
        initialStage={orderStationInitialStage}
      />

      {/* Slide Drawer for Store Settings & Wallet */}
      {settingsDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إعدادات المتجر والمحفظة"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsDrawerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
          dir="rtl"
        >
          <div className="w-full max-w-2xl bg-white h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden shadow-2xl border-r border-[#E2DFD7]">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E2DFD7] bg-[#FAF6EE] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Settings className="w-5 h-5 text-[#0E7C5B] shrink-0" />
                <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917] truncate">
                  إعدادات المتجر والمحفظة
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsDrawerOpen(false)}
                aria-label="إغلاق النافذة الجانبية"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4B5563] hover:text-[#121619] rounded-xl hover:bg-white shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-2.5 border-b border-[#E2DFD7] bg-white flex items-center gap-2 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDrawerTab('settings')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                  drawerTab === 'settings'
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-[#FAF6EE] text-[#4B5563] hover:bg-[#EFE8D8]'
                }`}
              >
                إعدادات وهوية المتجر
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('wallet')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                  drawerTab === 'wallet'
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-[#FAF6EE] text-[#4B5563] hover:bg-[#EFE8D8]'
                }`}
              >
                المحفظة والأرباح
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
              {drawerTab === 'settings' && (
                <form onSubmit={handleSaveStoreSettings} className="space-y-5 text-xs">
                  <div className="space-y-4">
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1.5">
                        اسم المتجر / الورشة
                      </label>
                      <input
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-[#121619] mb-1.5">
                          المحافظة
                        </label>
                        <select
                          value={storeGov}
                          onChange={(e) => {
                            const g = e.target.value;
                            setStoreGov(g);
                            setStoreDist(
                              governorates.find((x) => x.name === g)?.districts[0] || ''
                            );
                          }}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                        >
                          {governorates.map((g) => (
                            <option key={g.id} value={g.name}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#121619] mb-1.5">
                          المديرية
                        </label>
                        <select
                          value={storeDist}
                          onChange={(e) => setStoreDist(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                        >
                          {governorates
                            .find((g) => g.name === storeGov)
                            ?.districts.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-[#121619] mb-1.5">
                          شعار المتجر المختصر (Tagline)
                        </label>
                        <input
                          type="text"
                          value={storeTagline}
                          onChange={(e) => setStoreTagline(e.target.value)}
                          placeholder="مثال: مذاق أصيل وخدمة راقية"
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#121619] mb-1.5">
                          متوسط وقت التجهيز (دقيقة)
                        </label>
                        <input
                          type="number"
                          min={5}
                          value={storeMinutes}
                          onChange={(e) => setStoreMinutes(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#121619] mb-1.5">
                        نبذة عن المتجر للعملاء
                      </label>
                      <textarea
                        rows={2}
                        value={storeDesc}
                        onChange={(e) => setStoreDesc(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-[#D1CEC5] rounded-xl"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block font-semibold text-[#121619]">
                        صورة غلاف واجهة المتجر (اختياري)
                      </label>
                      <AssortmentMediaControls
                        subjectType="category"
                        itemTitle={storeName || activeStore.name}
                        imageValue={storeCoverImage || storeImage}
                        onImageChange={(val) => {
                          setStoreCoverImage(val);
                          if (!storeImage) setStoreImage(val);
                        }}
                        includeVideo={false}
                        compact
                        onErrorToast={setErrorNotice}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2DFD7]">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={storeOpenFlag}
                          onChange={(e) => setStoreOpenFlag(e.target.checked)}
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        المتجر مفتوح ويستقبل الطلبات حالياً
                      </label>
                      <button
                        type="submit"
                        disabled={saving}
                        className="min-h-[44px] px-6 py-2.5 bg-[#0E7C5B] text-white text-sm font-bold rounded-xl hover:bg-[#0B6449] cursor-pointer shadow-xs"
                      >
                        {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {drawerTab === 'wallet' && (
                <div className="space-y-4">
                  {storeOwner ? (
                    <div className="p-4 bg-[#FAF8F4] border border-[#EAE2D3] rounded-xl space-y-3.5">
                      <h3 className="text-sm font-bold text-[#1C1917]">
                        محفظة الأرباح وسحب المستحقات
                      </h3>
                      <p className="text-xs text-[#4B5563]">
                        الرصيد القابل للسحب:{' '}
                        <strong className="font-mono-num text-[#0E7C5B] text-lg block mt-0.5">
                          {formatYER(storeOwner.walletBalance)}
                        </strong>
                      </p>
                      <p className="text-xs text-[#4B5563] font-mono-num">
                        طريقة التحويل المفضلة:{' '}
                        {WALLET_LABELS[storeOwner.preferredWallet] || storeOwner.preferredWallet} ·{' '}
                        {storeOwner.walletNumber}
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={500}
                          value={payoutAmount}
                          onChange={(e) => setPayoutAmount(e.target.value)}
                          aria-label="مبلغ السحب للتاجر"
                          className="flex-1 px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={saving || storeOwner.walletBalance <= 0}
                          onClick={handleRequestWithdrawal}
                          className="px-4 py-2 bg-[#1C1917] text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
                        >
                          طلب سحب
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExportSpec(
                            buildWalletStatementPdfSpec(storeOwner, ownerTransactions)
                          )
                        }
                        className="w-full px-4 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 hover:bg-[#0E7C5B]/5 cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>كشف حساب المحفظة PDF / واتساب</span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#4B5563]">لا توجد بيانات محفظة مسجلة.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barcode Camera Modal */}
      <BarcodeCameraModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        barcodeCatalog={barcodeCatalog}
        onBarcodeDetected={(detectedCode) => {
          void lookupBarcode(detectedCode);
        }}
      />

      {/* PDF Document Export Modal */}
      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />

      {/* WhatsApp Group Catalog Sync */}
      <WhatsAppGroupSyncModal
        open={whatsappSyncOpen}
        initialTab={whatsappSyncTab}
        onClose={() => setWhatsappSyncOpen(false)}
        store={activeStore}
        products={products}
        offers={businessOffers}
        categories={categories}
        onImported={async ({ createdCount, offersCount }) => {
          setNotice(
            `تم استيراد ${createdCount} صنف${offersCount > 0 ? ` و${offersCount} إعلان ترويجي` : ''} من مجموعة واتساب بنجاح.`
          );
          await onRefreshState?.();
        }}
        onStoreUpdated={async () => {
          await onRefreshState?.();
        }}
      />
    </div>
  );
};

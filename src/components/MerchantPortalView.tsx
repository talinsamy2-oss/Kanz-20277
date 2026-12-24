import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Store,
  Plus,
  CheckCircle2,
  Wallet,
  Pencil,
  Trash2,
  Settings,
  ScanBarcode,
  Camera,
  Search,
  X,
  ShieldCheck,
  Briefcase,
  FileText,
  Video,
  Sparkles,
  MessageCircle,
  PackageCheck,
  Bike,
  Clock,
  Boxes,
  BarChart3,
  Copy,
} from 'lucide-react';
import { CollapsibleFormSection } from './ui/CollapsibleFormSection';
import { ProductVariantsEditor } from './media/ProductVariantsEditor';
import {
  buildDuplicateProductDraft,
  formatVariantCountLabel,
  getProductDisplayPriceRange,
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
  StoreVendor,
  SupportedCurrencyCode,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import { resolveStoreType } from '../utils/storeThemeEngine';
import {
  WALLET_LABELS,
  formatYER,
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
  resolveItemCategoryLabels,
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
import { BarcodeCameraModal } from './BarcodeCameraModal';
import { DocumentExportModal } from './business/DocumentExportModal';
import { ComprehensiveSalesReportPanel } from './business/ComprehensiveSalesReportPanel';
import { AssortmentMediaControls } from './media/AssortmentMediaControls';
import { WhatsAppGroupSyncModal } from './media/WhatsAppGroupSyncModal';
import {
  RestaurantOrderStationModal,
  getDepartmentIcon,
  resolveStoreOrderPlan,
  type StationStageKey,
} from './merchant/RestaurantOrderStationModal';
import { MerchantInventoryStorageTab } from './merchant/MerchantInventoryStorageTab';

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
    isService: boolean;
  }) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    payload: Partial<ProductItem>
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
  storageRequests = [],
  activeCurrency = 'YER',
  onChangeCurrency,
  onCreateStorageRequest,
  onUpdateStorageRequest,
  onAdjustProductStock,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateStore,
  onUpdateOrderStatus,
  onWithdrawPayout,
  onRefreshState,
  onOpenBusinessPortal,
}) => {
  const isMerchantOrCraft =
    currentUser?.role === 'merchant' || currentUser?.role === 'craftsman';

  const accessibleStores = useMemo(() => {
    if (isMerchantOrCraft) {
      return stores.filter((s) => s.ownerId === currentUser?.id);
    }
    return stores;
  }, [stores, isMerchantOrCraft, currentUser]);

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
    'catalog' | 'inventory_storage' | 'reports'
  >('catalog');
  const [orderStationOpen, setOrderStationOpen] = useState(false);
  const [orderStationInitialStage, setOrderStationInitialStage] =
    useState<StationStageKey>('all');
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'settings' | 'wallet'>('settings');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [whatsappSyncOpen, setWhatsappSyncOpen] = useState(false);
  const [whatsappSyncTab, setWhatsappSyncTab] = useState<'import' | 'export'>('import');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Add Product State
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
  const addFormRef = useRef<HTMLFormElement | null>(null);
  const [initialMinStock, setInitialMinStock] = useState('5');
  const [prodMainCatId, setProdMainCatId] = useState('');
  const [prodSubCatId, setProdSubCatId] = useState('');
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
  const [storeCoverImage, setStoreCoverImage] = useState('');

  // Product Inline Edit & Filter State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProdTitle, setEditProdTitle] = useState('');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdUnitLabel, setEditProdUnitLabel] = useState('وجبة / صنف');
  const [editProdDesc, setEditProdDesc] = useState('');
  const [editProdImage, setEditProdImage] = useState('');
  const [editProdVideoUrl, setEditProdVideoUrl] = useState('');
  const [editProdVariants, setEditProdVariants] = useState<ProductVariant[]>([]);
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
    const nextKey = `${activeStore.id}:${activeStore.name}:${activeStore.description}:${activeStore.governorate}:${activeStore.district}:${activeStore.deliveryMinutes}:${activeStore.isOpen}:${activeStore.storeType || ''}:${activeStore.displayTheme || ''}:${activeStore.displayLayout || ''}:${activeStore.tagline || ''}`;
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
    () => products.filter((p) => p.storeId === activeStore?.id),
    [products, activeStore]
  );

  const storeOrders = useMemo(
    () => orders.filter((o) => o.storeId === activeStore?.id),
    [orders, activeStore]
  );

  const filteredStoreProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return storeProducts;
    return storeProducts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    );
  }, [storeProducts, prodSearch]);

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

  // Live order counts across stages for KPI strip
  const orderStageCounters = useMemo(() => {
    let pendingApproval = 0;
    let inPreparation = 0;
    let readyForPickup = 0;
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
      withDriver,
      delivered,
      issues,
    };
  }, [storeOrders]);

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

  const handleCreateProduct = async (e: React.FormEvent) => {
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
        isService: isSvc,
      });
      setBarcode('');
      setProductImage('');
      setProductVideoUrl('');
      setProductVariants([]);
      setBarcodeNotice(null);
      setTitle('');
      setDescription('');
      setPrice('');
      setNotice('تمت إضافة الصنف وحفظه في قائمة متجرك فوراً.');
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
        coverImage: storeCoverImage.trim() || undefined,
      });
      setSettingsDrawerOpen(false);
      setNotice('تم تحديث بيانات المتجر بنجاح.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات المتجر.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProductEdit = async (productId: string) => {
    if (!editProdTitle.trim() || Number(editProdPrice) <= 0) {
      setErrorNotice('يرجى إدخال اسم وسعر صالحين للصنف.');
      return;
    }
    setSaving(true);
    setNotice('');
    setErrorNotice('');
    try {
      await onUpdateProduct(productId, {
        title: editProdTitle.trim(),
        price: Number(editProdPrice),
        unitLabel: editProdUnitLabel.trim() || 'وجبة / صنف',
        description: editProdDesc.trim(),
        image: editProdImage.trim(),
        videoUrl: editProdVideoUrl.trim(),
        variants: normalizeProductVariants(editProdVariants, Number(editProdPrice)),
      });
      setEditingProductId(null);
      setNotice('تم تعديل بيانات الصنف بنجاح.');
    } catch (err) {
      setErrorNotice(
        err instanceof Error ? err.message : 'تعذر تعديل بيانات الصنف.'
      );
    } finally {
      setSaving(false);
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
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-12" dir="rtl">
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#F2FBF8] border border-[#A7F3D0] text-[#0E7C5B] flex items-center justify-center mx-auto">
            <Store className="w-8 h-8" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#121619]">
              متجرك على منصة كنز اليمن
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

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-6" dir="rtl">
      {/* Header: Clean Store Name, Currency & Actions */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 flex flex-col gap-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs font-semibold text-[#0E7C5B] flex flex-wrap items-center gap-2">
              <span className="whitespace-nowrap">بوابة المتجر والمخزون · {activeTypeMeta.labelAr}</span>
              <span className="font-mono-num px-2.5 py-0.5 rounded-md bg-emerald-50 text-[#065F46] text-[11px] font-bold whitespace-nowrap shrink-0">
                عمولة المنصة {rate}%
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#121619] flex items-center gap-2">
              <span>{activeStore.name}</span>
              {activeStore.verified && (
                <span title="متجر موثق رسمياً" className="shrink-0">
                  <ShieldCheck className="w-6 h-6 text-[#0E7C5B]" />
                </span>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              {activeStore.governorate} · {activeStore.district} ·{' '}
              <span className={activeStore.isOpen ? 'text-[#0E7C5B] font-bold' : 'text-red-600 font-bold'}>
                {activeStore.isOpen ? 'مفتوح لاستقبال الطلبات' : 'مغلق مؤقتاً'}
              </span>{' '}
              · زمن التجهيز:{' '}
              <span className="font-mono-num font-semibold">
                {activeStore.deliveryMinutes ?? 30} دقيقة
              </span>
              {activeStore.tagline ? ` · «${activeStore.tagline}»` : ''}
            </p>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2DFD7]">
          {onChangeCurrency && enabledCurrencies.length > 1 && (
            <select
              aria-label="عملة العرض للتاجر"
              data-testid="merchant-currency-switcher"
              value={currentCurrency}
              onChange={(e) =>
                onChangeCurrency(e.target.value as SupportedCurrencyCode)
              }
              className="h-[44px] px-3 text-xs font-bold bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl cursor-pointer"
            >
              {enabledCurrencies.map((c) => (
                <option key={c} value={c}>
                  {CURRENCY_META[c]?.labelAr || c} ({c})
                </option>
              ))}
            </select>
          )}

          {/* Main Action: Department-Tailored Order Dispatch Station */}
          <button
            type="button"
            onClick={() => openStationToStage('all')}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-extrabold bg-[#0E7C5B] text-white rounded-xl hover:bg-[#0B6449] cursor-pointer shadow-sm transition-all"
          >
            {getDepartmentIcon(orderPlan.iconKey, 'w-5 h-5 text-white')}
            <span>{orderPlan.headerButtonLabelAr}</span>
            {orderStageCounters.pendingApproval > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-mono-num text-xs font-black animate-pulse">
                {orderStageCounters.pendingApproval} جديد
              </span>
            ) : storeOrders.length > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-black/20 text-white font-mono-num text-xs">
                {storeOrders.length}
              </span>
            ) : null}
          </button>

          {/* Hidden Side Drawer Toggle: Settings & Wallet */}
          <button
            type="button"
            onClick={() => {
              setDrawerTab('settings');
              setSettingsDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-bold bg-[#121619] text-white rounded-xl hover:bg-[#272D33] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Settings className="w-4 h-4 text-emerald-400" />
            <span>إعدادات المتجر والمحفظة</span>
          </button>

          {/* WhatsApp Sync */}
          <button
            type="button"
            onClick={() => {
              setWhatsappSyncTab('import');
              setWhatsappSyncOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border border-[#0E7C5B] bg-[#ECFDF5] text-[#065F46] rounded-xl hover:bg-[#D1FAE5] cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#0E7C5B]" />
            <span>مجموعة واتساب</span>
          </button>

          {/* Sales Report PDF */}
          <button
            type="button"
            onClick={() =>
              setExportSpec(
                buildMerchantSalesReportPdfSpec(
                  activeStore,
                  storeOrders,
                  storeProducts
                )
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border border-[#D1CEC5] bg-white text-[#121619] rounded-xl hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#0E7C5B]" />
            <span>تقرير المبيعات PDF</span>
          </button>

          {/* Business Platform Link (If Applicable) */}
          {onOpenBusinessPortal && activeStore.vendorType !== 'craftsman' && (
            <button
              type="button"
              onClick={onOpenBusinessPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-bold border border-[#D1CEC5] bg-white text-[#4B5563] rounded-xl hover:text-[#121619] cursor-pointer"
            >
              <Briefcase className="w-4 h-4" />
              <span>إدارة الأعمال</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Order Lifecycle KPI Strip (Department-Specific Labels - Opens Station to Exact Stage) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => openStationToStage('pending_approval')}
          className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
            orderStageCounters.pendingApproval > 0
              ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-300'
              : 'bg-white border-[#E2DFD7] hover:border-amber-300'
          }`}
        >
          <div className="text-[11px] font-bold text-amber-800 flex items-center justify-between gap-1">
            <span className="leading-snug">{orderPlan.stageMeta.pending_approval.labelAr}</span>
            <Clock className="w-3.5 h-3.5 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-[#121619] font-mono-num mt-1 flex items-baseline justify-between gap-1">
            <span>{orderStageCounters.pendingApproval}</span>
            <span className="text-[11px] text-amber-700 font-bold whitespace-nowrap">
              {orderPlan.stageMeta.pending_approval.shortKpiLabelAr}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openStationToStage('in_preparation')}
          className="p-3.5 rounded-2xl border bg-white border-[#E2DFD7] hover:border-orange-300 text-right transition-all cursor-pointer"
        >
          <div className="text-[11px] font-bold text-orange-800 flex items-center justify-between gap-1">
            <span className="leading-snug">{orderPlan.stageMeta.in_preparation.labelAr}</span>
            <span className="text-orange-600 shrink-0">
              {getDepartmentIcon(orderPlan.iconKey, 'w-3.5 h-3.5')}
            </span>
          </div>
          <div className="text-xl font-extrabold text-orange-900 font-mono-num mt-1 flex items-baseline justify-between gap-1">
            <span>{orderStageCounters.inPreparation}</span>
            <span className="text-[11px] text-orange-700 whitespace-nowrap">
              {orderPlan.stageMeta.in_preparation.shortKpiLabelAr}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openStationToStage('ready_for_pickup')}
          className="p-3.5 rounded-2xl border bg-white border-[#E2DFD7] hover:border-blue-300 text-right transition-all cursor-pointer"
        >
          <div className="text-[11px] font-bold text-blue-800 flex items-center justify-between gap-1">
            <span className="leading-snug">{orderPlan.stageMeta.ready_for_pickup.labelAr}</span>
            <PackageCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-blue-900 font-mono-num mt-1 flex items-baseline justify-between gap-1">
            <span>{orderStageCounters.readyForPickup}</span>
            <span className="text-[11px] text-blue-700 whitespace-nowrap">
              {orderPlan.stageMeta.ready_for_pickup.shortKpiLabelAr}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openStationToStage('with_driver')}
          className="p-3.5 rounded-2xl border bg-white border-[#E2DFD7] hover:border-indigo-300 text-right transition-all cursor-pointer"
        >
          <div className="text-[11px] font-bold text-indigo-800 flex items-center justify-between gap-1">
            <span className="leading-snug">{orderPlan.stageMeta.with_driver.labelAr}</span>
            <Bike className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-indigo-900 font-mono-num mt-1 flex items-baseline justify-between gap-1">
            <span>{orderStageCounters.withDriver}</span>
            <span className="text-[11px] text-indigo-700 whitespace-nowrap">
              {orderPlan.stageMeta.with_driver.shortKpiLabelAr}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openStationToStage('delivered')}
          className="p-3.5 rounded-2xl border bg-white border-[#E2DFD7] hover:border-emerald-300 text-right transition-all cursor-pointer"
        >
          <div className="text-[11px] font-bold text-emerald-800 flex items-center justify-between gap-1">
            <span className="leading-snug">{orderPlan.stageMeta.delivered.labelAr}</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl font-extrabold text-emerald-900 font-mono-num mt-1 flex items-baseline justify-between gap-1">
            <span>{orderStageCounters.delivered}</span>
            <span className="text-[11px] text-emerald-700 whitespace-nowrap">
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
          className="p-3.5 rounded-2xl border bg-white border-[#E2DFD7] hover:border-[#0E7C5B] text-right transition-all cursor-pointer"
        >
          <div className="text-[11px] font-bold text-[#0E7C5B] flex items-center justify-between">
            <span>الأرباح والمحفظة</span>
            <Wallet className="w-3.5 h-3.5" />
          </div>
          <div className="text-base font-extrabold text-[#0E7C5B] font-mono-num mt-1 truncate">
            {fmtPrice(storeOwner?.walletBalance || totalNetEarnings)}
          </div>
        </button>
      </div>

      {/* Merchant Workspace Tabs: Catalog | Inventory & Storage | Sales Reports */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-1.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMerchantTab('catalog')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            merchantTab === 'catalog'
              ? 'bg-[#0E7C5B] text-white'
              : 'text-[#4B5563] hover:bg-[#F7F6F2]'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>الأصناف والطلبات</span>
        </button>
        <button
          type="button"
          data-testid="merchant-inventory-tab"
          onClick={() => setMerchantTab('inventory_storage')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            merchantTab === 'inventory_storage'
              ? 'bg-[#0E7C5B] text-white'
              : 'text-[#4B5563] hover:bg-[#F7F6F2]'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>المخزون وطلبات التخزين</span>
        </button>
        <button
          type="button"
          data-testid="merchant-reports-tab"
          onClick={() => setMerchantTab('reports')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            merchantTab === 'reports'
              ? 'bg-[#0E7C5B] text-white'
              : 'text-[#4B5563] hover:bg-[#F7F6F2]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>تقارير المبيعات الشاملة</span>
        </button>
      </div>

      {errorNotice && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-sm font-medium rounded-xl"
        >
          {errorNotice}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="p-3.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-sm font-medium rounded-xl"
        >
          {notice}
        </div>
      )}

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

      {/* Main Page View: Direct Products & Assortment Grid (أصناف المتجر فقط) */}
      {merchantTab === 'catalog' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Add Product / Dish / Service Form */}
        <div className="lg:col-span-5">
          <form
            ref={addFormRef}
            onSubmit={handleCreateProduct}
            className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-center gap-2 border-b border-[#E2DFD7] pb-3.5">
              <Plus className="w-5 h-5 text-[#0E7C5B]" />
              <h2 className="text-base font-bold text-[#121619]">
                إضافة{' '}
                {activeStore.vendorType === 'craftsman'
                  ? 'خدمة مهنية جديدة'
                  : 'صنف / وجبة جديدة'}
              </h2>
            </div>

            <div>
              <label
                htmlFor="prod-title"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                اسم الصنف أو الوجبة أو الخدمة
              </label>
              <input
                id="prod-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: مندي لحم بلدي فاخر / وجبة عائلية"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div>
              <label
                htmlFor="prod-price"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                السعر (ريال يمني)
              </label>
              <input
                id="prod-price"
                type="number"
                required
                min={100}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="4500"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>

            <div className="space-y-2.5">
              {/* Barcode Camera Scan & DB Recall (Collapsible) */}
              <CollapsibleFormSection
                title="باركود الصنف واستدعاء البيانات"
                icon={<ScanBarcode className="w-4 h-4" />}
                summary={barcode ? `باركود: ${barcode}` : 'اختياري · مسح بالكاميرا أو استدعاء من الدليل'}
                defaultOpen={Boolean(barcode)}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="prod-barcode"
                    className="text-xs font-semibold text-[#4B5563]"
                  >
                    رقم الباركود
                  </label>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 bg-[#121619] text-white text-xs font-semibold rounded-xl hover:bg-[#272D33] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>مسح بالكاميرا</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    id="prod-barcode"
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="امسح أو أدخل رقم الباركود..."
                    className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                  <button
                    type="button"
                    disabled={barcodeLookupBusy || !barcode.trim()}
                    onClick={() => lookupBarcode(barcode)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{barcodeLookupBusy ? 'بحث...' : 'استدعاء'}</span>
                  </button>
                </div>

                {barcodeNotice && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-xs font-medium ${
                      barcodeNotice.type === 'found'
                        ? 'bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449]'
                        : 'bg-[#FAF9F6] border border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {barcodeNotice.text}
                  </div>
                )}
              </CollapsibleFormSection>

              {/* Secondary Stock / Unit / Category Options (Collapsible) */}
              <CollapsibleFormSection
                title="خيارات إضافية (الوحدة، المخزون والتصنيف)"
                icon={<Boxes className="w-4 h-4" />}
                summary={[
                  unitLabel ? `الوحدة: ${unitLabel}` : '',
                  activeStore.vendorType !== 'craftsman' ? `كمية: ${initialStockQty || 0}` : '',
                  prodMainCatId
                    ? mainCategories.find((c) => c.id === prodMainCatId)?.name
                    : 'تصنيف تلقائي',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="prod-unit"
                      className="block text-xs font-semibold text-[#121619] mb-1.5"
                    >
                      الوحدة / المقاس
                    </label>
                    <input
                      id="prod-unit"
                      type="text"
                      value={unitLabel}
                      onChange={(e) => setUnitLabel(e.target.value)}
                      placeholder="نفر / وجبة / قطعة"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  {activeStore.vendorType !== 'craftsman' && (
                    <>
                      <div>
                        <label
                          htmlFor="prod-stock-qty"
                          className="block text-xs font-semibold text-[#121619] mb-1.5"
                        >
                          الكمية الافتتاحية بالمخزون
                        </label>
                        <input
                          id="prod-stock-qty"
                          type="number"
                          min={0}
                          value={initialStockQty}
                          onChange={(e) => setInitialStockQty(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="prod-min-stock"
                          className="block text-xs font-semibold text-[#121619] mb-1.5"
                        >
                          حد التنبيه لنفاد المخزون
                        </label>
                        <input
                          id="prod-min-stock"
                          type="number"
                          min={0}
                          value={initialMinStock}
                          onChange={(e) => setInitialMinStock(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                        />
                      </div>
                    </>
                  )}
                </div>

                {mainCategories.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="prod-main-cat"
                        className="block text-xs font-semibold text-[#121619] mb-1.5"
                      >
                        القسم الرئيسي للصنف
                      </label>
                      <select
                        id="prod-main-cat"
                        value={prodMainCatId}
                        onChange={(e) => {
                          setProdMainCatId(e.target.value);
                          setProdSubCatId('');
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                      >
                        <option value="">تلقائي (قسم المتجر)</option>
                        {mainCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="prod-sub-cat"
                        className="block text-xs font-semibold text-[#121619] mb-1.5"
                      >
                        القسم الفرعي للصنف
                      </label>
                      <select
                        id="prod-sub-cat"
                        value={prodSubCatId}
                        onChange={(e) => setProdSubCatId(e.target.value)}
                        disabled={prodSubCategories.length === 0}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl disabled:bg-[#F7F6F2]"
                      >
                        <option value="">
                          {prodSubCategories.length > 0
                            ? 'بدون قسم فرعي'
                            : 'لا توجد أقسام فرعية'}
                        </option>
                        {prodSubCategories.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </CollapsibleFormSection>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="prod-desc"
                  className="block text-xs font-semibold text-[#121619]"
                >
                  وصف الصنف أو المكونات
                </label>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleAiAssistProduct}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#0E7C5B]/15 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiLoading ? 'جاري التوليد...' : 'توليد وصف بالذكاء الاصطناعي'}</span>
                </button>
              </div>
              <textarea
                id="prod-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="المكونات، بهارات التتبيل، طريقة التقديم، أو مواصفات التنفيذ..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D1CEC5] rounded-xl"
              />
              {aiPromoHint && (
                <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <strong className="block mb-0.5">مقترح ترويجي:</strong>
                  <span>{aiPromoHint}</span>
                </div>
              )}
            </div>

            {/* Media Controls */}
            <AssortmentMediaControls
              subjectType="product"
              itemTitle={title}
              itemDescription={description}
              itemPrice={Number(price) || undefined}
              imageValue={productImage}
              onImageChange={setProductImage}
              videoValue={productVideoUrl}
              onVideoChange={setProductVideoUrl}
              onErrorToast={(msg) => setErrorNotice(msg)}
            />

            {/* Product Sizes / Weights / Options */}
            <ProductVariantsEditor
              variants={productVariants}
              onChange={setProductVariants}
              fallbackPrice={Number(price) || 0}
              onErrorToast={(msg) => setErrorNotice(msg)}
            />

            {Number(price) > 0 && (
              <div className="pt-3 border-t border-[#E2DFD7] text-xs space-y-1.5">
                <div className="flex justify-between text-[#4B5563]">
                  <span>عمولة المنصة ({rate}%)</span>
                  <span className="font-mono-num">
                    {formatYER(Math.round((Number(price) * rate) / 100))}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#0E7C5B]">
                  <span>صافي ربحك بعد العمولة</span>
                  <span className="font-mono-num">
                    {formatYER(
                      Number(price) - Math.round((Number(price) * rate) / 100)
                    )}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] py-3 bg-[#0E7C5B] text-white text-sm font-extrabold rounded-xl hover:bg-[#0B6449] cursor-pointer shadow-xs transition-colors"
            >
              {saving ? 'جاري الحفظ...' : 'نشر الصنف في المتجر'}
            </button>
          </form>
        </div>

        {/* Right Column: Published Products / Assortment CRUD List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <ScanBarcode className="w-5 h-5 text-[#0E7C5B]" />
                  <span>أصناف المتجر المنشورة ({filteredStoreProducts.length})</span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  قائمة الأصناف المعروضة حالياً لعملائك للطلب المباشر
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو الباركود..."
                    className="w-full pr-8 pl-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>
            </div>

            {filteredStoreProducts.length === 0 ? (
              <p className="text-sm text-[#4B5563] py-8 text-center">
                لا توجد أصناف مطابقة لبحثك في متجرك.
              </p>
            ) : (
              <div className="divide-y divide-[#E2DFD7]">
                {filteredStoreProducts.map((p) => {
                  const isEditing = editingProductId === p.id;
                  return (
                    <div key={p.id} className="py-3.5 space-y-2">
                      {isEditing ? (
                        <div className="p-4 bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl space-y-3.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-semibold text-[#4B5563] mb-1">اسم الصنف</label>
                              <input
                                type="text"
                                value={editProdTitle}
                                onChange={(e) => setEditProdTitle(e.target.value)}
                                placeholder="اسم الصنف"
                                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#4B5563] mb-1">السعر (ر.ي)</label>
                              <input
                                type="number"
                                value={editProdPrice}
                                onChange={(e) => setEditProdPrice(e.target.value)}
                                placeholder="السعر"
                                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-[#4B5563] mb-1">الوحدة</label>
                              <input
                                type="text"
                                value={editProdUnitLabel}
                                onChange={(e) => setEditProdUnitLabel(e.target.value)}
                                placeholder="الوحدة"
                                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block font-semibold text-[#4B5563] mb-1">وصف الصنف</label>
                            <textarea
                              rows={2}
                              value={editProdDesc}
                              onChange={(e) => setEditProdDesc(e.target.value)}
                              placeholder="وصف الصنف..."
                              className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                            />
                          </div>
                          <AssortmentMediaControls
                            key={`merchant-edit-media-${p.id}`}
                            subjectType="product"
                            itemTitle={editProdTitle}
                            itemDescription={editProdDesc}
                            itemCategory={resolveItemCategoryLabels(p, categories).mainName}
                            itemPrice={Number(editProdPrice) || undefined}
                            imageValue={editProdImage}
                            onImageChange={setEditProdImage}
                            videoValue={editProdVideoUrl}
                            onVideoChange={setEditProdVideoUrl}
                            defaultVideoExpanded
                            compact
                            onErrorToast={(msg) => setErrorNotice(msg)}
                          />
                          <ProductVariantsEditor
                            key={`merchant-edit-variants-${p.id}`}
                            variants={editProdVariants}
                            onChange={setEditProdVariants}
                            fallbackPrice={Number(editProdPrice) || p.price}
                            defaultOpen={editProdVariants.length > 0}
                            onErrorToast={(msg) => setErrorNotice(msg)}
                          />
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSaveProductEdit(p.id)}
                              className="min-h-[40px] px-4 py-1.5 text-xs font-bold bg-[#0E7C5B] text-white rounded-xl cursor-pointer"
                            >
                              {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProductId(null)}
                              className="min-h-[40px] px-4 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-xl text-[#4B5563] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-3 min-w-0">
                            {p.image && (
                              <img
                                src={p.image}
                                alt={p.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-xl object-cover border border-[#E2DFD7] shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-[#121619] flex items-center gap-1.5">
                                <span className="truncate">{p.title}</span>
                                {p.videoUrl && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#0E7C5B] text-[10px] font-bold shrink-0">
                                    <Video className="w-3 h-3" />
                                    فيديو
                                  </span>
                                )}
                                {p.variants && p.variants.length > 0 && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold shrink-0">
                                    {formatVariantCountLabel(p.variants)}
                                  </span>
                                )}
                                {p.moderationStatus && p.moderationStatus !== 'approved' && (
                                  <span
                                    data-testid={`merchant-product-mod-status-${p.id}`}
                                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                      p.moderationStatus === 'rejected'
                                        ? 'bg-red-50 text-red-700 border border-red-200'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    {p.moderationStatus === 'pending_review'
                                      ? 'قيد مراجعة الرقابة'
                                      : p.moderationStatus === 'quarantined'
                                        ? 'معزول مؤقتاً'
                                        : 'مرفوض من النشر'}
                                  </span>
                                )}
                              </div>
                              {p.moderationStatus &&
                                p.moderationStatus !== 'approved' &&
                                p.moderationReason && (
                                  <div className="text-[11px] text-amber-800 font-semibold mt-0.5">
                                    سبب الرقابة: {p.moderationReason}
                                  </div>
                                )}
                              <div className="text-xs text-[#4B5563] mt-0.5">
                                {resolveItemCategoryLabels(p, categories).mainName} · {p.unitLabel} ·{' '}
                                <span className={p.inStock ? 'text-[#0E7C5B] font-bold' : 'text-red-600 font-bold'}>
                                  {p.inStock ? 'متوفر للطلب' : 'نفذت الكمية'}
                                </span>
                                {!p.isService && (
                                  <span className="font-mono-num text-[#121619] mr-1.5">
                                    · المخزون: {p.stockQty ?? 0}
                                  </span>
                                )}
                                {p.barcode && (
                                  <span className="font-mono-num text-[#0E7C5B] mr-1.5">
                                    · باركود: {p.barcode}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-extrabold text-[#121619] text-base">
                              {(() => {
                                const pr = getProductDisplayPriceRange(p);
                                return pr.hasRange
                                  ? `${fmtPrice(pr.min)} – ${fmtPrice(pr.max)}`
                                  : fmtPrice(pr.min);
                              })()}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProduct(p.id, { inStock: !p.inStock })
                              }
                              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] whitespace-nowrap cursor-pointer"
                            >
                              {p.inStock ? 'إيقاف مؤقت' : 'تفعيل'}
                            </button>
                            <button
                              type="button"
                              title="نسخ كحجم أو مقاس آخر"
                              aria-label={`نسخ ${p.title} كحجم أو مقاس آخر`}
                              onClick={() => {
                                const draft = buildDuplicateProductDraft(p);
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
                                setNotice('تم نسخ بيانات الصنف والصورة — غيّر الحجم أو المقاس والسعر ثم اضغط نشر.');
                                addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#0E7C5B] hover:bg-[#E6F4EF] rounded-lg cursor-pointer"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`تعديل ${p.title}`}
                              onClick={() => {
                                setEditingProductId(p.id);
                                setEditProdTitle(p.title);
                                setEditProdPrice(String(p.price));
                                setEditProdUnitLabel(p.unitLabel || 'وجبة / صنف');
                                setEditProdDesc(p.description || '');
                                setEditProdImage(p.image || '');
                                setEditProdVideoUrl(p.videoUrl || '');
                                setEditProdVariants(p.variants ? [...p.variants] : []);
                              }}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#4B5563] hover:text-[#121619] hover:bg-[#F7F6F2] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`حذف ${p.title}`}
                              onClick={() => onDeleteProduct(p.id)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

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

      {/* Hidden Side Drawer for Store Settings & Wallet */}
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
            <div className="px-5 sm:px-6 py-4 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Settings className="w-5 h-5 text-[#0E7C5B] shrink-0" />
                <h2 className="text-base sm:text-lg font-extrabold text-[#121619] truncate">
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

            {/* Drawer Tabs */}
            <div className="px-5 sm:px-6 py-2.5 border-b border-[#E2DFD7] bg-white flex items-center gap-2 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDrawerTab('settings')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                  drawerTab === 'settings'
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-[#F7F6F2] text-[#4B5563] hover:bg-[#E2DFD7]'
                }`}
              >
                إعدادات المتجر
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('wallet')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                  drawerTab === 'wallet'
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-[#F7F6F2] text-[#4B5563] hover:bg-[#E2DFD7]'
                }`}
              >
                المحفظة والأرباح
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
              {/* Drawer Tab 1: Store Settings & 1-Click Template Packs */}
              {drawerTab === 'settings' && (
                <form onSubmit={handleSaveStoreSettings} className="space-y-5 text-xs">
                  <div className="space-y-4">
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1.5">اسم المتجر / الورشة</label>
                      <input
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-[#121619] mb-1.5">المحافظة</label>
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
                        <label className="block font-semibold text-[#121619] mb-1.5">المديرية</label>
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

              {/* Drawer Tab 2: Wallet & Payout */}
              {drawerTab === 'wallet' && (
                <div className="space-y-4">
                  {storeOwner ? (
                    <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3.5">
                      <h3 className="text-sm font-bold text-[#121619]">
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
                          className="px-4 py-2 bg-[#121619] text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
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
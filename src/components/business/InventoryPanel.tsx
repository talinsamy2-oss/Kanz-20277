import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Barcode,
  Camera,
  CheckCircle2,
  Copy,
  FileDown,
  Image as ImageIcon,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  BarcodeCatalogItem,
  PlatformCategory,
  ProductItem,
  ProductUnitConversion,
  ProductVariant,
  StockMovementType,
} from '../../types/platform';
import {
  generateOperationId,
  hasStorePermission,
} from '../../utils/businessEngine';
import { lookupBarcodeInCatalog, normalizeBarcode } from '../../utils/catalogBarcode';
import { formatYER } from '../../utils/commissionEngine';
import { getMainCategories, getSubCategories } from '../../utils/categoryEngine';
import { buildInventoryReportPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { buildWhatsAppLowStockReminderUrl } from '../../utils/merchantActionHelpers';
import { BarcodeCameraModal } from '../BarcodeCameraModal';
import { DocumentExportModal } from './DocumentExportModal';
import { AssortmentMediaControls } from '../media/AssortmentMediaControls';
import { ProductVariantsEditor } from '../media/ProductVariantsEditor';
import { WhatsAppGroupSyncModal } from '../media/WhatsAppGroupSyncModal';
import { merchantCatalogAiLib } from '../../lib/ai/merchantCatalogAiLib';
import { CollapsibleFormSection } from '../ui/CollapsibleFormSection';
import {
  buildDuplicateProductDraft,
  formatVariantCountLabel,
  getProductDisplayPriceRange,
  normalizeProductVariants,
} from '../../utils/productVariants';
import type { BusinessCommonProps } from './businessTypes';

interface InventoryPanelProps extends BusinessCommonProps {
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
  }) => Promise<PlatformCategory | void | undefined>;
}

const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  purchase: 'شراء / توريد',
  sale: 'بيع / صرف',
  return: 'مرتجع',
  damage: 'تلف / عجز',
  adjustment: 'تسوية مخزنية',
  stocktake: 'جرد فعلي',
  transfer: 'تحويل خارجي',
};

export const InventoryPanel: React.FC<InventoryPanelProps> = ({
  workspace,
  categories,
  isOnline,
  onRefresh,
  onApiRequest,
  onQueueOffline,
  onCreateCategory,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, stockMovements, contacts, storeRole, permissions } = workspace;
  const memberAccess = useMemo(
    () => ({
      storeRole: storeRole === 'platform_admin' ? ('owner' as const) : storeRole,
      permissions,
      active: true,
    }),
    [storeRole, permissions]
  );

  const canManageInventory = hasStorePermission(memberAccess, 'manage_inventory');
  const canAdjustStock = hasStorePermission(memberAccess, 'adjust_stock');
  const canCreateCat = hasStorePermission(memberAccess, 'manage_store_categories');

  const [subTab, setSubTab] = useState<'products' | 'movements'>('products');
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [movSearch, setMovSearch] = useState('');
  const [movTypeFilter, setMovTypeFilter] = useState<'all' | StockMovementType>('all');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [whatsappSyncOpen, setWhatsappSyncOpen] = useState(false);
  const [whatsappSyncTab, setWhatsappSyncTab] = useState<'import' | 'export'>('import');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Product Form State
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [barcode, setBarcode] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [baseUnit, setBaseUnit] = useState('قطعة');
  const [initialStockQty, setInitialStockQty] = useState('0');
  const [minStock, setMinStock] = useState(
    String(store.businessSettings?.lowStockThresholdDefault ?? 5)
  );
  const [supplierId, setSupplierId] = useState('');
  const [categoryId, setCategoryId] = useState(store.categoryId || '');
  const [subCategoryId, setSubCategoryId] = useState(store.subCategoryId || '');
  const [productImage, setProductImage] = useState('');
  const [productVideoUrl, setProductVideoUrl] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState<'image' | 'video' | null>(null);
  const [unitConversions, setUnitConversions] = useState<ProductUnitConversion[]>([]);
  const [productVariants, setProductVariants] = useState<ProductVariant[]>([]);
  const [scannerTarget, setScannerTarget] = useState<
    'form' | 'search' | { unitIdx: number } | null
  >(null);
  const [barcodeLookupBusy, setBarcodeLookupBusy] = useState(false);
  const [barcodeNotice, setBarcodeNotice] = useState<{
    type: 'found' | 'new';
    text: string;
  } | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [aiDescLoading, setAiDescLoading] = useState(false);
  const [aiPromoHint, setAiPromoHint] = useState('');

  // Quick category add inside product form
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newMainCatName, setNewMainCatName] = useState('');
  const [newSubCatName, setNewSubCatName] = useState('');

  // Stock Movement Form State
  const [movOpen, setMovOpen] = useState(false);
  const [movProductId, setMovProductId] = useState('');
  const [movType, setMovType] = useState<StockMovementType>('adjustment');
  const [movQty, setMovQty] = useState('1');
  const [movDirection, setMovDirection] = useState<'in' | 'out'>('in');
  const [movUnitName, setMovUnitName] = useState('');
  const [movReason, setMovReason] = useState('');
  const [savingMov, setSavingMov] = useState(false);

  const mainCategories = useMemo(
    () =>
      getMainCategories(categories, {
        activeOnly: true,
        vendorType: store.vendorType,
      }),
    [categories, store.vendorType]
  );
  const subCategories = useMemo(
    () => getSubCategories(categories, categoryId, { activeOnly: true }),
    [categories, categoryId]
  );

  const suppliers = useMemo(
    () =>
      contacts.filter(
        (c) => c.active && (c.contactType === 'supplier' || c.contactType === 'both')
      ),
    [contacts]
  );

  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return physicalProducts.filter((p) => {
      if (onlyLowStock) {
        const qty = Math.round(p.stockQty ?? 0);
        const min = Math.round(p.minStock ?? 5);
        if (qty > min) return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [physicalProducts, search, onlyLowStock]);

  const lowStockItems = useMemo(
    () =>
      physicalProducts
        .filter((p) => {
          const qty = Math.round(p.stockQty ?? 0);
          const min = Math.round(p.minStock ?? 5);
          return qty <= min;
        })
        .map((p) => ({
          title: p.title,
          stockQty: Math.round(p.stockQty ?? 0),
          minStock: Math.round(p.minStock ?? 5),
          baseUnit: p.baseUnit || 'قطعة',
        })),
    [physicalProducts]
  );

  const lowStockWhatsAppUrl = useMemo(
    () =>
      buildWhatsAppLowStockReminderUrl({
        phone: suppliers[0]?.phone,
        storeName: store.name,
        items: lowStockItems,
      }),
    [suppliers, store.name, lowStockItems]
  );

  const filteredMovements = useMemo(() => {
    const q = movSearch.trim().toLowerCase();
    return stockMovements.filter((m) => {
      if (movTypeFilter !== 'all' && m.movementType !== movTypeFilter) return false;
      if (!q) return true;
      return (
        m.productTitle.toLowerCase().includes(q) ||
        (m.reason || '').toLowerCase().includes(q) ||
        m.createdByName.toLowerCase().includes(q)
      );
    });
  }, [stockMovements, movSearch, movTypeFilter]);

  const applySharedBarcodeItem = (item: BarcodeCatalogItem) => {
    setBarcode(item.barcode);
    setTitle(item.title);
    if (item.description) setDescription(item.description);
    if (item.unitLabel) setBaseUnit(item.unitLabel);
    if (item.image) setProductImage(item.image);
    if (item.videoUrl) setProductVideoUrl(item.videoUrl);
    if (!price.trim() && item.defaultPrice) {
      setPrice(String(item.defaultPrice));
    }
    if (item.categoryId) {
      setCategoryId(item.categoryId);
      setSubCategoryId(item.subCategoryId || '');
    } else if (item.category) {
      const matchedMain = categories.find(
        (c) => !c.parentId && c.name.trim() === item.category.trim()
      );
      if (matchedMain) {
        setCategoryId(matchedMain.id);
        if (item.subCategory) {
          const matchedSub = categories.find(
            (c) =>
              c.parentId === matchedMain.id &&
              c.name.trim() === item.subCategory!.trim()
          );
          if (matchedSub) setSubCategoryId(matchedSub.id);
        }
      }
    }
  };

  const handleBarcodeLookup = async (rawCode: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;
    setBarcode(clean);
    setBarcodeLookupBusy(true);
    setBarcodeNotice(null);
    try {
      const res = await fetch(`/api/barcodes/${encodeURIComponent(clean)}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as {
          found: boolean;
          item?: BarcodeCatalogItem;
        };
        if (data.found && data.item) {
          applySharedBarcodeItem(data.item);
          setBarcodeNotice({
            type: 'found',
            text: 'تم استدعاء البيانات الأساسية للصنف من دليل الباركود العام (بينما يظل المخزون وسعر الشراء خاصين بمتجرك فقط).',
          });
          return;
        }
      }
      const localMatch = lookupBarcodeInCatalog(clean, [], products);
      if (localMatch) {
        applySharedBarcodeItem(localMatch);
        setBarcodeNotice({
          type: 'found',
          text: 'تم استدعاء بيانات الصنف الأساسية من الباركود، بينما يظل المخزون والتكلفة معزولين لمتجرك.',
        });
        return;
      }
      setBarcodeNotice({
        type: 'new',
        text: `الباركود (${clean}) جديد — أدخل بيانات الصنف الأساسية لتسهيل إضافته للبقية مع حفظ مخزونك وسعرك بشكل خاص.`,
      });
    } catch {
      const localMatch = lookupBarcodeInCatalog(clean, [], products);
      if (localMatch) {
        applySharedBarcodeItem(localMatch);
        setBarcodeNotice({
          type: 'found',
          text: 'تم استدعاء بيانات الصنف الأساسية محلياً عبر الباركود.',
        });
      } else {
        setBarcodeNotice({
          type: 'new',
          text: `الباركود (${clean}) جديد — أكمل البيانات الأساسية وسيتم حفظها في دليل الباركود العام.`,
        });
      }
    } finally {
      setBarcodeLookupBusy(false);
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setBarcode('');
    setSku('');
    setPrice('');
    setPurchasePrice('');
    setBaseUnit('قطعة');
    setInitialStockQty('0');
    setMinStock(String(store.businessSettings?.lowStockThresholdDefault ?? 5));
    setSupplierId('');
    setCategoryId(store.categoryId || '');
    setSubCategoryId(store.subCategoryId || '');
    setProductImage('');
    setProductVideoUrl('');
    setUnitConversions([]);
    setProductVariants([]);
    setBarcodeNotice(null);
    setFormOpen(true);
  };

  const openEditForm = (p: ProductItem) => {
    setEditingId(p.id);
    setTitle(p.title);
    setDescription(p.description || '');
    setBarcode(p.barcode || '');
    setSku(p.sku || '');
    setPrice(String(p.price));
    setPurchasePrice(p.purchasePrice !== undefined ? String(p.purchasePrice) : '');
    setBaseUnit(p.baseUnit || p.unitLabel || 'قطعة');
    setMinStock(String(p.minStock ?? 5));
    setSupplierId(p.supplierId || '');
    setCategoryId(p.categoryId || store.categoryId || '');
    setSubCategoryId(p.subCategoryId || '');
    setProductImage(p.image || '');
    setProductVideoUrl(p.videoUrl || '');
    setUnitConversions(p.unitConversions || []);
    setProductVariants(p.variants ? [...p.variants] : []);
    setBarcodeNotice(null);
    setFormOpen(true);
  };

  const openDuplicateForm = (p: ProductItem) => {
    const draft = buildDuplicateProductDraft(p);
    setEditingId(null);
    setTitle(draft.title);
    setDescription(draft.description);
    setBarcode('');
    setSku('');
    setPrice(draft.price);
    setPurchasePrice(draft.purchasePrice);
    setBaseUnit(draft.unitLabel);
    setInitialStockQty('0');
    setMinStock(String(p.minStock ?? store.businessSettings?.lowStockThresholdDefault ?? 5));
    setSupplierId(p.supplierId || '');
    setCategoryId(draft.categoryId || store.categoryId || '');
    setSubCategoryId(draft.subCategoryId || '');
    setProductImage(draft.image);
    setProductVideoUrl(draft.videoUrl);
    setUnitConversions([]);
    setProductVariants([]);
    setBarcodeNotice(null);
    setFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(price) <= 0) {
      onErrorToast('أدخل اسم الصنف وسعر البيع الصحيح.');
      return;
    }
    setSavingProduct(true);
    try {
      const cleanConversions = unitConversions.filter(
        (u) => u.unitName.trim() && Number(u.factorToBase) >= 2
      );
      if (editingId) {
        await onApiRequest(`/api/business/${store.id}/products/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || undefined,
            barcode: barcode.trim() || undefined,
            sku: sku.trim() || undefined,
            price: Math.round(Number(price)),
            purchasePrice:
              purchasePrice.trim() !== '' ? Math.round(Number(purchasePrice)) : undefined,
            baseUnit: baseUnit.trim() || 'قطعة',
            minStock: Math.max(0, Math.round(Number(minStock) || 0)),
            supplierId: supplierId || undefined,
            categoryId: categoryId || undefined,
            subCategoryId: subCategoryId || undefined,
            image: productImage.trim(),
            videoUrl: productVideoUrl.trim(),
            unitConversions: cleanConversions,
            variants: normalizeProductVariants(productVariants, Math.round(Number(price))),
          }),
        });
        onSuccessToast('تم تحديث بيانات الصنف وصوره بنجاح.');
      } else {
        await onApiRequest(`/api/business/${store.id}/products`, {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || undefined,
            barcode: barcode.trim() || undefined,
            sku: sku.trim() || undefined,
            price: Math.round(Number(price)),
            purchasePrice:
              purchasePrice.trim() !== '' ? Math.round(Number(purchasePrice)) : undefined,
            baseUnit: baseUnit.trim() || 'قطعة',
            initialStockQty: Math.max(0, Math.round(Number(initialStockQty) || 0)),
            minStock: Math.max(0, Math.round(Number(minStock) || 0)),
            supplierId: supplierId || undefined,
            categoryId: categoryId || undefined,
            subCategoryId: subCategoryId || undefined,
            image: productImage.trim() || undefined,
            videoUrl: productVideoUrl.trim() || undefined,
            unitConversions: cleanConversions,
            variants: (() => {
              const clean = normalizeProductVariants(productVariants, Math.round(Number(price)));
              return clean.length > 0 ? clean : undefined;
            })(),
          }),
        });
        onSuccessToast('تمت إضافة الصنف ووسائطه إلى المخزون الموحد بنجاح.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حفظ الصنف.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!onCreateCategory) return;
    try {
      let targetParent = categoryId;
      if (newMainCatName.trim()) {
        const createdMain = await onCreateCategory({
          name: newMainCatName.trim(),
          parentId: null,
          vendorType: store.vendorType,
        });
        if (createdMain?.id) {
          targetParent = createdMain.id;
          setCategoryId(createdMain.id);
        }
      }
      if (newSubCatName.trim() && targetParent) {
        const createdSub = await onCreateCategory({
          name: newSubCatName.trim(),
          parentId: targetParent,
          vendorType: store.vendorType,
        });
        if (createdSub?.id) setSubCategoryId(createdSub.id);
      }
      setNewMainCatName('');
      setNewSubCatName('');
      setNewCatOpen(false);
      onSuccessToast('تمت إضافة القسم وربطه بالصنف.');
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إنشاء القسم.');
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProd = physicalProducts.find((p) => p.id === movProductId);
    if (!targetProd) {
      onErrorToast('اختر الصنف أولاً.');
      return;
    }
    const cleanQty = Math.max(1, Math.round(Number(movQty) || 0));
    if (!movReason.trim()) {
      onErrorToast('أدخل سبب الحركة المخزنية للتوثيق.');
      return;
    }
    const payload = {
      productId: targetProd.id,
      movementType: movType,
      unitQty: cleanQty,
      unitName: movUnitName || targetProd.baseUnit || 'قطعة',
      direction: movType === 'adjustment' ? movDirection : undefined,
      reason: movReason.trim(),
      operationId: generateOperationId('stk'),
    };

    if (!isOnline) {
      onQueueOffline(
        store.id,
        'stock_movement',
        `/api/business/${store.id}/stock-movements`,
        payload,
        `حركة مخزون: ${targetProd.title}`
      );
      setMovOpen(false);
      return;
    }

    setSavingMov(true);
    try {
      await onApiRequest(`/api/business/${store.id}/stock-movements`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccessToast('تم تسجيل حركة المخزون وتحديث الرصيد الموحد.');
      setMovOpen(false);
      setMovReason('');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تسجيل حركة المخزون.');
    } finally {
      setSavingMov(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7]">
            <button
              type="button"
              onClick={() => setSubTab('products')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                subTab === 'products'
                  ? 'bg-white text-[#121619] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              الأصناف والوحدات ({physicalProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('movements')}
              className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                subTab === 'movements'
                  ? 'bg-white text-[#121619] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              سجل حركات المخزون ({stockMovements.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageInventory && (
              <button
                type="button"
                onClick={() => {
                  setWhatsappSyncTab('import');
                  setWhatsappSyncOpen(true);
                }}
                className="min-h-[42px] px-3 py-2 border border-[#0E7C5B]/40 bg-[#ECFDF5] text-[#065F46] text-xs font-bold rounded-xl hover:bg-[#D1FAE5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#0E7C5B]" />
                <span>استيراد واتساب</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setExportSpec(
                  buildInventoryReportPdfSpec(store, physicalProducts, stockMovements)
                )
              }
              className="min-h-[42px] px-3 py-2 border border-[#D1CEC5] bg-white text-[#121619] text-xs font-semibold rounded-xl hover:bg-[#FAF9F6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-[#0E7C5B]" />
              <span>تقرير PDF</span>
            </button>
            {canAdjustStock && (
              <button
                type="button"
                onClick={() => {
                  setMovProductId(physicalProducts[0]?.id || '');
                  setMovUnitName('');
                  setMovQty('1');
                  setMovReason('');
                  setMovOpen(true);
                }}
                className="min-h-[42px] px-3.5 py-2 border border-[#D1CEC5] bg-white text-[#121619] text-xs font-semibold rounded-xl hover:bg-[#FAF9F6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ArrowDownUp className="w-4 h-4 text-[#0E7C5B]" />
                <span>حركة مخزون</span>
              </button>
            )}
            {canManageInventory && (
              <button
                type="button"
                onClick={openCreateForm}
                className="min-h-[42px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة صنف</span>
              </button>
            )}
          </div>
        </div>

        {subTab === 'products' ? (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[220px] flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="بحث باسم الصنف أو الباركود أو SKU..."
                    className="w-full min-h-[44px] pr-9 pl-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerTarget('search')}
                  aria-label="بحث عن صنف بمسح الباركود بكاميرا الهاتف"
                  title="بحث بكاميرا الهاتف"
                  className="min-h-[44px] px-3 bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Camera className="w-4 h-4 text-[#10B981]" />
                  <span className="hidden sm:inline">بحث بالكاميرا</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setOnlyLowStock((prev) => !prev)}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  onlyLowStock
                    ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                    : 'bg-white border-[#D1CEC5] text-[#4B5563]'
                }`}
              >
                تنبيهات الحد الأدنى فقط{lowStockItems.length > 0 ? ` (${lowStockItems.length})` : ''}
              </button>
              {lowStockWhatsAppUrl && (
                <a
                  href={lowStockWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="inventory-low-stock-whatsapp"
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#86EFAC] bg-[#F0FDF4] text-[#15803D] inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>تنبيه نقص واتساب</span>
                </a>
              )}
            </div>

            {/* Mobile Product Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {filteredProducts.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                  لا توجد أصناف مطابقة للعرض.
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const qty = Math.round(p.stockQty ?? 0);
                  const min = Math.round(p.minStock ?? 5);
                  const isLow = qty <= min;
                  return (
                    <div
                      key={p.id}
                      className="p-3 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p.image && !brokenImages[p.id] ? (
                            <img
                              src={p.image}
                              alt={p.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                              }
                              className="w-11 h-11 rounded-lg object-cover border border-[#E2DFD7] shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg border border-[#E2DFD7] bg-white flex items-center justify-center text-[#8B8171] shrink-0">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[#121619] truncate">
                              {p.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] truncate">
                              {p.category}
                              {p.subCategory ? ` · ${p.subCategory}` : ''}
                            </div>
                            {(p.barcode || p.sku) && (
                              <div className="text-[11px] font-mono-num text-[#4B5563] truncate">
                                {p.barcode || '—'} {p.sku ? `· ${p.sku}` : ''}
                              </div>
                            )}
                          </div>
                        </div>
                        {canManageInventory && (
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            className="min-h-[36px] px-2.5 py-1 border border-[#D1CEC5] bg-white rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2DFD7] text-xs font-mono-num">
                        <div>
                          <div className="text-[10px] text-[#6B7280]">سعر البيع / التكلفة</div>
                          <div className="font-bold text-[#0E7C5B]">{formatYER(p.price)}</div>
                          <div className="text-[11px] text-[#6B7280]">
                            {p.purchasePrice !== undefined
                              ? `شراء: ${formatYER(p.purchasePrice)}`
                              : 'تكلفة غير مسجلة'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#6B7280]">الرصيد الموحد</div>
                          <div
                            className={`font-bold flex items-center gap-1 ${
                              isLow ? 'text-[#B45309]' : 'text-[#121619]'
                            }`}
                          >
                            {isLow && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                            <span>
                              {qty} {p.baseUnit || p.unitLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">الحد الأدنى: {min}</div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Products Table (>= md) */}
            <div className="hidden md:block overflow-x-auto border border-[#E2DFD7] rounded-xl">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7]">
                  <tr>
                    <th className="py-3 px-3 font-semibold">الصنف</th>
                    <th className="py-3 px-3 font-semibold">الباركود / SKU</th>
                    <th className="py-3 px-3 font-semibold">الشراء / البيع</th>
                    <th className="py-3 px-3 font-semibold">الرصيد الموحد</th>
                    <th className="py-3 px-3 font-semibold">الوحدات</th>
                    {canManageInventory && (
                      <th className="py-3 px-3 font-semibold">إجراء</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7] bg-white">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageInventory ? 6 : 5}
                        className="py-8 text-center text-[#6B7280]"
                      >
                        لا توجد أصناف مطابقة للعرض.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const qty = Math.round(p.stockQty ?? 0);
                      const min = Math.round(p.minStock ?? 5);
                      const isLow = qty <= min;
                      return (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              {p.image && !brokenImages[p.id] ? (
                                <img
                                  src={p.image}
                                  alt={p.title}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                                  }
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E2DFD7] shrink-0 bg-white"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-center text-[#8B8171] shrink-0">
                                  <Package className="w-4 h-4" />
                                </div>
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
                                </div>
                                <div className="text-xs text-[#6B7280] truncate">
                                  {p.category}
                                  {p.subCategory ? ` · ${p.subCategory}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-num text-xs text-[#4B5563]">
                            <div>{p.barcode || '—'}</div>
                            {p.sku && <div className="text-[11px]">{p.sku}</div>}
                          </td>
                          <td className="py-3 px-3 font-mono-num">
                            <div className="font-bold text-[#0E7C5B]">
                              {(() => {
                                const pr = getProductDisplayPriceRange(p);
                                return pr.hasRange
                                  ? `${formatYER(pr.min)} – ${formatYER(pr.max)}`
                                  : formatYER(pr.min);
                              })()}
                            </div>
                            <div className="text-xs text-[#6B7280]">
                              {p.purchasePrice !== undefined
                                ? `شراء: ${formatYER(p.purchasePrice)}`
                                : 'تكلفة غير مسجلة'}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-num">
                            <div
                              className={`font-bold flex items-center gap-1 ${
                                isLow ? 'text-[#B45309]' : 'text-[#121619]'
                              }`}
                            >
                              {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                              <span>
                                {qty} {p.baseUnit || p.unitLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              الحد الأدنى: {min}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-[#4B5563]">
                            {(p.unitConversions || []).length > 0
                              ? (p.unitConversions || [])
                                  .map((u) => `${u.unitName} (${u.factorToBase})`)
                                  .join(' · ')
                              : p.baseUnit || 'قطعة'}
                          </td>
                          {canManageInventory && (
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="نسخ كحجم أو مقاس آخر"
                                  aria-label={`نسخ ${p.title} كحجم أو مقاس آخر`}
                                  onClick={() => openDuplicateForm(p)}
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center border border-[#D1CEC5] rounded-lg text-[#0E7C5B] hover:bg-[#E6F4EF] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditForm(p)}
                                  className="min-h-[36px] px-3 py-1.5 border border-[#D1CEC5] rounded-lg text-xs font-semibold hover:bg-[#F7F6F2] flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>تعديل</span>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={movSearch}
                  onChange={(e) => setMovSearch(e.target.value)}
                  placeholder="بحث باسم الصنف أو السبب أو المنفذ..."
                  aria-label="بحث في سجل حركات المخزون"
                  className="w-full min-h-[42px] pr-9 pl-3 py-1.5 text-xs sm:text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                />
              </div>
              <select
                value={movTypeFilter}
                onChange={(e) => setMovTypeFilter(e.target.value as typeof movTypeFilter)}
                aria-label="تصفية نوع الحركة"
                className="min-h-[42px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
              >
                <option value="all">جميع أنواع الحركات</option>
                {Object.entries(MOVEMENT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Stock Movements (< md) */}
            <div className="md:hidden space-y-2.5">
              {filteredMovements.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                  لا توجد حركات مخزنية مطابقة.
                </div>
              ) : (
                filteredMovements.slice(0, 60).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-[#121619] min-w-0 truncate">
                        {m.productTitle}
                      </div>
                      <span
                        className={`font-mono-num font-bold shrink-0 ${
                          m.qtyDelta >= 0 ? 'text-[#0E7C5B]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta} ({m.unitQty} {m.unitName})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                      <span>{MOVEMENT_TYPE_LABELS[m.movementType] || m.movementType}</span>
                      <span className="font-mono-num">
                        الرصيد: {m.qtyBefore} ← {m.qtyAfter}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center justify-between gap-1">
                      <span>{m.reason || '—'} · {m.createdByName}</span>
                      <span className="font-mono-num">
                        {new Date(m.createdAt).toLocaleString('ar-YE')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Stock Movements (>= md) */}
            <div className="hidden md:block overflow-x-auto border border-[#E2DFD7] rounded-xl">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7]">
                  <tr>
                    <th className="py-3 px-3 font-semibold">التاريخ</th>
                    <th className="py-3 px-3 font-semibold">الصنف</th>
                    <th className="py-3 px-3 font-semibold">نوع الحركة</th>
                    <th className="py-3 px-3 font-semibold">التغير</th>
                    <th className="py-3 px-3 font-semibold">الرصيد (قبل ← بعد)</th>
                    <th className="py-3 px-3 font-semibold">البيان / المنفذ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7] bg-white">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#6B7280]">
                        لا توجد حركات مخزنية مطابقة.
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.slice(0, 100).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-mono-num text-xs text-[#4B5563] whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString('ar-YE')}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#121619]">
                          {m.productTitle}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#4B5563]">
                          {MOVEMENT_TYPE_LABELS[m.movementType] || m.movementType}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono-num font-bold ${
                            m.qtyDelta >= 0 ? 'text-[#0E7C5B]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta} ({m.unitQty}{' '}
                          {m.unitName})
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-xs text-[#4B5563]">
                          {m.qtyBefore} ← {m.qtyAfter}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#4B5563]">
                          <div>{m.reason || '—'}</div>
                          <div className="text-[11px] text-[#6B7280]">{m.createdByName}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Product Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-[#E2DFD7] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between bg-[#FAF9F6] shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
                <Package className="w-5 h-5 text-[#0E7C5B]" />
                <span>{editingId ? 'تعديل بيانات الصنف' : 'إضافة صنف مخزني جديد'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0 overscroll-contain">

            <p className="text-xs text-[#065F46] bg-[#ECFDF5]/60 border-r-2 border-[#0E7C5B] pr-3 py-1">
              يُحفظ الباركود في الدليل العام لتسهيل الإدخال، بينما يبقى مخزونك وأسعارك وموردوك معزولين بالكامل لمتجرك فقط.
            </p>

            {editingId && (
              <div className="text-xs text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] rounded-xl p-3">
                ملاحظة أمنية: لتعديل كمية المخزون الفعلي، استخدم «تسجيل حركة مخزون» أو «جرد المخزون» لضمان وجود سجل تدقيقي.
              </div>
            )}

            {/* 1. Essential Info (Always Visible) */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                  اسم الصنف *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: شاحن آيفون أصلي 20W"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    سعر البيع (ر.ي) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="4500"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    القسم الرئيسي
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setSubCategoryId('');
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    <option value="">اختر القسم الرئيسي</option>
                    {mainCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-[#4B5563]">
                    وصف الصنف (اختياري)
                  </label>
                  <button
                    type="button"
                    disabled={aiDescLoading}
                    onClick={async () => {
                      if (!title.trim()) {
                        onErrorToast('أدخل اسم الصنف أولاً ليتمكن المساعد الذكي من صياغة الوصف.');
                        return;
                      }
                      setAiDescLoading(true);
                      setAiPromoHint('');
                      try {
                        const selectedCategory =
                          categories.find((c) => c.id === categoryId)?.name || store.category || undefined;
                        const data = await merchantCatalogAiLib.draftProductCopy({
                          productTitle: title.trim(),
                          price: Number(price) || undefined,
                          category: selectedCategory,
                          storeName: store.name,
                          vendorType: store.vendorType,
                        });
                        const finalDesc = String(data.generatedDescription || data.reply || '').trim();
                        if (finalDesc) setDescription(finalDesc);
                        if (data.promoOfferText) setAiPromoHint(String(data.promoOfferText));
                        onSuccessToast('تم توليد وصف الصنف بالذكاء الاصطناعي.');
                      } catch (err) {
                        onErrorToast(
                          err instanceof Error ? err.message : 'تعذر توليد وصف الصنف حالياً.'
                        );
                      } finally {
                        setAiDescLoading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#0E7C5B]/15 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiDescLoading ? 'جاري التوليد...' : 'توليد وصف بالذكاء الاصطناعي'}</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="مواصفات الصنف أو حجمه أو ضمانه..."
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                />
                {aiPromoHint && (
                  <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                    <strong className="block mb-0.5">مقترح ترويجي:</strong>
                    <span>{aiPromoHint}</span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Assortment Media Controls */}
            <AssortmentMediaControls
              key={`inv-media-${editingId || 'new'}`}
              subjectType="product"
              itemTitle={title}
              itemDescription={description}
              itemCategory={categories.find((c) => c.id === categoryId)?.name}
              itemPrice={Number(price) || undefined}
              imageValue={productImage}
              onImageChange={setProductImage}
              videoValue={productVideoUrl}
              onVideoChange={setProductVideoUrl}
              defaultVideoExpanded={Boolean(editingId)}
              onErrorToast={(msg) => onErrorToast(msg)}
            />

            {/* 3. Secondary Details (Collapsible to reduce clutter) */}
            <div className="space-y-2.5">
              <CollapsibleFormSection
                key={`inv-barcode-${editingId || 'new'}`}
                title="الباركود ورمز الصنف والمورد"
                icon={<Barcode className="w-4 h-4" />}
                summary={
                  barcode || sku
                    ? [barcode && `باركود: ${barcode}`, sku && `SKU: ${sku}`].filter(Boolean).join(' · ')
                    : 'اختياري · مسح بالكاميرا، SKU، المورد'
                }
                defaultOpen={Boolean(editingId && (barcode || sku || supplierId))}
              >
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    الباركود (يمسح أو يستدعي البيانات من الدليل العام تلقائياً)
                  </label>
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && barcode.trim()) {
                          e.preventDefault();
                          void handleBarcodeLookup(barcode);
                        }
                      }}
                      onBlur={() => {
                        if (!editingId && barcode.trim() && !title.trim()) {
                          void handleBarcodeLookup(barcode);
                        }
                      }}
                      placeholder="امسح أو اكتب رقم الباركود..."
                      className="flex-1 min-w-[160px] min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                    />
                    <button
                      type="button"
                      disabled={barcodeLookupBusy || !barcode.trim()}
                      onClick={() => void handleBarcodeLookup(barcode)}
                      className="min-h-[44px] px-3.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#0E7C5B]/20 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                    >
                      {barcodeLookupBusy ? 'جاري الجلب...' : 'استدعاء البيانات'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScannerTarget('form')}
                      aria-label="مسح الباركود بالكاميرا"
                      className="min-h-[44px] px-3.5 bg-[#121619] text-white text-xs font-semibold rounded-xl hover:bg-[#272D33] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-[#10B981]" />
                      <span className="hidden sm:inline">كاميرا الهاتف</span>
                    </button>
                  </div>
                  {barcodeNotice && (
                    <p
                      role="status"
                      className={`mt-2 text-xs px-3 py-2 rounded-xl border ${
                        barcodeNotice.type === 'found'
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : 'bg-[#F7F6F2] border-[#E2DFD7] text-[#4B5563]'
                      }`}
                    >
                      {barcodeNotice.text}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      رمز الصنف (SKU)
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      المورد الأساسي
                    </label>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    >
                      <option value="">غير محدد</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </CollapsibleFormSection>

              <CollapsibleFormSection
                key={`inv-stock-${editingId || 'new'}`}
                title="تفاصيل المخزون والتكلفة والوحدة"
                icon={<Package className="w-4 h-4" />}
                summary={`الوحدة: ${baseUnit || 'قطعة'}${!editingId ? ` · رصيد: ${initialStockQty || 0}` : ''} · تنبيه: ${minStock || 0}`}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      القسم الفرعي
                    </label>
                    <select
                      value={subCategoryId}
                      onChange={(e) => setSubCategoryId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    >
                      <option value="">بدون قسم فرعي</option>
                      {subCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      سعر الشراء / التكلفة (اختياري)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      الوحدة الأساسية
                    </label>
                    <input
                      type="text"
                      value={baseUnit}
                      onChange={(e) => setBaseUnit(e.target.value)}
                      placeholder="قطعة / كيلو / عبوة"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>

                  {!editingId && (
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        الرصيد الافتتاحي
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={initialStockQty}
                        onChange={(e) => setInitialStockQty(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      الحد الأدنى للتنبيه
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                    />
                  </div>
                </div>

                {canCreateCat && onCreateCategory && (
                  <div className="border-t border-[#E2DFD7] pt-3">
                    <button
                      type="button"
                      onClick={() => setNewCatOpen((v) => !v)}
                      className="min-h-[36px] text-xs font-bold text-[#0E7C5B] cursor-pointer"
                    >
                      {newCatOpen ? 'إخفاء إضافة قسم جديد' : '+ إضافة قسم رئيسي/فرعي جديد'}
                    </button>
                    {newCatOpen && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2.5">
                        <input
                          type="text"
                          value={newMainCatName}
                          onChange={(e) => setNewMainCatName(e.target.value)}
                          placeholder="قسم رئيسي جديد (اختياري)"
                          className="min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                        />
                        <input
                          type="text"
                          value={newSubCatName}
                          onChange={(e) => setNewSubCatName(e.target.value)}
                          placeholder="قسم فرعي جديد (اختياري)"
                          className="min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                        />
                        <button
                          type="button"
                          onClick={handleQuickCreateCategory}
                          className="min-h-[42px] px-4 py-2 bg-[#121619] text-white text-xs font-bold rounded-xl cursor-pointer"
                        >
                          إنشاء وربط القسم
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </CollapsibleFormSection>

              <CollapsibleFormSection
                key={`inv-units-${editingId || 'new'}`}
                title="تحويلات الوحدات الإضافية"
                badge={unitConversions.length > 0 ? `${unitConversions.length} وحدات` : undefined}
                summary={
                  unitConversions.length > 0
                    ? unitConversions.map((u) => u.unitName).filter(Boolean).join('، ')
                    : 'اختياري · كرتون، درزن، شدة...'
                }
                defaultOpen={Boolean(editingId && unitConversions.length > 0)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#6B7280]">
                    أضف وحدات بيع جملة أو تجزئة إضافية لهذا الصنف.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setUnitConversions((prev) => [
                        ...prev,
                        { unitName: 'كرتون', factorToBase: 12 },
                      ])
                    }
                    className="min-h-[36px] px-3 text-xs font-bold text-[#0E7C5B] bg-[#0E7C5B]/10 hover:bg-[#0E7C5B]/15 rounded-xl cursor-pointer shrink-0"
                  >
                    + إضافة وحدة
                  </button>
                </div>
                <div className="divide-y divide-[#E2DFD7]">
                  {unitConversions.map((conv, idx) => (
                    <div key={idx} className="py-3.5 first:pt-1 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#121619]">
                          وحدة رقم {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setUnitConversions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="حذف الوحدة"
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف الوحدة</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            اسم الوحدة
                          </label>
                          <input
                            type="text"
                            value={conv.unitName}
                            onChange={(e) =>
                              setUnitConversions((prev) =>
                                prev.map((u, i) =>
                                  i === idx ? { ...u, unitName: e.target.value } : u
                                )
                              )
                            }
                            placeholder="كرتون"
                            className="w-full min-h-[42px] px-3 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            عدد القطع بالوحدة
                          </label>
                          <input
                            type="number"
                            min={2}
                            value={conv.factorToBase}
                            onChange={(e) =>
                              setUnitConversions((prev) =>
                                prev.map((u, i) =>
                                  i === idx
                                    ? { ...u, factorToBase: Number(e.target.value) || 1 }
                                    : u
                                )
                              )
                            }
                            placeholder="12"
                            className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            سعر البيع (ر.ي)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={conv.salePrice ?? ''}
                            onChange={(e) =>
                              setUnitConversions((prev) =>
                                prev.map((u, i) =>
                                  i === idx
                                    ? {
                                        ...u,
                                        salePrice: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      }
                                    : u
                                )
                              )
                            }
                            placeholder="اختياري"
                            className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            سعر الشراء (ر.ي)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={conv.purchasePrice ?? ''}
                            onChange={(e) =>
                              setUnitConversions((prev) =>
                                prev.map((u, i) =>
                                  i === idx
                                    ? {
                                        ...u,
                                        purchasePrice: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      }
                                    : u
                                )
                              )
                            }
                            placeholder="اختياري"
                            className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            باركود الوحدة
                          </label>
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <Barcode className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={conv.barcode ?? ''}
                                onChange={(e) =>
                                  setUnitConversions((prev) =>
                                    prev.map((u, i) =>
                                      i === idx
                                        ? { ...u, barcode: e.target.value || undefined }
                                        : u
                                    )
                                  )
                                }
                                placeholder="امسح أو اكتب باركود الوحدة"
                                className="w-full min-h-[42px] pr-8 pl-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setScannerTarget({ unitIdx: idx })}
                              aria-label={`مسح باركود وحدة ${conv.unitName || idx + 1} بالكاميرا`}
                              title="مسح باركود الوحدة بكاميرا الهاتف"
                              className="min-h-[42px] min-w-[42px] px-3 flex items-center justify-center rounded-xl border border-[#D1CEC5] bg-white hover:border-[#0E7C5B] text-[#0E7C5B] cursor-pointer shrink-0"
                            >
                              <Camera className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleFormSection>

              <ProductVariantsEditor
                key={`inv-variants-${editingId || 'new'}`}
                variants={productVariants}
                onChange={setProductVariants}
                fallbackPrice={Math.round(Number(price) || 0)}
                defaultOpen={Boolean(editingId && productVariants.length > 0)}
                onErrorToast={(msg) => onErrorToast(msg)}
              />
            </div>
            </div>

            <div className="shrink-0 bg-[#FAF9F6] border-t border-[#E2DFD7] px-4 sm:px-6 py-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[44px] px-4 py-2 bg-white border border-[#D1CEC5] rounded-xl text-sm font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {savingProduct ? 'جاري الحفظ...' : 'حفظ الصنف'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Movement Modal */}
      {movOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordMovement}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619]">
                تسجيل حركة مخزون موثقة
              </h3>
              <button
                type="button"
                onClick={() => setMovOpen(false)}
                aria-label="إغلاق"
                className="p-2 text-[#6B7280] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                الصنف
              </label>
              <select
                value={movProductId}
                onChange={(e) => setMovProductId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
              >
                {physicalProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (المتاح: {Math.round(p.stockQty ?? 0)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  نوع الحركة
                </label>
                <select
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as StockMovementType)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                >
                  <option value="adjustment">تسوية مخزنية</option>
                  <option value="purchase">توريد / شراء</option>
                  <option value="damage">تلف / هدر</option>
                  <option value="transfer">تحويل</option>
                  <option value="return">مرتجع</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  الكمية
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={movQty}
                  onChange={(e) => setMovQty(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            {movType === 'adjustment' && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMovDirection('in')}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                    movDirection === 'in'
                      ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#0E7C5B]'
                      : 'border-[#D1CEC5]'
                  }`}
                >
                  + زيادة في الرصيد
                </button>
                <button
                  type="button"
                  onClick={() => setMovDirection('out')}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                    movDirection === 'out'
                      ? 'bg-red-50 border-red-400 text-red-700'
                      : 'border-[#D1CEC5]'
                  }`}
                >
                  - خصم من الرصيد
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                السبب والتوثيق *
              </label>
              <input
                type="text"
                required
                value={movReason}
                onChange={(e) => setMovReason(e.target.value)}
                placeholder="مثال: تلف أثناء النقل / توريد فائض"
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovOpen(false)}
                className="min-h-[44px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-sm font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingMov}
                className="min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingMov ? 'جاري التسجيل...' : 'تأكيد الحركة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeCameraModal
        isOpen={scannerTarget !== null}
        onClose={() => setScannerTarget(null)}
        barcodeCatalog={physicalProducts.map((p) => ({
          barcode: p.barcode || `PRD-${p.id}`,
          title: p.title,
          description: p.description || '',
          defaultPrice: p.price,
          unitLabel: p.baseUnit || p.unitLabel || 'قطعة',
          category: p.category || 'عام',
          updatedAt: new Date().toISOString(),
          image: p.image || '/icon.svg',
        }))}
        modalTitle={
          scannerTarget === 'search'
            ? 'بحث سريع بالباركود عبر كاميرا الهاتف'
            : typeof scannerTarget === 'object' && scannerTarget !== null
              ? 'مسح باركود الوحدة الفرعية'
              : 'إضافة / استدعاء باركود الصنف بالكاميرا'
        }
        onBarcodeDetected={(code: string) => {
          const clean = normalizeBarcode(code);
          if (scannerTarget === 'search') {
            setSearch(clean);
          } else if (typeof scannerTarget === 'object' && scannerTarget !== null) {
            const targetIdx = scannerTarget.unitIdx;
            setUnitConversions((prev) =>
              prev.map((u, i) => (i === targetIdx ? { ...u, barcode: clean } : u))
            );
          } else {
            void handleBarcodeLookup(clean);
          }
          setScannerTarget(null);
        }}
      />

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />

      <WhatsAppGroupSyncModal
        open={whatsappSyncOpen}
        initialTab={whatsappSyncTab}
        onClose={() => setWhatsappSyncOpen(false)}
        store={store}
        products={products}
        offers={workspace.offers}
        categories={categories}
        onImported={async ({ createdCount, offersCount }) => {
          onSuccessToast(
            `تم استيراد ${createdCount} صنف${offersCount > 0 ? ` و${offersCount} عرض ترويجي` : ''} من مجموعة واتساب بنجاح.`
          );
          await onRefresh();
        }}
        onStoreUpdated={async () => {
          await onRefresh();
        }}
      />
    </div>
  );
};

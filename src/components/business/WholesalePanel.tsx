import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  FileText,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Send,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CommissionConfig,
  StoreVendor,
  WholesaleListing,
  WholesaleOrder,
  WholesalePriceTier,
} from '../../types/platform';
import {
  calculateWholesaleOrderBreakdown,
  generateOperationId,
  resolveWholesaleTierUnitPrice,
} from '../../utils/businessEngine';
import { calculateDeliveryFee, formatYER } from '../../utils/commissionEngine';
import { buildWholesaleOrderPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';

interface WholesalePanelProps extends BusinessCommonProps {
  allStores: StoreVendor[];
  platformConfig: CommissionConfig;
  onInspectPlatformOrder: (orderId: string) => void;
}

const WHOLESALE_STATUS_LABELS: Record<WholesaleOrder['status'], string> = {
  requested: 'طلب تسعير / شراء جديد',
  quoted: 'تم التسعير من البائع',
  accepted: 'مقبول',
  in_delivery: 'مربوط بتوصيل كنز اليمن',
  completed: 'مكتمل',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
};

export const WholesalePanel: React.FC<WholesalePanelProps> = ({
  workspace,
  allStores,
  governorates,
  platformConfig,
  onRefresh,
  onApiRequest,
  onInspectPlatformOrder,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, wholesaleListings, wholesaleOrders, wholesaleMessages } =
    workspace;

  const [subTab, setSubTab] = useState<'market' | 'my_listings' | 'orders'>('market');
  const [marketListings, setMarketListings] = useState<WholesaleListing[]>([]);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [marketSearch, setMarketSearch] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  // Order request builder
  const [selectedListing, setSelectedListing] = useState<WholesaleListing | null>(null);
  const [orderQty, setOrderQty] = useState('10');
  const [requiresDelivery, setRequiresDelivery] = useState(true);
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // My wholesale listing builder
  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products]
  );
  const [listProdId, setListProdId] = useState(physicalProducts[0]?.id || '');
  const [listUnitName, setListUnitName] = useState('');
  const [listMinQty, setListMinQty] = useState('5');
  const [listBasePrice, setListBasePrice] = useState('');
  const [listTiers, setListTiers] = useState<WholesalePriceTier[]>([]);
  const [savingListing, setSavingListing] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);

  // Edit wholesale listing modal
  const [editingListing, setEditingListing] = useState<WholesaleListing | null>(null);
  const [editMinQty, setEditMinQty] = useState('1');
  const [editBasePrice, setEditBasePrice] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editTiers, setEditTiers] = useState<WholesalePriceTier[]>([]);

  // Seller Custom Quote modal
  const [quotingOrder, setQuotingOrder] = useState<WholesaleOrder | null>(null);

  useEffect(() => {
    if (!publishModalOpen && !editingListing && !quotingOrder) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPublishModalOpen(false);
        setEditingListing(null);
        setQuotingOrder(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [publishModalOpen, editingListing, quotingOrder]);
  const [quotedPrices, setQuotedPrices] = useState<Record<string, string>>({});
  const [quoteNotes, setQuoteNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Order chat
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoadingMarket(true);
    onApiRequest<{ listings: WholesaleListing[] }>('/api/business/wholesale/catalog')
      .then((res) => {
        if (active) setMarketListings(res.listings || []);
      })
      .catch(() => {
        if (active) setMarketListings([]);
      })
      .finally(() => {
        if (active) setLoadingMarket(false);
      });
    return () => {
      active = false;
    };
  }, [onApiRequest, wholesaleListings.length]);

  const otherStoresListings = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    return marketListings.filter((l) => {
      if (l.sellerStoreId === store.id || !l.active) return false;
      if (!q) return true;
      return (
        l.productTitle.toLowerCase().includes(q) ||
        l.sellerStoreName.toLowerCase().includes(q) ||
        l.unitName.toLowerCase().includes(q)
      );
    });
  }, [marketListings, store.id, marketSearch]);

  const orderPreview = useMemo(() => {
    if (!selectedListing) return null;
    const sellerStore = allStores.find((s) => s.id === selectedListing.sellerStoreId);
    const cleanQty = Math.max(
      selectedListing.minOrderQty,
      Math.round(Number(orderQty) || selectedListing.minOrderQty)
    );
    const unitPrice = resolveWholesaleTierUnitPrice(selectedListing, cleanQty);
    const subtotal = unitPrice * cleanQty;
    const pickupGov = governorates.find((g) => g.name === sellerStore?.governorate);
    const deliveryFee =
      requiresDelivery && sellerStore
        ? calculateDeliveryFee({
            baseGovernorateFee: pickupGov?.baseDeliveryFee || 1500,
            pickupGovernorate: sellerStore.governorate,
            pickupDistrict: sellerStore.district,
            dropoffGovernorate: store.governorate,
            dropoffDistrict: store.district,
            config: platformConfig,
          })
        : 0;
    const commissionPct =
      sellerStore?.commissionOverridePercent ?? platformConfig.merchantCommissionPercent;
    const breakdown = calculateWholesaleOrderBreakdown({
      subtotal,
      requiresDelivery,
      deliveryFee,
      commissionPercent: commissionPct,
    });
    return { cleanQty, unitPrice, ...breakdown };
  }, [selectedListing, orderQty, requiresDelivery, allStores, governorates, store, platformConfig]);

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = physicalProducts.find((x) => x.id === listProdId);
    if (!p) {
      onErrorToast('اختر صنفاً لنشره في كنز جملة.');
      return;
    }
    setSavingListing(true);
    try {
      await onApiRequest(`/api/business/${store.id}/wholesale/listings`, {
        method: 'POST',
        body: JSON.stringify({
          productId: p.id,
          unitName: listUnitName.trim() || p.baseUnit || 'قطعة',
          minOrderQty: Math.max(1, Math.round(Number(listMinQty) || 1)),
          baseWholesalePrice: Math.round(Number(listBasePrice) || 0),
          tiers: listTiers.filter((t) => t.minQty > 0 && t.unitPrice > 0),
        }),
      });
      onSuccessToast('تم نشر الصنف في سوق كنز جملة بنجاح.');
      setListBasePrice('');
      setListTiers([]);
      setPublishModalOpen(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر نشر صنف الجملة.');
    } finally {
      setSavingListing(false);
    }
  };

  const handleCreateWholesaleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing || !orderPreview) return;
    setSubmittingOrder(true);
    try {
      await onApiRequest(`/api/business/${store.id}/wholesale/orders`, {
        method: 'POST',
        body: JSON.stringify({
          sellerStoreId: selectedListing.sellerStoreId,
          items: [{ listingId: selectedListing.id, qty: orderPreview.cleanQty }],
          requiresDelivery,
          notes: orderNotes.trim() || undefined,
          operationId: generateOperationId('wsl'),
        }),
      });
      onSuccessToast('تم إرسال طلب الجملة بنجاح للتاجر البائع.');
      setSelectedListing(null);
      setOrderNotes('');
      setSubTab('orders');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إرسال طلب الجملة.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: WholesaleOrder['status']
  ) => {
    try {
      await onApiRequest(
        `/api/business/${store.id}/wholesale/orders/${orderId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      onSuccessToast(
        status === 'accepted'
          ? 'تم قبول طلب الجملة وخصم الكمية من المخزون الموحد وربط التوصيل إن وجد.'
          : status === 'completed'
            ? 'تم اعتماد إتمام طلب الجملة بنجاح.'
            : status === 'cancelled'
              ? 'تم إلغاء طلب الجملة.'
              : 'تم تحديث حالة طلب الجملة.'
      );
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب.');
    }
  };

  const openEditListing = (l: WholesaleListing) => {
    setEditingListing(l);
    setEditMinQty(String(l.minOrderQty));
    setEditBasePrice(String(l.baseWholesalePrice));
    setEditNotes(l.notes || '');
    setEditActive(l.active);
    setEditTiers(l.tiers ? [...l.tiers] : []);
  };

  const handleSaveEditListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setSavingListing(true);
    try {
      await onApiRequest(
        `/api/business/${store.id}/wholesale/listings/${editingListing.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            minOrderQty: Math.max(1, Math.round(Number(editMinQty) || 1)),
            baseWholesalePrice: Math.max(1, Math.round(Number(editBasePrice) || 1)),
            tiers: editTiers.filter((t) => t.minQty > 0 && t.unitPrice > 0),
            notes: editNotes.trim() || undefined,
            active: editActive,
          }),
        }
      );
      onSuccessToast('تم تحديث عرض الجملة بنجاح.');
      setEditingListing(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تعديل عرض الجملة.');
    } finally {
      setSavingListing(false);
    }
  };

  const handleToggleListingActive = async (l: WholesaleListing) => {
    try {
      await onApiRequest(`/api/business/${store.id}/wholesale/listings/${l.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !l.active }),
      });
      onSuccessToast(l.active ? 'تم إيقاف عرض الجملة مؤقتاً.' : 'تم تفعيل عرض الجملة.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث حالة العرض.');
    }
  };

  const openQuoteModal = (wo: WholesaleOrder) => {
    const initial: Record<string, string> = {};
    wo.items.forEach((it) => {
      initial[it.listingId] = String(it.unitPrice);
    });
    setQuotedPrices(initial);
    setQuoteNotes(wo.notes || '');
    setQuotingOrder(wo);
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotingOrder) return;
    setSubmittingQuote(true);
    try {
      const numericMap: Record<string, number> = {};
      quotingOrder.items.forEach((it) => {
        const parsed = Math.round(Number(quotedPrices[it.listingId]));
        if (Number.isFinite(parsed) && parsed > 0) {
          numericMap[it.listingId] = parsed;
        }
      });
      await onApiRequest(
        `/api/business/${store.id}/wholesale/orders/${quotingOrder.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'quoted',
            quotedUnitPrices: numericMap,
            notes: quoteNotes.trim() || undefined,
          }),
        }
      );
      onSuccessToast('تم إرسال عرض السعر المخصص للتاجر المشتري بنجاح.');
      setQuotingOrder(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إرسال التسعير المخصص.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleSendChat = async (orderId: string) => {
    const text = (chatDrafts[orderId] || '').trim();
    if (!text) return;
    try {
      await onApiRequest(
        `/api/business/${store.id}/wholesale/orders/${orderId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ text }),
        }
      );
      setChatDrafts((prev) => ({ ...prev, [orderId]: '' }));
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#0E7C5B]" />
              <span>كنز جملة · تعاملات التجار B2B والتوصيل الموحد</span>
            </h2>
            <p className="text-xs text-[#4B5563]">
              أسعار كميات متدرجة، عمولة وتوصيل واضحة قبل التأكيد، وربط مباشر بمسار توصيل كنز اليمن دون تعديل أرصدة غير موثقة.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7]">
            <button
              type="button"
              onClick={() => setSubTab('market')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                subTab === 'market' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563]'
              }`}
            >
              سوق الجملة ({otherStoresListings.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('my_listings')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                subTab === 'my_listings' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563]'
              }`}
            >
              عروض الجملة الخاصة بي ({wholesaleListings.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                subTab === 'orders' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563]'
              }`}
            >
              الطلبات والمحادثات ({wholesaleOrders.length})
            </button>
          </div>
        </div>

        {subTab === 'market' && (
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder="ابحث باسم الصنف أو المتجر البائع أو الوحدة..."
                aria-label="بحث في سوق الجملة"
                className="w-full min-h-[42px] pr-9 pl-3 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
              />
            </div>

            {loadingMarket ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">
                جاري تحميل كتالوج الجملة من التجار...
              </div>
            ) : otherStoresListings.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                لا توجد أصناف جملة مطابقة من متاجر أخرى حالياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {otherStoresListings.map((l) => (
                  <div
                    key={l.id}
                    className="p-4 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#0E7C5B]">
                        {l.sellerStoreName}
                      </div>
                      <div className="text-sm font-bold text-[#121619] mt-0.5">
                        {l.productTitle} · ({l.unitName})
                      </div>
                      <div className="text-xs text-[#4B5563] font-mono-num mt-1">
                        الحد الأدنى: {l.minOrderQty} {l.unitName} · السعر الأساسي:{' '}
                        {formatYER(l.baseWholesalePrice)}
                      </div>
                      {(l.tiers || []).length > 0 && (
                        <div className="text-[11px] text-[#6B7280] mt-1 font-mono-num">
                          شرائح الكميات:{' '}
                          {l.tiers
                            .map((t) => `${t.minQty}+ ← ${formatYER(t.unitPrice)}`)
                            .join(' | ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedListing(l);
                        setOrderQty(String(l.minOrderQty));
                      }}
                      className="min-h-[40px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      طلب تسعير / شراء جملة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subTab === 'my_listings' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121619]">
                عروض الجملة المنشورة من متجرك ({wholesaleListings.length})
              </h3>
              <button
                type="button"
                onClick={() => setPublishModalOpen(true)}
                className="min-h-[40px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>نشر صنف جملة جديد</span>
              </button>
            </div>

            {publishModalOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="نشر منتج للبيع بالجملة"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setPublishModalOpen(false);
                }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <form
                  onSubmit={handlePublishListing}
                  className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                    <h3 className="text-sm font-bold text-[#121619]">
                      نشر منتج للبيع بالجملة
                    </h3>
                    <button
                      type="button"
                      aria-label="إغلاق"
                      onClick={() => setPublishModalOpen(false)}
                      className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      اختر المنتج *
                    </label>
                    <select
                      value={listProdId}
                      onChange={(e) => setListProdId(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                    >
                      {physicalProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} (التجزئة: {formatYER(p.price)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        وحدة الجملة
                      </label>
                      <input
                        type="text"
                        value={listUnitName}
                        onChange={(e) => setListUnitName(e.target.value)}
                        placeholder="كرتون"
                        className="w-full min-h-[42px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        أقل كمية للطلب *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={listMinQty}
                        onChange={(e) => setListMinQty(e.target.value)}
                        placeholder="5"
                        className="w-full min-h-[42px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        سعر الجملة الأساسي (ر.ي) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={listBasePrice}
                        onChange={(e) => setListBasePrice(e.target.value)}
                        placeholder="سعر الجملة للوحدة"
                        className="w-full min-h-[42px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-2.5 pt-3 border-t border-[#E2DFD7]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#121619]">شرائح أسعار الكميات الكبيرة</span>
                      <button
                        type="button"
                        onClick={() =>
                          setListTiers((prev) => [
                            ...prev,
                            { minQty: 20, unitPrice: Number(listBasePrice) || 1000 },
                          ])
                        }
                        className="min-h-[34px] px-2.5 text-[#0E7C5B] font-bold hover:bg-[#ECFDF5] rounded-lg cursor-pointer"
                      >
                        + شريحة
                      </button>
                    </div>
                    {listTiers.map((t, i) => (
                      <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            من كمية
                          </label>
                          <input
                            type="number"
                            min={2}
                            value={t.minQty}
                            onChange={(e) =>
                              setListTiers((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, minQty: Number(e.target.value) || 1 } : row
                                )
                              )
                            }
                            placeholder="من كمية"
                            className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                            سعر الوحدة (ر.ي)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={t.unitPrice}
                            onChange={(e) =>
                              setListTiers((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, unitPrice: Number(e.target.value) || 1 } : row
                                )
                              )
                            }
                            placeholder="سعر الوحدة"
                            className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => setPublishModalOpen(false)}
                      className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={savingListing}
                      className="min-h-[42px] px-5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{savingListing ? 'جاري النشر...' : 'نشر في كنز جملة'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="space-y-2.5">
              {wholesaleListings.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                  لم تنشر أصناف جملة من متجرك بعد.
                </div>
              ) : (
                wholesaleListings.map((l) => (
                  <div
                    key={l.id}
                    className="p-3.5 border border-[#E2DFD7] rounded-xl bg-white text-xs flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm text-[#121619] flex items-center gap-2">
                        <span>
                          {l.productTitle} ({l.unitName})
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            l.active ? 'text-[#0E7C5B]' : 'text-[#B45309]'
                          }`}
                        >
                          · {l.active ? 'نشط بالسوق' : 'متوقف مؤقتاً'}
                        </span>
                      </div>
                      <div className="font-mono-num text-[#0E7C5B]">
                        أقل كمية: {l.minOrderQty} · السعر: {formatYER(l.baseWholesalePrice)}
                      </div>
                      {(l.tiers || []).length > 0 && (
                        <div className="text-[11px] text-[#6B7280] font-mono-num">
                          شرائح الكميات:{' '}
                          {l.tiers
                            .map((t) => `${t.minQty}+ ← ${formatYER(t.unitPrice)}`)
                            .join(' | ')}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditListing(l)}
                        className="min-h-[38px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleListingActive(l)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          l.active
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-emerald-50 border-emerald-200 text-[#0E7C5B]'
                        }`}
                      >
                        {l.active ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>إيقاف</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>تفعيل</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {subTab === 'orders' && (
          <div className="space-y-3">
            {wholesaleOrders.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
                لا توجد طلبات جملة واردة أو صادرة بعد.
              </div>
            ) : (
              wholesaleOrders.map((wo) => {
                const isSeller = wo.sellerStoreId === store.id;
                const msgs = wholesaleMessages.filter(
                  (m) => m.wholesaleOrderId === wo.id
                );
                return (
                  <div
                    key={wo.id}
                    className="p-4 border border-[#E2DFD7] rounded-2xl bg-[#FAF9F6] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#121619] font-mono-num">
                          {wo.orderNumber} · {isSeller ? 'طلب وارد إليك' : 'طلب مرسل منك'}
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          البائع: {wo.sellerStoreName} · المشتري: {wo.buyerStoreName}
                        </div>
                        <div className="text-xs font-semibold text-[#0E7C5B] mt-0.5">
                          الحالة: {WHOLESALE_STATUS_LABELS[wo.status]}
                        </div>
                      </div>
                      <div className="text-left text-xs font-mono-num">
                        <div className="font-bold text-[#121619]">
                          إجمالي المشتري: {formatYER(wo.buyerTotalPayable)}
                        </div>
                        <div className="text-[#4B5563]">
                          عمولة كنز اليمن ({wo.platformCommissionPercent}%):{' '}
                          {formatYER(wo.platformCommissionAmount)}
                        </div>
                        <div className="text-[#0E7C5B]">
                          صافي مستحق البائع: {formatYER(wo.sellerNetPayout)}
                        </div>
                      </div>
                    </div>

                    <div className="bg-white border border-[#E2DFD7] rounded-xl p-2.5 text-xs space-y-1">
                      {wo.items.map((it, idx) => (
                        <div
                          key={`${it.listingId}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 font-mono-num"
                        >
                          <span className="font-semibold text-[#121619]">
                            {it.title} ({it.qty} × {it.unitName})
                          </span>
                          <span className="text-[#4B5563]">
                            {formatYER(it.unitPrice)} / للوحدة ={' '}
                            <strong className="text-[#121619]">
                              {formatYER(it.lineTotal)}
                            </strong>
                          </span>
                        </div>
                      ))}
                      {wo.notes && (
                        <div className="text-[11px] text-[#6B7280] pt-1 border-t border-[#EAE7E0]">
                          ملاحظة: {wo.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setExportSpec(buildWholesaleOrderPdfSpec(wo))}
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        <span>فاتورة الجملة PDF / واتساب</span>
                      </button>

                      {isSeller && (wo.status === 'requested' || wo.status === 'quoted') && (
                        <>
                          <button
                            type="button"
                            onClick={() => openQuoteModal(wo)}
                            className="min-h-[38px] px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تسعير مخصص</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(wo.id, 'accepted')}
                            className="min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {wo.requiresDelivery
                                ? 'قبول وخصم المخزون وطلب توصيل كنز اليمن'
                                : 'قبول وخصم المخزون'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(wo.id, 'rejected')}
                            className="min-h-[38px] px-3 py-1.5 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>رفض</span>
                          </button>
                        </>
                      )}

                      {isSeller && (wo.status === 'accepted' || wo.status === 'in_delivery') && (
                        <button
                          type="button"
                          onClick={() => handleUpdateOrderStatus(wo.id, 'completed')}
                          className="min-h-[38px] px-3 py-1.5 bg-[#121619] text-white text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>اعتماد إتمام التوريد</span>
                        </button>
                      )}

                      {(wo.status === 'requested' || wo.status === 'quoted') && (
                        <button
                          type="button"
                          onClick={() => handleUpdateOrderStatus(wo.id, 'cancelled')}
                          className="min-h-[38px] px-3 py-1.5 bg-white border border-[#D1CEC5] text-[#4B5563] text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                        >
                          إلغاء الطلب
                        </button>
                      )}

                      {wo.linkedPlatformOrderId && (
                        <button
                          type="button"
                          onClick={() => onInspectPlatformOrder(wo.linkedPlatformOrderId!)}
                          className="min-h-[38px] px-3 py-1.5 bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Truck className="w-4 h-4" />
                          <span>تتبع شحنة التوصيل في كنز اليمن</span>
                        </button>
                      )}
                    </div>

                    {/* In-order chat */}
                    <div className="border-t border-[#E2DFD7] pt-2.5 space-y-2">
                      <div className="text-xs font-bold text-[#4B5563] flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>محادثة التفاوض والتنسيق ({msgs.length})</span>
                      </div>
                      {msgs.length > 0 && (
                        <div className="space-y-1 max-h-32 overflow-y-auto bg-white p-2 rounded-xl border border-[#E2DFD7] text-xs">
                          {msgs.map((m) => (
                            <div key={m.id}>
                              <strong>{m.senderName}:</strong> {m.text}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={chatDrafts[wo.id] || ''}
                          onChange={(e) =>
                            setChatDrafts((prev) => ({
                              ...prev,
                              [wo.id]: e.target.value,
                            }))
                          }
                          placeholder="اكتب رسالة للتاجر..."
                          className="flex-1 min-h-[38px] px-3 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSendChat(wo.id)}
                          aria-label="إرسال رسالة"
                          className="min-h-[38px] px-3 bg-[#121619] text-white rounded-xl cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Pre-confirmation Wholesale Request Modal */}
      {selectedListing && orderPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateWholesaleOrder}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#121619]">
              تأكيد طلب جملة · {selectedListing.productTitle}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                الكمية ({selectedListing.unitName}) — الحد الأدنى{' '}
                {selectedListing.minOrderQty}
              </label>
              <input
                type="number"
                min={selectedListing.minOrderQty}
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
              <input
                type="checkbox"
                checked={requiresDelivery}
                onChange={(e) => setRequiresDelivery(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>ربط الطلب بتوصيل عبر كباتن كنز اليمن عند موافقة البائع</span>
            </label>

            <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3 text-xs space-y-1 font-mono-num">
              <div className="flex justify-between">
                <span>سعر الوحدة المطبق:</span>
                <span>{formatYER(orderPreview.unitPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span>قيمة البضاعة:</span>
                <span>{formatYER(orderPreview.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>رسوم التوصيل:</span>
                <span>{formatYER(orderPreview.deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-[#4B5563]">
                <span>
                  عمولة كنز اليمن ({orderPreview.platformCommissionPercent}%):
                </span>
                <span>{formatYER(orderPreview.platformCommissionAmount)}</span>
              </div>
              <div className="flex justify-between text-[#0E7C5B]">
                <span>صافي مستحق البائع:</span>
                <span>{formatYER(orderPreview.sellerNetPayout)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#121619] pt-1 border-t border-[#E2DFD7]">
                <span>إجمالي المطلوب من المشتري:</span>
                <span>{formatYER(orderPreview.buyerTotalPayable)}</span>
              </div>
            </div>

            <input
              type="text"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="ملاحظات للتاجر البائع..."
              className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                className="min-h-[42px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submittingOrder}
                className="min-h-[42px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {submittingOrder ? 'جاري الإرسال...' : 'إرسال طلب الجملة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Wholesale Listing Modal */}
      {editingListing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditListing}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#121619]">
                تعديل عرض الجملة · {editingListing.productTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                aria-label="إغلاق تعديل العرض"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E2DFD7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#4B5563] mb-1">أقل كمية للطلب</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editMinQty}
                  onChange={(e) => setEditMinQty(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs text-[#4B5563] mb-1">سعر الجملة الأساسي</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editBasePrice}
                  onChange={(e) => setEditBasePrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">شرائح الأسعار</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditTiers((prev) => [
                      ...prev,
                      { minQty: 20, unitPrice: Number(editBasePrice) || 1000 },
                    ])
                  }
                  className="text-[#0E7C5B] font-semibold cursor-pointer"
                >
                  + شريحة
                </button>
              </div>
              {editTiers.map((t, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={2}
                    value={t.minQty}
                    onChange={(e) =>
                      setEditTiers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, minQty: Number(e.target.value) || 2 } : row
                        )
                      )
                    }
                    className="min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    value={t.unitPrice}
                    onChange={(e) =>
                      setEditTiers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unitPrice: Number(e.target.value) || 1 } : row
                        )
                      )
                    }
                    className="min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg"
                  />
                </div>
              ))}
            </div>

            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="ملاحظات وشروط عرض الجملة..."
              className="w-full min-h-[42px] px-3 text-xs border border-[#D1CEC5] rounded-xl"
            />

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>العرض نشط ومتاح في سوق كنز جملة</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="min-h-[40px] px-4 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingListing}
                className="min-h-[40px] px-5 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {savingListing ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Seller Custom Quote Pricing Modal */}
      {quotingOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitQuote}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#121619]">
                تقديم تسعير مخصص · {quotingOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setQuotingOrder(null)}
                aria-label="إغلاق التسعير المخصص"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E2DFD7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {quotingOrder.items.map((it) => (
                <div
                  key={it.listingId}
                  className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-1.5"
                >
                  <div className="text-xs font-bold text-[#121619]">
                    {it.title} ({it.qty} {it.unitName})
                  </div>
                  <label className="block text-[11px] text-[#4B5563]">
                    سعر الوحدة المخصص (ر.ي) — الحالي: {formatYER(it.unitPrice)}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={quotedPrices[it.listingId] || ''}
                    onChange={(e) =>
                      setQuotedPrices((prev) => ({
                        ...prev,
                        [it.listingId]: e.target.value,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                  />
                </div>
              ))}
            </div>

            <input
              type="text"
              value={quoteNotes}
              onChange={(e) => setQuoteNotes(e.target.value)}
              placeholder="ملاحظات التسعير المخصص للتاجر المشتري..."
              className="w-full min-h-[40px] px-3 text-xs border border-[#D1CEC5] rounded-xl"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuotingOrder(null)}
                className="min-h-[40px] px-4 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submittingQuote}
                className="min-h-[40px] px-5 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {submittingQuote ? 'جاري الإرسال...' : 'إرسال التسعير المخصص'}
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};

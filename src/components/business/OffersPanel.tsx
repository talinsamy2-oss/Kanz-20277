import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Flame, MessageCircle, Pause, Pencil, Play, Plus, Tag, X } from 'lucide-react';
import type { BusinessOffer } from '../../types/platform';
import { evaluateOfferEffectiveStatus } from '../../utils/businessEngine';
import { formatYER } from '../../utils/commissionEngine';
import { WhatsAppGroupSyncModal } from '../media/WhatsAppGroupSyncModal';
import { MerchantStoriesAndDeals } from './MerchantStoriesAndDeals';
import type { BusinessCommonProps } from './businessTypes';

const OFFER_STATUS_LABELS: Record<BusinessOffer['status'], string> = {
  draft: 'مسودة (غير منشور)',
  active: 'نشط ومنشور',
  paused: 'متوقف مؤقتاً',
  expired: 'منتهي المدة',
  depleted: 'نفدت الكمية',
};

function toLocalDateTimeInputValue(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatOfferRemaining(endsAtIso: string, nowMs: number): string {
  const diff = Date.parse(endsAtIso) - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'منتهي';
  const totalMins = Math.floor(diff / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days} يوم و ${hours} ساعة`;
  if (hours > 0) return `${hours} ساعة و ${mins} دقيقة`;
  return `${Math.max(1, mins)} دقيقة`;
}

export const OffersPanel: React.FC<BusinessCommonProps> = ({
  workspace,
  categories,
  onRefresh,
  onApiRequest,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, offers } = workspace;
  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products]
  );

  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const [productId, setProductId] = useState(physicalProducts[0]?.id || '');
  const [title, setTitle] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [maxQuantity, setMaxQuantity] = useState('10');
  const [endsAt, setEndsAt] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 7 * 86400_000))
  );
  const [terms, setTerms] = useState('');
  const [publishNow, setPublishNow] = useState(false);
  const [saving, setSaving] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | BusinessOffer['status']>('all');
  const [editingOffer, setEditingOffer] = useState<BusinessOffer | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editMaxQty, setEditMaxQty] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [editTerms, setEditTerms] = useState('');
  const [whatsappSyncOpen, setWhatsappSyncOpen] = useState(false);
  const [whatsappSyncTab, setWhatsappSyncTab] = useState<'import' | 'export'>('export');
  const [activeOffersTab, setActiveOffersTab] = useState<'store_offers' | 'stories' | 'deals'>('store_offers');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  useEffect(() => {
    if (!productId && physicalProducts[0]) {
      setProductId(physicalProducts[0].id);
    }
  }, [physicalProducts, productId]);

  useEffect(() => {
    if (!createModalOpen && !editingOffer) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateModalOpen(false);
        setEditingOffer(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [createModalOpen, editingOffer]);

  const selectedProduct = physicalProducts.find((p) => p.id === productId);
  const cleanOfferPrice = Math.round(Number(offerPrice) || 0);
  const cleanMaxQty = Math.round(Number(maxQuantity) || 0);

  const filteredOffers = useMemo(() => {
    if (statusFilter === 'all') return offers;
    return offers.filter((offer) => {
      const prod = products.find((p) => p.id === offer.productId);
      return evaluateOfferEffectiveStatus(offer, prod, nowTick) === statusFilter;
    });
  }, [offers, products, statusFilter, nowTick]);

  const applyPresetHours = (hours: number, mode: 'create' | 'edit' = 'create') => {
    const target = toLocalDateTimeInputValue(new Date(Date.now() + hours * 3600_000));
    if (mode === 'edit') {
      setEditEndsAt(target);
    } else {
      setEndsAt(target);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) {
      onErrorToast('اختر منتجاً من مخزونك أولاً.');
      return;
    }
    const parsedEnd = Date.parse(endsAt);
    if (!Number.isFinite(parsedEnd) || parsedEnd <= Date.now()) {
      onErrorToast('يرجى تحديد تاريخ ووقت انتهاء صحيح في المستقبل.');
      return;
    }
    setSaving(true);
    try {
      await onApiRequest(`/api/business/${store.id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProduct.id,
          title: title.trim(),
          offerPrice: cleanOfferPrice,
          maxQuantity: cleanMaxQty,
          endsAt: new Date(parsedEnd).toISOString(),
          terms: terms.trim() || undefined,
          publishedToStorefront: publishNow,
        }),
      });
      onSuccessToast(
        publishNow
          ? 'تم إنشاء العرض ونشره في صفحة متجرك فقط بنجاح.'
          : 'تم حفظ العرض كمسودة؛ يمكنك نشره من القائمة أدناه.'
      );
      setTitle('');
      setOfferPrice('');
      setTerms('');
      setCreateModalOpen(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إنشاء العرض.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (offer: BusinessOffer) => {
    try {
      await onApiRequest(`/api/business/${store.id}/offers/${offer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          publishedToStorefront: !offer.publishedToStorefront,
        }),
      });
      onSuccessToast(
        offer.publishedToStorefront
          ? 'تم إيقاف نشر العرض عن المتجر العام.'
          : 'تم نشر العرض على المتجر العام.'
      );
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث حالة العرض.');
    }
  };

  const handleTogglePause = async (offer: BusinessOffer) => {
    const nextStatus = offer.status === 'paused' ? 'active' : 'paused';
    try {
      await onApiRequest(`/api/business/${store.id}/offers/${offer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onSuccessToast(nextStatus === 'paused' ? 'تم إيقاف العرض مؤقتاً.' : 'تم استئناف العرض.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تغيير حالة العرض.');
    }
  };

  const openEditOffer = (offer: BusinessOffer) => {
    setEditingOffer(offer);
    setEditTitle(offer.title);
    setEditPrice(String(offer.offerPrice));
    setEditMaxQty(String(offer.maxQuantity));
    setEditEndsAt(toLocalDateTimeInputValue(offer.endsAt));
    setEditTerms(offer.terms || '');
  };

  const handleSaveEditOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffer) return;
    const parsedEnd = Date.parse(editEndsAt);
    if (!Number.isFinite(parsedEnd) || parsedEnd <= Date.now()) {
      onErrorToast('يرجى تحديد تاريخ ووقت انتهاء صحيح في المستقبل.');
      return;
    }
    setSaving(true);
    try {
      await onApiRequest(`/api/business/${store.id}/offers/${editingOffer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          offerPrice: Math.round(Number(editPrice) || 0),
          maxQuantity: Math.round(Number(editMaxQty) || 0),
          endsAt: new Date(parsedEnd).toISOString(),
          terms: editTerms.trim() || undefined,
        }),
      });
      onSuccessToast('تم تحديث تفاصيل العرض بنجاح.');
      setEditingOffer(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث العرض.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/* Flat Peer Switcher: Store Offers · Stories · Flash Deals */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-white border border-[#E2DFD7] rounded-2xl">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveOffersTab('store_offers')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeOffersTab === 'store_offers'
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#FAF9F6]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>عروض المتجر ({offers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveOffersTab('stories')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeOffersTab === 'stories'
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#FAF9F6]'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>القصص الحية</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveOffersTab('deals')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeOffersTab === 'deals'
                ? 'bg-amber-600 text-white'
                : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#FAF9F6]'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>عروض الفلاش</span>
          </button>
        </div>

        {activeOffersTab === 'store_offers' && (
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="min-h-[38px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء عرض جديد</span>
          </button>
        )}
      </div>

      {activeOffersTab !== 'store_offers' ? (
        <MerchantStoriesAndDeals
          store={store}
          products={physicalProducts}
          controlledSection={activeOffersTab === 'deals' ? 'deals' : 'stories'}
          onApiRequest={onApiRequest}
          onSuccessToast={onSuccessToast}
          onErrorToast={onErrorToast}
        />
      ) : (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
          {createModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="إنشاء عرض ترويجي مرتبط بالمخزون"
              onClick={(e) => {
                if (e.target === e.currentTarget) setCreateModalOpen(false);
              }}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <form
                onSubmit={handleCreateOffer}
                className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                  <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
                    <Tag className="w-5 h-5 text-[#0E7C5B]" />
                    <span>إنشاء عرض ترويجي مرتبط بالمخزون</span>
                  </h2>
                  <button
                    type="button"
                    aria-label="إغلاق"
                    onClick={() => setCreateModalOpen(false)}
                    className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    الصنف من المخزون
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    {physicalProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} · {formatYER(p.price)} (المتاح: {Math.round(p.stockQty ?? 0)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    عنوان العرض الترويجي *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: خصم نهاية الأسبوع"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      سعر العرض (ر.ي) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={offerPrice}
                      onChange={(e) => setOfferPrice(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      الكمية المخصصة *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={maxQuantity}
                      onChange={(e) => setMaxQuantity(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#4B5563]">
                    تاريخ وساعة انتهاء العرض المحددة
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                    {[
                      { label: '+6 ساعات', hours: 6 },
                      { label: '+24 ساعة', hours: 24 },
                      { label: '+3 أيام', hours: 72 },
                      { label: '+7 أيام', hours: 168 },
                    ].map((p) => (
                      <button
                        key={p.hours}
                        type="button"
                        onClick={() => applyPresetHours(p.hours, 'create')}
                        className="min-h-[36px] px-2.5 py-1 text-xs font-semibold bg-[#F7F6F2] border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    شروط العرض (اختياري)
                  </label>
                  <input
                    type="text"
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    placeholder="مثال: يسري للطلب المباشر أو حتى نفاد الكمية"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                {selectedProduct && cleanOfferPrice > 0 && (
                  <div className="p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl space-y-1">
                    <div className="text-[11px] font-bold text-[#065F46]">
                      معاينة العرض قبل النشر
                    </div>
                    <div className="text-sm font-bold text-[#121619]">
                      {title || selectedProduct.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
                      <span className="text-[#0E7C5B] font-bold">
                        {formatYER(cleanOfferPrice)}
                      </span>
                      <span className="line-through text-[#6B7280]">
                        {formatYER(selectedProduct.price)}
                      </span>
                      <span className="text-[#4B5563]">
                        · الكمية: {cleanMaxQty}
                      </span>
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={publishNow}
                    onChange={(e) => setPublishNow(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>نشر العرض في صفحة متجري بالمتجر العام (مقيد بوقت الانتهاء)</span>
                </label>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="min-h-[42px] px-4 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{saving ? 'جاري الحفظ...' : 'حفظ العرض'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#121619]">
              عروض المتجر ({filteredOffers.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWhatsappSyncTab('export');
                  setWhatsappSyncOpen(true);
                }}
                className="min-h-[38px] px-3 py-1.5 text-xs font-bold border border-[#0E7C5B]/40 bg-[#ECFDF5] text-[#065F46] rounded-xl hover:bg-[#D1FAE5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#0E7C5B]" />
                <span>عروض واتساب</span>
              </button>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                aria-label="تصفية حالة العرض"
                className="min-h-[38px] px-3 py-1 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
              >
                <option value="all">كل الحالات</option>
                <option value="active">نشط ومنشور</option>
                <option value="draft">مسودة</option>
                <option value="paused">متوقف مؤقتاً</option>
                <option value="expired">منتهي</option>
                <option value="depleted">نفدت الكمية</option>
              </select>
            </div>
          </div>

        <div className="space-y-2.5">
          {filteredOffers.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
              لا توجد عروض مطابقة للتصفية الحالية.
            </div>
          ) : (
            filteredOffers.map((offer) => {
              const prod = products.find((p) => p.id === offer.productId);
              const effStatus = evaluateOfferEffectiveStatus(offer, prod, nowTick);
              const remaining = Math.max(0, offer.maxQuantity - offer.soldQuantity);
              return (
                <div
                  key={offer.id}
                  className="p-3.5 sm:p-4 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-[#121619]">
                      {offer.title} · {offer.productTitle}
                    </div>
                    <div className="text-xs text-[#4B5563] font-mono-num">
                      السعر: {formatYER(offer.offerPrice)} (بدلاً من{' '}
                      {formatYER(offer.originalPrice)}) · المتبقي: {remaining} /{' '}
                      {offer.maxQuantity}
                    </div>
                    <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>الحالة: {OFFER_STATUS_LABELS[effStatus]}</span>
                      <span className="font-mono-num">
                        · ينتهي:{' '}
                        {new Date(offer.endsAt).toLocaleString('ar-YE', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {effStatus === 'active' && (
                        <span className="text-[#0E7C5B] font-semibold">
                          (المتبقي: {formatOfferRemaining(offer.endsAt, nowTick)})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditOffer(offer)}
                      className="min-h-[38px] px-3 py-1.5 border border-[#D1CEC5] bg-white rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                    {effStatus !== 'expired' && effStatus !== 'depleted' && (
                      <button
                        type="button"
                        onClick={() => handleTogglePause(offer)}
                        className="min-h-[38px] px-3 py-1.5 border border-[#D1CEC5] bg-white rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {offer.status === 'paused' ? (
                          <>
                            <Play className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            <span>استئناف</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5 text-[#B45309]" />
                            <span>إيقاف مؤقت</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(offer)}
                      className="min-h-[38px] px-3 py-1.5 border border-[#D1CEC5] bg-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {offer.publishedToStorefront ? (
                        <>
                          <EyeOff className="w-4 h-4 text-[#B91C1C]" />
                          <span>إخفاء من المتجر</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-4 h-4 text-[#0E7C5B]" />
                          <span>نشر الآن</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        </div>
      )}

      {editingOffer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditOffer}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619]">
                تعديل العرض: {editingOffer.productTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOffer(null)}
                aria-label="إغلاق"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                عنوان العرض الترويجي *
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="عنوان العرض"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">سعر العرض *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">الكمية القصوى *</label>
                <input
                  type="number"
                  min={Math.max(1, editingOffer.soldQuantity)}
                  required
                  value={editMaxQty}
                  onChange={(e) => setEditMaxQty(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#4B5563]">تاريخ وساعة الانتهاء</label>
              <input
                type="datetime-local"
                required
                value={editEndsAt}
                onChange={(e) => setEditEndsAt(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: '+6 ساعات', hours: 6 },
                  { label: '+24 ساعة', hours: 24 },
                  { label: '+3 أيام', hours: 72 },
                  { label: '+7 أيام', hours: 168 },
                ].map((p) => (
                  <button
                    key={p.hours}
                    type="button"
                    onClick={() => applyPresetHours(p.hours, 'edit')}
                    className="min-h-[36px] px-2 py-1 text-xs font-semibold bg-[#F7F6F2] border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                الشروط (اختياري)
              </label>
              <input
                type="text"
                value={editTerms}
                onChange={(e) => setEditTerms(e.target.value)}
                placeholder="الشروط (اختياري)"
                className="w-full min-h-[44px] px-3.5 text-sm border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setEditingOffer(null)}
                className="min-h-[44px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {saving ? 'جاري التحديث...' : 'حفظ التعديلات'}
              </button>
            </div>
          </form>
        </div>
      )}
      <WhatsAppGroupSyncModal
        open={whatsappSyncOpen}
        initialTab={whatsappSyncTab}
        onClose={() => setWhatsappSyncOpen(false)}
        store={store}
        products={products}
        offers={offers}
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

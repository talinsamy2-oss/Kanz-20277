import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Flame,
  Heart,
  ImagePlus,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { ProductItem, StoreVendor } from '../../types/platform';
import { compressImageToDataUrl } from '../../utils/imageHelpers';
import { formatYER } from '../../utils/commissionEngine';
import { WebMediaSearchModal } from '../media/WebMediaSearchModal';

interface MerchantStoriesAndDealsProps {
  store: StoreVendor;
  products: ProductItem[];
  controlledSection?: 'stories' | 'deals';
  onApiRequest: (url: string, options?: RequestInit) => Promise<any>;
  onSuccessToast: (msg: string) => void;
  onErrorToast: (msg: string) => void;
}

interface StoryItem {
  id: string;
  storeId?: string | null;
  authorName: string;
  authorAvatar?: string | null;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  caption: string;
  ctaLabel?: string | null;
  viewsCount: number;
  likesCount: number;
  active: boolean;
  expiresAt: string;
  createdAt: string;
}

interface FlashDealItem {
  id: string;
  storeId: string;
  storeName: string;
  productId: string;
  title: string;
  image: string;
  originalPrice: number;
  dealPrice: number;
  allocatedQty: number;
  claimedQty: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
  createdAt: string;
}

export const MerchantStoriesAndDeals: React.FC<MerchantStoriesAndDealsProps> = ({
  store,
  products,
  controlledSection,
  onApiRequest,
  onSuccessToast,
  onErrorToast,
}) => {
  const [internalSection, setInternalSection] = useState<'stories' | 'deals'>('stories');
  const activeSection = controlledSection ?? internalSection;
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [dealModalOpen, setDealModalOpen] = useState(false);

  // Stories State
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loadingStories, setLoadingStories] = useState(false);
  const [selectedProductIdForStory, setSelectedProductIdForStory] = useState('');
  const [storyCaption, setStoryCaption] = useState('');
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyMediaType, setStoryMediaType] = useState<'image' | 'video'>('image');
  const [storyDurationHours, setStoryDurationHours] = useState('24');
  const [storyCtaLabel, setStoryCtaLabel] = useState('استعرض العرض');
  const [postingStory, setPostingStory] = useState(false);

  // Deals State
  const [deals, setDeals] = useState<FlashDealItem[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [dealProductId, setDealProductId] = useState(products[0]?.id || '');
  const [dealPrice, setDealPrice] = useState('');
  const [dealAllocatedQty, setDealAllocatedQty] = useState('10');
  const [dealDurationHours, setDealDurationHours] = useState('24');
  const [creatingDeal, setCreatingDeal] = useState(false);

  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<string | null>(null);
  const [confirmDeleteDealId, setConfirmDeleteDealId] = useState<string | null>(null);
  const [webSearchOpen, setWebSearchOpen] = useState(false);

  useEffect(() => {
    if (!dealProductId && products[0]) {
      setDealProductId(products[0].id);
    }
  }, [products, dealProductId]);

  useEffect(() => {
    if (!storyModalOpen && !dealModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStoryModalOpen(false);
        setDealModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [storyModalOpen, dealModalOpen]);

  const loadStories = async () => {
    setLoadingStories(true);
    try {
      const data = await onApiRequest(
        `/api/engagement/stories?storeId=${encodeURIComponent(store.id)}&all=true`
      );
      if (Array.isArray(data?.stories)) setStories(data.stories);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStories(false);
    }
  };

  const loadDeals = async () => {
    setLoadingDeals(true);
    try {
      const data = await onApiRequest(
        `/api/engagement/flash-deals?storeId=${encodeURIComponent(store.id)}&all=true`
      );
      if (Array.isArray(data?.flashDeals)) setDeals(data.flashDeals);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDeals(false);
    }
  };

  useEffect(() => {
    void loadStories();
    void loadDeals();
  }, [store.id]);

  // Handle auto-population from product selection for story
  const handleSelectProductForStory = (prodId: string) => {
    setSelectedProductIdForStory(prodId);
    if (!prodId) return;
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      if (prod.image && !storyMediaUrl) setStoryMediaUrl(prod.image);
      if (!storyCaption) {
        setStoryCaption(`عرض مميز على ${prod.title} بـ ${formatYER(prod.price)}! اطلب الآن مع التوصيل.`);
      }
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyCaption.trim() || !storyMediaUrl.trim()) {
      onErrorToast('يرجى كتابة وصف القصة وتحديد صورة أو فيديو.');
      return;
    }
    setPostingStory(true);
    try {
      const data = await onApiRequest('/api/engagement/stories', {
        method: 'POST',
        body: JSON.stringify({
          storeId: store.id,
          caption: storyCaption.trim(),
          mediaUrl: storyMediaUrl.trim(),
          mediaType: storyMediaType,
          durationHours: Number(storyDurationHours) || 24,
          ctaLabel: storyCtaLabel.trim() || 'استعرض العرض',
          linkedEntityType: selectedProductIdForStory ? 'product' : 'store',
          linkedEntityId: selectedProductIdForStory || store.id,
        }),
      });
      if (data?.ok && data.story) {
        setStories((prev) => [data.story, ...prev]);
        setStoryCaption('');
        setStoryMediaUrl('');
        setSelectedProductIdForStory('');
        setStoryModalOpen(false);
        onSuccessToast('تم نشر قصتك بنجاح في الواجهة التفاعلية للسوق!');
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر نشر القصة.');
    } finally {
      setPostingStory(false);
    }
  };

  const handleToggleStoryActive = async (story: StoryItem) => {
    try {
      const data = await onApiRequest(`/api/engagement/stories/${story.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !story.active }),
      });
      if (data?.ok) {
        setStories((prev) =>
          prev.map((s) => (s.id === story.id ? { ...s, active: !s.active } : s))
        );
        onSuccessToast(`تم ${!story.active ? 'تنشيط' : 'إخفاء'} القصة.`);
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث القصة.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      const data = await onApiRequest(`/api/engagement/stories/${storyId}`, {
        method: 'DELETE',
      });
      if (data?.ok) {
        setStories((prev) => prev.filter((s) => s.id !== storyId));
        setConfirmDeleteStoryId(null);
        onSuccessToast('تم حذف القصة بنجاح.');
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حذف القصة.');
    }
  };

  // Deals actions
  const selectedDealProduct = products.find((p) => p.id === dealProductId);

  const handleCreateFlashDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDealProduct) {
      onErrorToast('يرجى اختيار منتج من متجرك أولاً.');
      return;
    }
    const cleanPrice = Number(dealPrice);
    if (!Number.isFinite(cleanPrice) || cleanPrice <= 0) {
      onErrorToast('يرجى تحديد سعر العرض الترويجي بشكل صحيح.');
      return;
    }
    if (cleanPrice >= selectedDealProduct.price) {
      onErrorToast('سعر عرض الفلاش يجب أن يكون أقل من السعر الأصلي للمنتج.');
      return;
    }
    setCreatingDeal(true);
    try {
      const data = await onApiRequest('/api/engagement/flash-deals', {
        method: 'POST',
        body: JSON.stringify({
          storeId: store.id,
          productId: selectedDealProduct.id,
          title: selectedDealProduct.title,
          image: selectedDealProduct.image,
          dealPrice: cleanPrice,
          originalPrice: selectedDealProduct.price,
          allocatedQty: Number(dealAllocatedQty) || 10,
          durationHours: Number(dealDurationHours) || 24,
        }),
      });
      if (data?.ok && data.flashDeal) {
        setDeals((prev) => [data.flashDeal, ...prev]);
        setDealPrice('');
        setDealModalOpen(false);
        onSuccessToast('تم تفعيل عرض الفلاش بنجاح وظهوره في السوق!');
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إنشاء عرض الفلاش.');
    } finally {
      setCreatingDeal(false);
    }
  };

  const handleToggleDealActive = async (deal: FlashDealItem) => {
    try {
      const data = await onApiRequest(`/api/engagement/flash-deals/${deal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !deal.active }),
      });
      if (data?.ok) {
        setDeals((prev) =>
          prev.map((d) => (d.id === deal.id ? { ...d, active: !d.active } : d))
        );
        onSuccessToast(`تم ${!deal.active ? 'تنشيط' : 'إيقاف'} عرض الفلاش.`);
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تحديث العرض.');
    }
  };

  const handleDeleteDeal = async (dealId: string) => {
    try {
      const data = await onApiRequest(`/api/engagement/flash-deals/${dealId}`, {
        method: 'DELETE',
      });
      if (data?.ok) {
        setDeals((prev) => prev.filter((d) => d.id !== dealId));
        setConfirmDeleteDealId(null);
        onSuccessToast('تم حذف عرض الفلاش بنجاح.');
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حذف العرض.');
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Subtab Switcher — only rendered when uncontrolled */}
      {!controlledSection && (
        <div className="flex items-center gap-2 p-1.5 bg-stone-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setInternalSection('stories')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeSection === 'stories'
                ? 'bg-[#0E7C5B] text-white shadow-sm'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <Play className="w-4 h-4" />
            <span>القصص الحية والمقاطع السريعة ({stories.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setInternalSection('deals')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeSection === 'deals'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>عروض الفلاش التنازلية ({deals.length})</span>
          </button>
        </div>
      )}

      {/* 1. Stories Section */}
      {activeSection === 'stories' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
              <Play className="w-4 h-4 text-[#0E7C5B]" />
              <span>قصص متجرك المنشورة</span>
              <span className="text-xs font-normal text-stone-500 font-mono">({stories.length})</span>
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingStories}
                onClick={() => void loadStories()}
                className="min-h-[38px] px-3 text-xs font-semibold text-stone-600 hover:text-stone-900 border border-[#D1CEC5] rounded-xl flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingStories ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
              <button
                type="button"
                onClick={() => setStoryModalOpen(true)}
                className="min-h-[38px] px-4 bg-[#0E7C5B] hover:bg-[#0A6348] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>نشر قصة جديدة</span>
              </button>
            </div>
          </div>

          {storyModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="نشر قصة حية لمتجرك في السوق"
              onClick={(e) => {
                if (e.target === e.currentTarget) setStoryModalOpen(false);
              }}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <form
                onSubmit={handleCreateStory}
                className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                  <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
                    <Play className="w-4 h-4 text-[#0E7C5B]" />
                    <span>نشر قصة حية لمتجرك في السوق</span>
                  </h3>
                  <button
                    type="button"
                    aria-label="إغلاق"
                    onClick={() => setStoryModalOpen(false)}
                    className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    ربط بمنتج من متجرك (اختياري)
                  </label>
                  <select
                    value={selectedProductIdForStory}
                    onChange={(e) => handleSelectProductForStory(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="">عام عن المتجر (بدون منتج محدد)</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} · {formatYER(p.price)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    نص ووصف القصة *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={storyCaption}
                    onChange={(e) => setStoryCaption(e.target.value)}
                    placeholder="اكتب وصفاً مشوقاً عن العرض أو المنتجات الجديدة..."
                    className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      نوع الوسائط
                    </label>
                    <select
                      value={storyMediaType}
                      onChange={(e) => setStoryMediaType(e.target.value as 'image' | 'video')}
                      className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                    >
                      <option value="image">صورة (Image)</option>
                      <option value="video">فيديو سريع (Video/Reel)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      مدة ظهور القصة
                    </label>
                    <select
                      value={storyDurationHours}
                      onChange={(e) => setStoryDurationHours(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                    >
                      <option value="12">12 ساعة</option>
                      <option value="24">24 ساعة (يوم كامل)</option>
                      <option value="48">48 ساعة (يومان)</option>
                      <option value="72">72 ساعة (3 أيام)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    رابط صورة أو مقطع القصة *
                  </label>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      required
                      value={storyMediaUrl}
                      onChange={(e) => setStoryMediaUrl(e.target.value)}
                      placeholder="https://... أو ارفع/ابحث"
                      className="flex-1 min-w-[160px] min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setWebSearchOpen(true)}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-xl text-xs font-semibold cursor-pointer shrink-0 hover:bg-[#E0E7FF]"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>بحث ويب</span>
                    </button>
                    <label className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-xl text-xs font-semibold cursor-pointer shrink-0 hover:bg-[#ECFDF5]">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>رفع صورة</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            const d = await compressImageToDataUrl(f, 1080, 0.85);
                            setStoryMediaUrl(d);
                          } catch {
                            onErrorToast('تعذر رفع الصورة.');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    نص زر الإجراء (CTA)
                  </label>
                  <input
                    type="text"
                    value={storyCtaLabel}
                    onChange={(e) => setStoryCtaLabel(e.target.value)}
                    placeholder="مثال: استعرض العرض أو اطلب الآن"
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => setStoryModalOpen(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={postingStory}
                    className="min-h-[42px] px-5 inline-flex items-center justify-center gap-2 bg-[#0E7C5B] hover:bg-[#0A6348] text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>{postingStory ? 'جارٍ نشر القصة...' : 'نشر القصة الآن'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

            {stories.length === 0 ? (
              <div className="text-center py-12 space-y-2 text-stone-500">
                <Play className="w-10 h-10 mx-auto text-stone-300 stroke-1" />
                <p className="text-xs font-bold text-stone-700">لم تنشر أي قصص بعد لمتجرك.</p>
                <p className="text-[11px] text-stone-400 max-w-sm mx-auto">
                  القصص والمقاطع القصيرة تزيد من مشاهدات متجرك وتجلب عملاء جدد مباشرة من واجهة السوق!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {stories.map((s) => (
                  <div
                    key={s.id}
                    className={`p-3.5 rounded-xl border flex gap-3.5 transition-colors ${
                      s.active
                        ? 'bg-white border-stone-200'
                        : 'bg-stone-50 border-stone-300 opacity-75'
                    }`}
                  >
                    <div className="w-16 h-22 rounded-lg bg-black overflow-hidden relative shrink-0">
                      {s.mediaType === 'video' ? (
                        <div className="w-full h-full flex items-center justify-center bg-stone-900 text-white">
                          <Video className="w-5 h-5 text-amber-400" />
                        </div>
                      ) : (
                        <img
                          src={s.mediaUrl}
                          alt=""
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
                          }}
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              s.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {s.active ? 'نشطة في الواجهة' : 'متوقفة مؤقتاً'}
                          </span>
                          <span className="text-[10px] text-stone-400 font-mono">
                            {new Date(s.createdAt).toLocaleDateString('ar-YE')}
                          </span>
                        </div>
                        <p className="text-xs text-stone-800 font-medium mt-1 leading-snug">
                          {s.caption}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-stone-100 mt-2">
                        <div className="flex items-center gap-3 text-xs text-stone-500 font-mono">
                          <span className="flex items-center gap-1">
                            <Eye className="w-3.5 h-3.5 text-blue-500" />
                            {s.viewsCount}
                          </span>
                          <span className="flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-rose-500" />
                            {s.likesCount}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleStoryActive(s)}
                            className="text-xs font-semibold px-2.5 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center gap-1 cursor-pointer"
                          >
                            {s.active ? (
                              <>
                                <EyeOff className="w-3 h-3 text-stone-500" />
                                <span>إخفاء</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3 text-emerald-600" />
                                <span>تنشيط</span>
                              </>
                            )}
                          </button>
                          {confirmDeleteStoryId === s.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteStory(s.id)}
                                className="text-xs font-bold px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStoryId(null)}
                                className="text-xs font-semibold px-2.5 py-1 rounded bg-stone-200 text-stone-700 cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStoryId(s.id)}
                              className="text-xs font-semibold px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
      )}

      {/* 2. Flash Deals Section */}
      {activeSection === 'deals' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-600" />
              <span>عروض الفلاش الخاصة بمتجرك</span>
              <span className="text-xs font-normal text-stone-500 font-mono">({deals.length})</span>
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingDeals}
                onClick={() => void loadDeals()}
                className="min-h-[38px] px-3 text-xs font-semibold text-stone-600 hover:text-stone-900 border border-[#D1CEC5] rounded-xl flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDeals ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
              <button
                type="button"
                onClick={() => setDealModalOpen(true)}
                className="min-h-[38px] px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>إطلاق عرض فلاش</span>
              </button>
            </div>
          </div>

          {dealModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="إطلاق عرض فلاش ترويجي سريع"
              onClick={(e) => {
                if (e.target === e.currentTarget) setDealModalOpen(false);
              }}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <form
                onSubmit={handleCreateFlashDeal}
                className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                  <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-600" />
                    <span>إطلاق عرض فلاش ترويجي سريع</span>
                  </h3>
                  <button
                    type="button"
                    aria-label="إغلاق"
                    onClick={() => setDealModalOpen(false)}
                    className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    اختر المنتج من مخزونك *
                  </label>
                  <select
                    value={dealProductId}
                    onChange={(e) => setDealProductId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} · السعر الحالي: {formatYER(p.price)}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDealProduct && (
                  <div className="p-3 bg-stone-50 rounded-xl flex items-center gap-3 border border-stone-200">
                    <img
                      src={selectedDealProduct.image}
                      alt=""
                      className="w-12 h-12 rounded-lg object-cover bg-white shrink-0"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src =
                          '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 truncate">
                        {selectedDealProduct.title}
                      </p>
                      <p className="text-[11px] text-stone-500 font-mono">
                        السعر الأصلي: {formatYER(selectedDealProduct.price)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      سعر العرض المخفض (ر.ي) *
                    </label>
                    <input
                      type="number"
                      required
                      value={dealPrice}
                      onChange={(e) => setDealPrice(e.target.value)}
                      placeholder="مثال: 15000"
                      className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl font-bold text-amber-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      الكمية المخصصة للعرض
                    </label>
                    <input
                      type="number"
                      value={dealAllocatedQty}
                      onChange={(e) => setDealAllocatedQty(e.target.value)}
                      placeholder="مثال: 10"
                      className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    مدة سريان العرض
                  </label>
                  <select
                    value={dealDurationHours}
                    onChange={(e) => setDealDurationHours(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="6">6 ساعات</option>
                    <option value="12">12 ساعة</option>
                    <option value="24">24 ساعة (يوم كامل)</option>
                    <option value="48">48 ساعة (يومان)</option>
                    <option value="72">72 ساعة (3 أيام)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => setDealModalOpen(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={creatingDeal}
                    className="min-h-[42px] px-5 inline-flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    <Flame className="w-4 h-4" />
                    <span>{creatingDeal ? 'جارٍ إطلاق العرض...' : 'إطلاق عرض الفلاش'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

            {deals.length === 0 ? (
              <div className="text-center py-12 space-y-2 text-stone-500">
                <Flame className="w-10 h-10 mx-auto text-stone-300 stroke-1" />
                <p className="text-xs font-bold text-stone-700">لا توجد عروض فلاش نشطة لمتجرك.</p>
                <p className="text-[11px] text-stone-400 max-w-sm mx-auto">
                  عروض الفلاش تحفز الزوار على الطلب الفوري وتظهر في عداد العروض التنازلي على الصفحة الرئيسية!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {deals.map((d) => {
                  const discount = d.originalPrice > d.dealPrice
                    ? Math.round(((d.originalPrice - d.dealPrice) / d.originalPrice) * 100)
                    : 0;
                  const claimedPercent = d.allocatedQty > 0
                    ? Math.min(100, Math.round((d.claimedQty / d.allocatedQty) * 100))
                    : 0;

                  return (
                    <div
                      key={d.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        d.active ? 'bg-white border-stone-200' : 'bg-stone-50 border-stone-300 opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={d.image}
                          alt=""
                          className="w-14 h-14 rounded-lg object-cover bg-stone-100 shrink-0"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
                          }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-stone-900 truncate">
                              {d.title}
                            </h4>
                            {discount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                -{discount}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs mt-1">
                            <span className="font-bold text-amber-600 font-mono">
                              {formatYER(d.dealPrice)}
                            </span>
                            {d.originalPrice > d.dealPrice && (
                              <span className="line-through text-stone-400 text-[11px] font-mono">
                                {formatYER(d.originalPrice)}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-2">
                            <div className="w-24 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-amber-500 rounded-full"
                                style={{ width: `${claimedPercent}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-stone-500 font-mono">
                              محجوز {d.claimedQty} من {d.allocatedQty}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-stone-100">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            d.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {d.active ? 'نشط في السوق' : 'متوقف'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleDealActive(d)}
                            className="px-2.5 py-1 text-xs rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                          >
                            {d.active ? 'إيقاف' : 'تنشيط'}
                          </button>
                          {confirmDeleteDealId === d.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteDeal(d.id)}
                                className="px-2.5 py-1 text-xs font-bold rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDealId(null)}
                                className="px-2.5 py-1 text-xs font-semibold rounded bg-stone-200 text-stone-700 cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDealId(d.id)}
                              className="px-2.5 py-1 text-xs rounded bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
      )}

      <WebMediaSearchModal
        isOpen={webSearchOpen}
        initialMode={storyMediaType === 'video' ? 'video' : 'image'}
        initialQuery={
          storyCaption.trim() ||
          products.find((p) => p.id === selectedProductIdForStory)?.title ||
          store.name
        }
        onClose={() => setWebSearchOpen(false)}
        onSelectImage={(url) => {
          setStoryMediaUrl(url);
          setStoryMediaType('image');
        }}
        onSelectVideo={(url) => {
          setStoryMediaUrl(url);
          setStoryMediaType('video');
        }}
      />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Flame,
  Heart,
  ImagePlus,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import type { SiteContentConfig, TodayPickConfig } from '../../types/platform';
import { compressImageToDataUrl } from '../../utils/imageHelpers';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import { WebMediaSearchModal } from '../media/WebMediaSearchModal';

interface EngagementHubCmsTabProps {
  draft: SiteContentConfig;
  onUpdateDraft: (patch: Partial<SiteContentConfig>) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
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

export const EngagementHubCmsTab: React.FC<EngagementHubCmsTabProps> = ({
  draft,
  onUpdateDraft,
  onSave,
  saving,
  onStatus,
  onError,
}) => {
  const currentPick: TodayPickConfig = draft.todayPick || {
    enabled: true,
    badgeText: 'مختارات كنز اليوم',
    productId: '',
    storeId: '',
    customTitle: '',
    customDescription: '',
    customImage: '',
    ctaLabel: 'استعرض العرض',
  };

  const updatePick = (patch: Partial<TodayPickConfig>) => {
    onUpdateDraft({
      todayPick: {
        ...currentPick,
        ...patch,
      },
    });
  };

  // Stories management
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loadingStories, setLoadingStories] = useState(false);
  const [newStoryCaption, setNewStoryCaption] = useState('');
  const [newStoryMediaUrl, setNewStoryMediaUrl] = useState('');
  const [newStoryMediaType, setNewStoryMediaType] = useState<'image' | 'video'>('image');
  const [newStoryDurationHours, setNewStoryDurationHours] = useState('24');
  const [newStoryCta, setNewStoryCta] = useState('استعرض العرض');
  const [postingStory, setPostingStory] = useState(false);

  // Flash deals management
  const [deals, setDeals] = useState<FlashDealItem[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [newDealProductId, setNewDealProductId] = useState('');
  const [newDealTitle, setNewDealTitle] = useState('');
  const [newDealImage, setNewDealImage] = useState('');
  const [newDealOriginalPrice, setNewDealOriginalPrice] = useState('');
  const [newDealPrice, setNewDealPrice] = useState('');
  const [newDealAllocatedQty, setNewDealAllocatedQty] = useState('20');
  const [newDealDurationHours, setNewDealDurationHours] = useState('24');
  const [creatingDeal, setCreatingDeal] = useState(false);

  // Inline delete confirmation (avoid window.confirm in iframe)
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<string | null>(null);
  const [confirmDeleteDealId, setConfirmDeleteDealId] = useState<string | null>(null);
  const [webSearchTarget, setWebSearchTarget] = useState<'story' | 'deal' | null>(null);

  // Catalog products/stores for Today's Pick & Flash Deals selectors
  const [catalogProducts, setCatalogProducts] = useState<
    Array<{ id: string; storeId: string; title: string; price: number; image: string }>
  >([]);
  const [catalogStores, setCatalogStores] = useState<
    Array<{ id: string; name: string; governorate?: string }>
  >([]);

  const getAuthHeader = () => {
    const token =
      window.sessionStorage.getItem('kanz_session_token') ||
      window.localStorage.getItem('kanz_session_token') ||
      window.localStorage.getItem('wasla_session_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  const loadStories = async () => {
    setLoadingStories(true);
    try {
      const res = await fetch('/api/engagement/stories?all=true', {
        headers: getAuthHeader(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.stories)) setStories(data.stories);
      }
    } catch {
      // offline / transient
    } finally {
      setLoadingStories(false);
    }
  };

  const loadDeals = async () => {
    setLoadingDeals(true);
    try {
      const res = await fetch('/api/engagement/flash-deals?all=true', {
        headers: getAuthHeader(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.flashDeals)) setDeals(data.flashDeals);
      }
    } catch {
      // offline / transient
    } finally {
      setLoadingDeals(false);
    }
  };

  const loadCatalog = async () => {
    try {
      const res = await fetch('/api/public/catalog');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.products)) setCatalogProducts(data.products);
        if (Array.isArray(data.stores)) setCatalogStores(data.stores);
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadStories();
    void loadDeals();
    void loadCatalog();
  }, []);

  const handleToggleStoryActive = async (story: StoryItem) => {
    try {
      const res = await fetch(`/api/engagement/stories/${story.id}`, {
        method: 'PATCH',
        headers: getAuthHeader(),
        credentials: 'include',
        body: JSON.stringify({ active: !story.active }),
      });
      if (res.ok) {
        setStories((prev) =>
          prev.map((s) => (s.id === story.id ? { ...s, active: !s.active } : s))
        );
        onStatus(`تم ${!story.active ? 'تنشيط' : 'إخفاء'} القصة بنجاح.`);
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر تغيير حالة القصة.');
      }
    } catch {
      onError('حدث خطأ أثناء تعديل حالة القصة.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      const res = await fetch(`/api/engagement/stories/${storyId}`, {
        method: 'DELETE',
        headers: getAuthHeader(),
        credentials: 'include',
      });
      if (res.ok) {
        setStories((prev) => prev.filter((s) => s.id !== storyId));
        setConfirmDeleteStoryId(null);
        onStatus('تم حذف القصة بنجاح.');
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر حذف القصة.');
      }
    } catch {
      onError('حدث خطأ أثناء حذف القصة.');
    }
  };

  const handleCreateOfficialStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoryCaption.trim() || !newStoryMediaUrl.trim()) {
      onError('يرجى كتابة وصف القصة وإرفاق صورة أو فيديو.');
      return;
    }
    setPostingStory(true);
    try {
      const res = await fetch('/api/engagement/stories', {
        method: 'POST',
        headers: getAuthHeader(),
        credentials: 'include',
        body: JSON.stringify({
          caption: newStoryCaption.trim(),
          mediaUrl: newStoryMediaUrl.trim(),
          mediaType: newStoryMediaType,
          durationHours: Number(newStoryDurationHours) || 24,
          ctaLabel: newStoryCta.trim() || 'استعرض العرض',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.story) setStories((prev) => [data.story, ...prev]);
        setNewStoryCaption('');
        setNewStoryMediaUrl('');
        onStatus('تم نشر القصة الرسمية في واجهة السوق بنجاح.');
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر نشر القصة.');
      }
    } catch {
      onError('حدث خطأ في الاتصال أثناء نشر القصة.');
    } finally {
      setPostingStory(false);
    }
  };

  const handleToggleDealActive = async (deal: FlashDealItem) => {
    try {
      const res = await fetch(`/api/engagement/flash-deals/${deal.id}`, {
        method: 'PATCH',
        headers: getAuthHeader(),
        credentials: 'include',
        body: JSON.stringify({ active: !deal.active }),
      });
      if (res.ok) {
        setDeals((prev) =>
          prev.map((d) => (d.id === deal.id ? { ...d, active: !d.active } : d))
        );
        onStatus(`تم ${!deal.active ? 'تنشيط' : 'إيقاف'} عرض الفلاش بنجاح.`);
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر تغيير حالة عرض الفلاش.');
      }
    } catch {
      onError('حدث خطأ أثناء تعديل عرض الفلاش.');
    }
  };

  const handleDeleteDeal = async (dealId: string) => {
    try {
      const res = await fetch(`/api/engagement/flash-deals/${dealId}`, {
        method: 'DELETE',
        headers: getAuthHeader(),
        credentials: 'include',
      });
      if (res.ok) {
        setDeals((prev) => prev.filter((d) => d.id !== dealId));
        setConfirmDeleteDealId(null);
        onStatus('تم حذف عرض الفلاش بنجاح.');
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر حذف عرض الفلاش.');
      }
    } catch {
      onError('حدث خطأ أثناء حذف عرض الفلاش.');
    }
  };

  const handleCreateFlashDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrice = Number(newDealPrice);
    if (!newDealTitle.trim() || !newDealImage.trim() || !cleanPrice || cleanPrice <= 0) {
      onError('يرجى ملء جميع حقول عرض الفلاش (العنوان، الصورة، وسعر العرض).');
      return;
    }
    setCreatingDeal(true);
    try {
      const linkedProduct = newDealProductId
        ? catalogProducts.find((p) => p.id === newDealProductId)
        : undefined;
      const res = await fetch('/api/engagement/flash-deals', {
        method: 'POST',
        headers: getAuthHeader(),
        credentials: 'include',
        body: JSON.stringify({
          productId: linkedProduct?.id || undefined,
          storeId: linkedProduct?.storeId || undefined,
          title: newDealTitle.trim(),
          image: newDealImage.trim(),
          dealPrice: cleanPrice,
          originalPrice: Number(newDealOriginalPrice) || linkedProduct?.price || Math.round(cleanPrice * 1.3),
          allocatedQty: Number(newDealAllocatedQty) || 20,
          durationHours: Number(newDealDurationHours) || 24,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.flashDeal) setDeals((prev) => [data.flashDeal, ...prev]);
        setNewDealProductId('');
        setNewDealTitle('');
        setNewDealImage('');
        setNewDealPrice('');
        setNewDealOriginalPrice('');
        onStatus('تم إنشاء عرض الفلاش ونشره بنجاح في الواجهة التفاعلية.');
      } else {
        const data = await res.json().catch(() => ({}));
        onError(data.error || 'تعذر إنشاء عرض الفلاش.');
      }
    } catch {
      onError('حدث خطأ أثناء إنشاء عرض الفلاش.');
    } finally {
      setCreatingDeal(false);
    }
  };

  const totalStoryViews = stories.reduce((acc, s) => acc + (s.viewsCount || 0), 0);
  const totalStoryLikes = stories.reduce((acc, s) => acc + (s.likesCount || 0), 0);
  const activeStoriesCount = stories.filter((s) => s.active).length;
  const activeDealsCount = deals.filter((d) => d.active).length;

  return (
    <div className="space-y-8" dir="rtl">
      {/* 1. Today's Pick (مختارات كنز اليوم) Hero Settings */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DFD7] pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>مختارات كنز اليوم (البطاقة المحورية الرئيسية في Bento Grid)</span>
            </h3>
            <p className="text-xs text-[#4B5563] mt-1">
              تحكم بالعرض المميز الذي يظهر في الواجهة الرئيسية للموقع كبطاقة محورية جذابة لكافة الزوار والعملاء.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#121619]">
              <input
                type="checkbox"
                checked={currentPick.enabled}
                onChange={(e) => updatePick({ enabled: e.target.checked })}
                className="w-4 h-4 text-[#0E7C5B] rounded border-[#D1CEC5]"
              />
              <span>تفعيل مختارات اليوم في الواجهة</span>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E7C5B] hover:bg-[#0A6348] text-white text-xs font-bold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cms-pick-product" className="block text-xs font-semibold text-[#121619] mb-1">
              المنتج المختار (اختياري — تلقائي عند الترك فارغاً)
            </label>
            <select
              id="cms-pick-product"
              value={currentPick.productId || ''}
              onChange={(e) => {
                const pid = e.target.value;
                const prod = catalogProducts.find((p) => p.id === pid);
                updatePick({
                  productId: pid,
                  storeId: prod ? prod.storeId : currentPick.storeId,
                });
              }}
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            >
              <option value="">تلقائي (أول منتج في السوق)</option>
              {catalogProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({Math.round(p.price).toLocaleString('en-US')} ر.ي)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cms-pick-store" className="block text-xs font-semibold text-[#121619] mb-1">
              المتجر المرتبط (اختياري)
            </label>
            <select
              id="cms-pick-store"
              value={currentPick.storeId || ''}
              onChange={(e) => updatePick({ storeId: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            >
              <option value="">تلقائي (متجر المنتج المختار)</option>
              {catalogStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.governorate ? ` · ${s.governorate}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#121619] mb-1">
              نص الشارة (Badge)
            </label>
            <input
              type="text"
              value={currentPick.badgeText}
              onChange={(e) => updatePick({ badgeText: e.target.value })}
              placeholder="مثال: مختارات كنز اليوم · عرض حصري"
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#121619] mb-1">
              نص زر الإجراء (CTA)
            </label>
            <input
              type="text"
              value={currentPick.ctaLabel || 'استعرض العرض'}
              onChange={(e) => updatePick({ ctaLabel: e.target.value })}
              placeholder="مثال: استعرض العرض أو اطلب الآن"
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#121619] mb-1">
              العنوان الرئيسي البارز
            </label>
            <input
              type="text"
              value={currentPick.customTitle || ''}
              onChange={(e) => updatePick({ customTitle: e.target.value })}
              placeholder="مثال: بن يمني فاخر حرازي درجة أولى — حمصة طازجة مع توصيل سريع"
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#121619] mb-1">
              الوصف الترويجي
            </label>
            <textarea
              rows={2}
              value={currentPick.customDescription || ''}
              onChange={(e) => updatePick({ customDescription: e.target.value })}
              placeholder="تصفّح القصص والعروض اليومية، احفظ ما يعجبك لتصلك تنبيهات هبوط السعر، واطلب بثقة مع الضمان المالي."
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-[#121619]">
              صورة مختارات اليوم (رابط أو رفع ملف)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={currentPick.customImage || ''}
                onChange={(e) => updatePick({ customImage: e.target.value })}
                placeholder="https://... أو /src/assets/... أو ارفع صورة مباشرة"
                className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg text-xs font-semibold cursor-pointer hover:bg-[#ECFDF5] shrink-0">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>رفع صورة من الجهاز</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await compressImageToDataUrl(file, 1600, 0.85);
                      updatePick({ customImage: dataUrl });
                      onStatus('تم رفع الصورة وضغطها بنجاح.');
                    } catch {
                      onError('فشل تجهيز الصورة المرفوعة.');
                    }
                  }}
                />
              </label>
            </div>
            {currentPick.customImage && (
              <div className="mt-2 w-48 h-24 rounded-lg overflow-hidden border border-[#D1CEC5] bg-stone-100 relative">
                <img
                  src={sanitizeSafeMediaUrl(currentPick.customImage, '')}
                  alt="معاينة الصورة"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Stories & Short Videos Management (إدارة القصص والمقاطع القصيرة) */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DFD7] pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
              <Play className="w-5 h-5 text-emerald-600" />
              <span>إدارة القصص الحية والمقاطع القصيرة (Stories & Reels)</span>
            </h3>
            <p className="text-xs text-[#4B5563] mt-1">
              مراقبة وتحكم بالقصص المعروضة في شريط القصص الدائري أعلى السوق، مع إمكانية نشر قصص ترويجية باسم المنصة.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingStories}
            onClick={() => void loadStories()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F7F6F2] hover:bg-[#EAE7DC] text-[#121619] rounded-lg border border-[#D1CEC5] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStories ? 'animate-spin' : ''}`} />
            <span>تحديث القصص</span>
          </button>
        </div>

        {/* Stories Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl text-center">
            <span className="text-xs text-[#6B7280]">إجمالي القصص</span>
            <p className="text-lg font-bold text-[#121619]">{stories.length}</p>
          </div>
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
            <span className="text-xs text-emerald-700">القصص النشطة حالياً</span>
            <p className="text-lg font-bold text-emerald-800">{activeStoriesCount}</p>
          </div>
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-center">
            <span className="text-xs text-blue-700">إجمالي المشاهدات</span>
            <p className="text-lg font-bold text-blue-800">{totalStoryViews}</p>
          </div>
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-center">
            <span className="text-xs text-rose-700">إجمالي التفاعلات الإعجاب</span>
            <p className="text-lg font-bold text-rose-800">{totalStoryLikes}</p>
          </div>
        </div>

        {/* Add Official Story Form */}
        <form
          onSubmit={handleCreateOfficialStory}
          className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-3"
        >
          <div className="flex items-center gap-2 font-bold text-xs text-stone-800">
            <Plus className="w-4 h-4 text-[#0E7C5B]" />
            <span>نشر قصة حية جديدة من الإدارة</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={newStoryCaption}
                onChange={(e) => setNewStoryCaption(e.target.value)}
                placeholder="اكتب وصفاً جذاباً للقصة (مثال: عروض نهاية الأسبوع الكبرى في صنعاء وعدن)..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div>
              <select
                value={newStoryMediaType}
                onChange={(e) => setNewStoryMediaType(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="image">صورة (Image)</option>
                <option value="video">فيديو سريع (Video/Reel)</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={newStoryMediaUrl}
                onChange={(e) => setNewStoryMediaUrl(e.target.value)}
                placeholder="رابط الوسائط (صورة/فيديو) أو ارفع/ابحث..."
                className="flex-1 min-w-[160px] min-h-[38px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              />
              <button
                type="button"
                onClick={() => setWebSearchTarget('story')}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-2 bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-lg text-xs font-semibold cursor-pointer shrink-0 hover:bg-[#E0E7FF]"
              >
                <Search className="w-3.5 h-3.5" />
                <span>بحث</span>
              </button>
              <label className="inline-flex items-center gap-1 min-h-[38px] px-3 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg text-xs font-semibold cursor-pointer shrink-0">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>رفع</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const d = await compressImageToDataUrl(f, 1080, 0.85);
                      setNewStoryMediaUrl(d);
                    } catch {
                      onError('تعذر رفع الصورة.');
                    }
                  }}
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={newStoryDurationHours}
                onChange={(e) => setNewStoryDurationHours(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="12">مدة 12 ساعة</option>
                <option value="24">مدة 24 ساعة (يوم)</option>
                <option value="48">مدة 48 ساعة (يومان)</option>
                <option value="72">مدة 72 ساعة (3 أيام)</option>
                <option value="168">مدة أسبوع (7 أيام)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={postingStory}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E7C5B] hover:bg-[#0A6348] text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{postingStory ? 'جارٍ النشر...' : 'نشر القصة الآن'}</span>
            </button>
          </div>
        </form>

        {/* Stories List Cards */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold text-[#121619]">قائمة القصص المسجلة في المنصة</h4>
          {stories.length === 0 ? (
            <p className="text-xs text-stone-500 py-4 text-center">لا توجد قصص منشورة حالياً.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stories.map((story) => (
                <div
                  key={story.id}
                  className={`p-3 rounded-xl border flex gap-3 transition-colors ${
                    story.active
                      ? 'bg-white border-stone-200'
                      : 'bg-stone-100/80 border-stone-300 opacity-75'
                  }`}
                >
                  <div className="w-16 h-24 rounded-lg bg-black overflow-hidden relative shrink-0">
                    {story.mediaType === 'video' ? (
                      <div className="w-full h-full flex items-center justify-center bg-stone-900 text-white">
                        <Video className="w-5 h-5 text-amber-400" />
                      </div>
                    ) : (
                      <img
                        src={story.mediaUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                        }}
                      />
                    )}
                    <span className="absolute bottom-1 right-1 px-1 bg-black/60 rounded text-[10px] text-white font-mono">
                      {story.mediaType === 'video' ? 'فيديو' : 'صورة'}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-stone-900 truncate">
                          {story.authorName}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            story.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {story.active ? 'نشطة' : 'متوقفة'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 line-clamp-2 mt-1 leading-snug">
                        {story.caption}
                      </p>
                    </div>

                    <div className="space-y-1 pt-1">
                      <div className="flex items-center gap-3 text-[11px] text-stone-500 font-mono">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-blue-500" />
                          {story.viewsCount}
                        </span>
                        <span className="flex items-center gap-1">
                          <Heart className="w-3 h-3 text-rose-500" />
                          {story.likesCount}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1 border-t border-stone-200">
                        <button
                          type="button"
                          onClick={() => void handleToggleStoryActive(story)}
                          className="text-[11px] font-semibold px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center gap-1 cursor-pointer"
                        >
                          {story.active ? (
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
                        {confirmDeleteStoryId === story.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteStory(story.id)}
                              className="text-[11px] font-bold px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStoryId(null)}
                              className="text-[11px] font-semibold px-2 py-1 rounded bg-stone-200 text-stone-700 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStoryId(story.id)}
                            className="text-[11px] font-semibold px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center gap-1 cursor-pointer"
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
      </section>

      {/* 3. Flash Deals Management (إدارة عروض الفلاش السريعة) */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DFD7] pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-600" />
              <span>إدارة عروض الفلاش السريعة (Flash Deals Hub)</span>
            </h3>
            <p className="text-xs text-[#4B5563] mt-1">
              عروض الخصم التنازلية المحددة بالوقت والكمية الظاهرة في بطاقة عروض الفلاش بالواجهة الرئيسية.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingDeals}
            onClick={() => void loadDeals()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F7F6F2] hover:bg-[#EAE7DC] text-[#121619] rounded-lg border border-[#D1CEC5] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDeals ? 'animate-spin' : ''}`} />
            <span>تحديث العروض</span>
          </button>
        </div>

        {/* Create Flash Deal Form */}
        <form
          onSubmit={handleCreateFlashDeal}
          className="p-4 bg-amber-50/50 border border-amber-200/80 rounded-xl space-y-3"
        >
          <div className="flex items-center gap-2 font-bold text-xs text-amber-900">
            <Plus className="w-4 h-4 text-amber-600" />
            <span>إنشاء عرض فلاش ترويجي جديد</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-4">
              <label htmlFor="cms-deal-product" className="block text-[11px] font-semibold text-stone-700 mb-1">
                اختيار منتج من السوق (اختياري — يعبّئ الحقول تلقائياً)
              </label>
              <select
                id="cms-deal-product"
                value={newDealProductId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setNewDealProductId(pid);
                  const prod = catalogProducts.find((p) => p.id === pid);
                  if (prod) {
                    setNewDealTitle(prod.title);
                    setNewDealImage(prod.image);
                    setNewDealOriginalPrice(String(Math.round(prod.price)));
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="">عرض فلاش مخصص (إدخال يدوي)</option>
                {catalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({Math.round(p.price).toLocaleString('en-US')} ر.ي)
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                عنوان العرض / المنتج
              </label>
              <input
                type="text"
                value={newDealTitle}
                onChange={(e) => setNewDealTitle(e.target.value)}
                placeholder="مثال: لابتوب ديل كور آي 7 تخفيض فلاش..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                صورة العرض
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={newDealImage}
                  onChange={(e) => setNewDealImage(e.target.value)}
                  placeholder="رابط الصورة أو رفع/بحث..."
                  className="flex-1 min-w-[140px] min-h-[38px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setWebSearchTarget('deal')}
                  aria-label="بحث عن صورة العرض في Google"
                  className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-2 bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-lg text-xs font-semibold cursor-pointer shrink-0 hover:bg-[#E0E7FF]"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <label className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg text-xs font-semibold cursor-pointer shrink-0">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const d = await compressImageToDataUrl(f, 1080, 0.85);
                        setNewDealImage(d);
                      } catch {
                        onError('تعذر رفع الصورة.');
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                السعر الأصلي (ر.ي)
              </label>
              <input
                type="number"
                value={newDealOriginalPrice}
                onChange={(e) => setNewDealOriginalPrice(e.target.value)}
                placeholder="مثال: 50000"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                سعر الفلاش المخفض (ر.ي) *
              </label>
              <input
                type="number"
                value={newDealPrice}
                onChange={(e) => setNewDealPrice(e.target.value)}
                placeholder="مثال: 35000"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-bold text-amber-700"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                الكمية المتاحة بالعرض
              </label>
              <input
                type="number"
                value={newDealAllocatedQty}
                onChange={(e) => setNewDealAllocatedQty(e.target.value)}
                placeholder="مثال: 15"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                مدة سريان العرض
              </label>
              <select
                value={newDealDurationHours}
                onChange={(e) => setNewDealDurationHours(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="6">6 ساعات</option>
                <option value="12">12 ساعة</option>
                <option value="24">24 ساعة (يوم واحد)</option>
                <option value="48">48 ساعة (يومان)</option>
                <option value="72">72 ساعة (3 أيام)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={creatingDeal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{creatingDeal ? 'جارٍ الإنشاء...' : 'نشر عرض الفلاش الآن'}</span>
            </button>
          </div>
        </form>

        {/* Flash Deals List */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold text-[#121619]">عروض الفلاش الحالية في النظام ({deals.length})</h4>
          {deals.length === 0 ? (
            <p className="text-xs text-stone-500 py-4 text-center">لا توجد عروض فلاش مسجلة حالياً.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {deals.map((deal) => {
                const discount = deal.originalPrice > deal.dealPrice
                  ? Math.round(((deal.originalPrice - deal.dealPrice) / deal.originalPrice) * 100)
                  : 0;
                return (
                  <div
                    key={deal.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      deal.active ? 'bg-white border-stone-200' : 'bg-stone-100 border-stone-300 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={deal.image}
                        alt=""
                        className="w-14 h-14 rounded-lg object-cover bg-stone-100 shrink-0"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h5 className="text-xs font-bold text-stone-900 truncate">
                            {deal.title}
                          </h5>
                          {discount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              -{discount}%
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {deal.storeName}
                        </p>
                        <div className="flex items-center gap-2 text-xs mt-1">
                          <span className="font-bold text-amber-600 font-mono">
                            {Math.round(deal.dealPrice).toLocaleString('en-US')} ر.ي
                          </span>
                          {deal.originalPrice > deal.dealPrice && (
                            <span className="line-through text-stone-400 text-[11px] font-mono">
                              {Math.round(deal.originalPrice).toLocaleString('en-US')} ر.ي
                            </span>
                          )}
                          <span className="text-stone-300">·</span>
                          <span className="text-[11px] text-stone-500 font-mono">
                            محجوز {deal.claimedQty} من {deal.allocatedQty}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                          deal.active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {deal.active ? 'نشط' : 'متوقف'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleDealActive(deal)}
                          className="px-2 py-1 text-[11px] rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                        >
                          {deal.active ? 'إيقاف' : 'تنشيط'}
                        </button>
                        {confirmDeleteDealId === deal.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteDeal(deal.id)}
                              className="px-2 py-1 text-[11px] font-bold rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDealId(null)}
                              className="px-2 py-1 text-[11px] font-semibold rounded bg-stone-200 text-stone-700 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDealId(deal.id)}
                            className="px-2 py-1 text-[11px] rounded bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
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
      </section>

      <WebMediaSearchModal
        isOpen={webSearchTarget !== null}
        initialMode={webSearchTarget === 'story' && newStoryMediaType === 'video' ? 'video' : 'image'}
        initialQuery={webSearchTarget === 'story' ? newStoryCaption : newDealTitle}
        onClose={() => setWebSearchTarget(null)}
        onSelectImage={(url) => {
          if (webSearchTarget === 'story') {
            setNewStoryMediaUrl(url);
            setNewStoryMediaType('image');
          } else if (webSearchTarget === 'deal') {
            setNewDealImage(url);
          }
        }}
        onSelectVideo={
          webSearchTarget === 'story'
            ? (url) => {
                setNewStoryMediaUrl(url);
                setNewStoryMediaType('video');
              }
            : undefined
        }
      />
    </div>
  );
};

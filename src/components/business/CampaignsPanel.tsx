import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Clock3, Film, Flame, ImagePlus, Megaphone, Play, Plus, Upload } from 'lucide-react';
import type { BusinessOffer } from '../../types/platform';
import { evaluateOfferEffectiveStatus } from '../../utils/businessEngine';
import { formatYER } from '../../utils/commissionEngine';
import type { BusinessCommonProps } from './businessTypes';

interface MerchantStory {
  id: string;
  storeId: string;
  authorName: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  caption: string;
  active: boolean;
  expiresAt: string;
  createdAt: string;
}

function toLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('تعذر قراءة الملف.'));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف.'));
    reader.readAsDataURL(file);
  });
}

export const CampaignsPanel: React.FC<BusinessCommonProps> = ({
  workspace,
  onRefresh,
  onApiRequest,
  onSuccessToast,
  onErrorToast,
  isOnline,
}) => {
  const { store, products } = workspace;
  const [stories, setStories] = useState<MerchantStory[]>([]);
  const [loadingStories, setLoadingStories] = useState(true);
  const [storyBusy, setStoryBusy] = useState(false);
  const [flashBusy, setFlashBusy] = useState(false);
  const [caption, setCaption] = useState('');
  const [storyDuration, setStoryDuration] = useState('24');
  const [storyProductId, setStoryProductId] = useState('');
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreview, setStoryPreview] = useState('');
  const [storyMediaType, setStoryMediaType] = useState<'image' | 'video'>('image');
  const [flashProductId, setFlashProductId] = useState('');
  const [flashTitle, setFlashTitle] = useState('');
  const [flashPrice, setFlashPrice] = useState('');
  const [flashQuantity, setFlashQuantity] = useState('5');
  const [flashStartsAt, setFlashStartsAt] = useState(() => toLocalInput(new Date()));
  const [flashEndsAt, setFlashEndsAt] = useState(() => toLocalInput(new Date(Date.now() + 6 * 3600_000)));
  const [now, setNow] = useState(Date.now());

  const sellableProducts = useMemo(
    () => products.filter((product) => !product.isService && product.inStock !== false),
    [products]
  );
  const selectedProduct = sellableProducts.find((product) => product.id === flashProductId);
  const flashOffers = workspace.offers.filter((offer) => offer.isFlashDeal);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!flashProductId && sellableProducts[0]) setFlashProductId(sellableProducts[0].id);
  }, [flashProductId, sellableProducts]);

  useEffect(() => {
    if (!storyProductId && products[0]) setStoryProductId(products[0].id);
  }, [products, storyProductId]);

  useEffect(() => {
    let active = true;
    setLoadingStories(true);
    void onApiRequest<{ stories: MerchantStory[] }>(
      `/api/business/${encodeURIComponent(store.id)}/stories`
    ).then((data) => {
      if (active) setStories(Array.isArray(data.stories) ? data.stories : []);
    }).catch((error: unknown) => {
      if (active) onErrorToast(error instanceof Error ? error.message : 'تعذر تحميل القصص.');
    }).finally(() => {
      if (active) setLoadingStories(false);
    });
    return () => { active = false; };
  }, [onApiRequest, onErrorToast, store.id]);

  useEffect(() => () => {
    if (storyPreview) URL.revokeObjectURL(storyPreview);
  }, [storyPreview]);

  const handleFileChange = (file?: File) => {
    if (!file) return;
    const video = file.type.startsWith('video/');
    const allowed = video
      ? ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)
      : ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const maxSize = video ? 12 * 1024 * 1024 : 3_500_000;
    if (!allowed || file.size > maxSize) {
      onErrorToast(video
        ? 'اختر فيديو MP4 أو WebM أو MOV بحجم لا يتجاوز 12 ميجابايت.'
        : 'اختر صورة JPG أو PNG أو WebP بحجم لا يتجاوز 3.5 ميجابايت.');
      return;
    }
    setStoryPreview(URL.createObjectURL(file));
    setStoryMediaType(video ? 'video' : 'image');
    setStoryFile(file);
  };

  const handleCreateStory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOnline) {
      onErrorToast('يتطلب نشر القصة اتصالاً بالإنترنت.');
      return;
    }
    if (!storyFile || !caption.trim()) {
      onErrorToast('أضف صورة أو فيديو واكتب وصف القصة.');
      return;
    }
    setStoryBusy(true);
    try {
      const upload = await onApiRequest<{ url: string }>('/api/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: await readAsDataUrl(storyFile) }),
      });
      const created = await onApiRequest<{ story: MerchantStory }>(
        `/api/business/${encodeURIComponent(store.id)}/stories`,
        {
          method: 'POST',
          body: JSON.stringify({
            caption: caption.trim(),
            mediaUrl: upload.url,
            mediaType: storyMediaType,
            durationHours: Number(storyDuration),
            productId: storyProductId || undefined,
          }),
        }
      );
      setStories((previous) => [created.story, ...previous]);
      setCaption('');
      setStoryFile(null);
      setStoryPreview('');
      onSuccessToast('نُشرت القصة في المتجر العام.');
    } catch (error) {
      onErrorToast(error instanceof Error ? error.message : 'تعذر نشر القصة.');
    } finally {
      setStoryBusy(false);
    }
  };

  const handleArchiveStory = async (story: MerchantStory) => {
    try {
      await onApiRequest(`/api/business/${encodeURIComponent(store.id)}/stories/${encodeURIComponent(story.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: false }),
      });
      setStories((previous) => previous.map((item) => item.id === story.id ? { ...item, active: false } : item));
      onSuccessToast('تم إيقاف عرض القصة.');
    } catch (error) {
      onErrorToast(error instanceof Error ? error.message : 'تعذر أرشفة القصة.');
    }
  };

  const handleCreateFlash = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOnline) {
      onErrorToast('يتطلب نشر عرض الفلاش اتصالاً بالإنترنت.');
      return;
    }
    if (!selectedProduct) {
      onErrorToast('أضف منتجاً متاحاً للمخزون أولاً.');
      return;
    }
    const quantity = Math.floor(Number(flashQuantity));
    const price = Math.round(Number(flashPrice));
    const starts = Date.parse(flashStartsAt);
    const ends = Date.parse(flashEndsAt);
    if (price <= 0 || price >= selectedProduct.price) {
      onErrorToast('يجب أن يكون سعر الفلاش أقل من سعر المنتج وأكبر من صفر.');
      return;
    }
    if (quantity < 1 || (selectedProduct.trackInventory !== false && quantity > (selectedProduct.stockQty ?? 0))) {
      onErrorToast('كمية العرض يجب أن تكون ضمن المخزون المتاح.');
      return;
    }
    if (!Number.isFinite(starts) || !Number.isFinite(ends) || starts < Date.now() - 60_000 || ends <= starts) {
      onErrorToast('حدد وقت بداية حالي أو مستقبلي ووقت انتهاء بعده.');
      return;
    }
    setFlashBusy(true);
    try {
      await onApiRequest(`/api/business/${encodeURIComponent(store.id)}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProduct.id,
          title: flashTitle.trim() || `عرض فلاش: ${selectedProduct.title}`,
          offerPrice: price,
          maxQuantity: quantity,
          startsAt: new Date(starts).toISOString(),
          endsAt: new Date(ends).toISOString(),
          publishedToStorefront: true,
          isFlashDeal: true,
        }),
      });
      setFlashTitle('');
      setFlashPrice('');
      onSuccessToast('تم نشر عرض الفلاش وربطه بسعر الطلب ومخزون المتجر.');
      await onRefresh();
    } catch (error) {
      onErrorToast(error instanceof Error ? error.message : 'تعذر نشر عرض الفلاش.');
    } finally {
      setFlashBusy(false);
    }
  };

  const handleToggleFlash = async (offer: BusinessOffer) => {
    try {
      await onApiRequest(`/api/business/${encodeURIComponent(store.id)}/offers/${encodeURIComponent(offer.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ publishedToStorefront: !offer.publishedToStorefront, isFlashDeal: true }),
      });
      onSuccessToast(offer.publishedToStorefront ? 'تم إيقاف عرض الفلاش.' : 'تم نشر عرض الفلاش.');
      await onRefresh();
    } catch (error) {
      onErrorToast(error instanceof Error ? error.message : 'تعذر تحديث عرض الفلاش.');
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-4">
        <div>
          <h1 className="text-lg font-bold text-[#121619] flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#0E7C5B]" /> التسويق والحملات
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">قصص المتجر وعروض فلاش مرتبطة بالمنتجات والمخزون.</p>
        </div>
        {!isOnline && <span className="text-xs font-bold text-[#B91C1C]">غير متصل</span>}
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <section className="space-y-4">
          <form onSubmit={handleCreateStory} className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-3">
            <h2 className="font-bold text-sm flex items-center gap-2"><Film className="w-4 h-4 text-[#0E7C5B]" /> نشر قصة للمتجر</h2>
            <label className="block text-xs font-semibold text-[#475569]" htmlFor="campaign-story-caption">وصف القصة</label>
            <textarea
              id="campaign-story-caption"
              maxLength={180}
              required
              rows={2}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="اكتب وصفاً قصيراً للمنتج أو العرض"
              className="w-full rounded-lg border border-[#D1CEC5] bg-white px-3 py-2 text-sm"
            />
            <div className="flex items-center justify-between text-[11px] text-[#64748B]"><span>{caption.length}/180</span><span>تختفي القصة تلقائياً بعد المدة المختارة</span></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#475569]">ربط بمنتج
                <select value={storyProductId} onChange={(event) => setStoryProductId(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] bg-white px-3 text-sm">
                  <option value="">صفحة المتجر</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.title}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#475569]">مدة الظهور
                <select value={storyDuration} onChange={(event) => setStoryDuration(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] bg-white px-3 text-sm">
                  <option value="6">6 ساعات</option><option value="24">24 ساعة</option><option value="48">يومان</option><option value="72">3 أيام</option><option value="168">7 أيام</option>
                </select>
              </label>
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#94A3B8] bg-[#F8FAFC] px-3 text-xs font-bold text-[#334155] hover:border-[#0E7C5B]">
              <ImagePlus className="w-4 h-4" />
              {storyFile ? storyFile.name : 'اختيار صورة أو فيديو'}
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(event) => handleFileChange(event.target.files?.[0])} />
            </label>
            {storyPreview && (
              <div className="overflow-hidden rounded-lg border border-[#E2DFD7] bg-black">
                {storyMediaType === 'video'
                  ? <video src={storyPreview} controls className="max-h-64 w-full object-contain" />
                  : <img src={storyPreview} alt="معاينة القصة" className="max-h-64 w-full object-contain" />}
              </div>
            )}
            <button type="submit" disabled={storyBusy || !isOnline} className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0E7C5B] px-4 text-sm font-bold text-white disabled:opacity-50">
              <Upload className="w-4 h-4" />{storyBusy ? 'جارٍ رفع ونشر القصة...' : 'نشر القصة'}
            </button>
          </form>

          <section className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-sm">قصص المتجر</h2><span className="text-xs text-[#64748B]">{stories.filter((story) => story.active && Date.parse(story.expiresAt) > now).length} نشطة</span></div>
            {loadingStories ? <p className="text-xs text-[#64748B]">جارٍ تحميل القصص...</p> : stories.length === 0 ? <p className="text-xs text-[#64748B]">لا توجد قصص لهذا المتجر بعد.</p> : (
              <div className="divide-y divide-[#E2DFD7]">
                {stories.map((story) => {
                  const live = story.active && Date.parse(story.expiresAt) > now;
                  return (
                    <article key={story.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      {story.mediaType === 'video'
                        ? <video src={story.mediaUrl} className="h-14 w-14 rounded-lg bg-black object-cover" />
                        : <img src={story.mediaUrl} alt="" className="h-14 w-14 rounded-lg bg-[#F1F5F9] object-cover" />}
                      <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{story.caption}</p><p className="mt-1 text-[11px] text-[#64748B]">{live ? `تنتهي ${new Date(story.expiresAt).toLocaleString('ar-YE')}` : 'منتهية أو مؤرشفة'}</p></div>
                      {live && <button type="button" title="إيقاف القصة" onClick={() => void handleArchiveStory(story)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#D1CEC5] text-[#475569] hover:text-[#B91C1C]"><Archive className="w-4 h-4" /></button>}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </section>

        <section className="space-y-4">
          <form onSubmit={handleCreateFlash} className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-3">
            <h2 className="font-bold text-sm flex items-center gap-2"><Flame className="w-4 h-4 text-[#B45309]" /> إنشاء عرض فلاش</h2>
            <label className="text-xs font-semibold text-[#475569]">منتج من المخزون
              <select value={flashProductId} onChange={(event) => { setFlashProductId(event.target.value); setFlashPrice(''); }} required className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] bg-white px-3 text-sm">
                {sellableProducts.map((product) => <option key={product.id} value={product.id}>{product.title} · {formatYER(product.price)} · متاح {Math.round(product.stockQty ?? 0)}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#475569]">عنوان الحملة
              <input value={flashTitle} maxLength={100} onChange={(event) => setFlashTitle(event.target.value)} placeholder="مثال: سعر خاطف لهذا المساء" className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] px-3 text-sm" />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#475569]">سعر الفلاش (ر.ي)
                <input type="number" min="1" max={selectedProduct ? selectedProduct.price - 1 : undefined} required value={flashPrice} onChange={(event) => setFlashPrice(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] px-3 text-sm font-mono-num" />
              </label>
              <label className="text-xs font-semibold text-[#475569]">الكمية المحدودة
                <input type="number" min="1" max={selectedProduct?.stockQty} required value={flashQuantity} onChange={(event) => setFlashQuantity(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] px-3 text-sm font-mono-num" />
              </label>
              <label className="text-xs font-semibold text-[#475569]">يبدأ
                <input type="datetime-local" required value={flashStartsAt} onChange={(event) => setFlashStartsAt(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] px-3 text-sm" />
              </label>
              <label className="text-xs font-semibold text-[#475569]">ينتهي
                <input type="datetime-local" required value={flashEndsAt} onChange={(event) => setFlashEndsAt(event.target.value)} className="mt-1 w-full min-h-[42px] rounded-lg border border-[#D1CEC5] px-3 text-sm" />
              </label>
            </div>
            <p className="text-[11px] text-[#64748B]">يُحجز السعر والكمية عبر عرض المتجر نفسه، لذلك يطبق الخصم عند إتمام الطلب.</p>
            <button type="submit" disabled={flashBusy || !isOnline || sellableProducts.length === 0} className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#121619] px-4 text-sm font-bold text-white disabled:opacity-50">
              <Plus className="w-4 h-4" />{flashBusy ? 'جارٍ نشر العرض...' : 'نشر عرض الفلاش'}
            </button>
          </form>

          <section className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-sm">عروض الفلاش</h2><span className="text-xs text-[#64748B]">{flashOffers.length} إجمالي</span></div>
            {flashOffers.length === 0 ? <p className="text-xs text-[#64748B]">لم تنشئ عروض فلاش لهذا المتجر بعد.</p> : (
              <div className="divide-y divide-[#E2DFD7]">
                {flashOffers.map((offer) => {
                  const product = products.find((item) => item.id === offer.productId);
                  const status = evaluateOfferEffectiveStatus(offer, product, now);
                  return (
                    <article key={offer.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#FEF3C7] text-[#92400E]"><Flame className="w-5 h-5" /></div>
                      <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{offer.title}</p><p className="mt-1 text-[11px] text-[#64748B]">{formatYER(offer.offerPrice)} · {Math.max(0, offer.maxQuantity - offer.soldQuantity)} / {offer.maxQuantity} متبقية</p><p className="mt-1 flex items-center gap-1 text-[11px] text-[#64748B]"><Clock3 className="w-3 h-3" />{status === 'scheduled' ? `يبدأ ${new Date(offer.startsAt).toLocaleString('ar-YE')}` : status === 'active' ? `ينتهي ${new Date(offer.endsAt).toLocaleString('ar-YE')}` : status === 'expired' ? 'انتهى' : status === 'depleted' ? 'نفدت الكمية' : status === 'paused' ? 'متوقف' : 'مسودة'}</p></div>
                      {status !== 'expired' && status !== 'depleted' && status !== 'draft' && (
                        <button type="button" onClick={() => void handleToggleFlash(offer)} title={offer.publishedToStorefront ? 'إيقاف النشر' : 'إعادة النشر'} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#D1CEC5] text-[#475569] hover:text-[#0E7C5B]">
                          {offer.publishedToStorefront ? <Archive className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </section>
      </div>
    </div>
  );
};
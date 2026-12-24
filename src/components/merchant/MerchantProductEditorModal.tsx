import React, { useEffect } from 'react';
import {
  Boxes,
  Camera,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type {
  PlatformCategory,
  ProductVariant,
  StoreVendor,
} from '../../types/platform';
import { formatYER } from '../../utils/commissionEngine';
import { AssortmentMediaControls } from '../media/AssortmentMediaControls';
import { ProductVariantsEditor } from '../media/ProductVariantsEditor';
import { CollapsibleFormSection } from '../ui/CollapsibleFormSection';

interface MerchantProductEditorModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  store: StoreVendor;
  rate: number;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  // Form fields
  title: string;
  setTitle: (v: string) => void;
  price: string;
  setPrice: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  unitLabel: string;
  setUnitLabel: (v: string) => void;
  initialStockQty: string;
  setInitialStockQty: (v: string) => void;
  initialMinStock: string;
  setInitialMinStock: (v: string) => void;
  barcode: string;
  setBarcode: (v: string) => void;
  barcodeLookupBusy: boolean;
  barcodeNotice: { type: 'found' | 'new'; text: string } | null;
  onLookupBarcode: (code: string) => Promise<void>;
  onOpenBarcodeScanner: () => void;
  prodMainCatId: string;
  setProdMainCatId: (v: string) => void;
  prodSubCatId: string;
  setProdSubCatId: (v: string) => void;
  mainCategories: PlatformCategory[];
  subCategories: PlatformCategory[];
  image: string;
  setImage: (v: string) => void;
  videoUrl: string;
  setVideoUrl: (v: string) => void;
  variants: ProductVariant[];
  setVariants: (v: ProductVariant[]) => void;
  isFeatured: boolean;
  setIsFeatured: (v: boolean) => void;
  aiLoading: boolean;
  aiPromoHint: string;
  onAiAssist: () => Promise<void>;
  errorNotice?: string;
  onErrorNotice: (msg: string) => void;
}

export const MerchantProductEditorModal: React.FC<
  MerchantProductEditorModalProps
> = ({
  open,
  mode,
  store,
  rate,
  saving,
  onClose,
  onSubmit,
  title,
  setTitle,
  price,
  setPrice,
  description,
  setDescription,
  unitLabel,
  setUnitLabel,
  initialStockQty,
  setInitialStockQty,
  initialMinStock,
  setInitialMinStock,
  barcode,
  setBarcode,
  barcodeLookupBusy,
  barcodeNotice,
  onLookupBarcode,
  onOpenBarcodeScanner,
  prodMainCatId,
  setProdMainCatId,
  prodSubCatId,
  setProdSubCatId,
  mainCategories,
  subCategories,
  image,
  setImage,
  videoUrl,
  setVideoUrl,
  variants,
  setVariants,
  isFeatured,
  setIsFeatured,
  aiLoading,
  aiPromoHint,
  onAiAssist,
  errorNotice,
  onErrorNotice,
}) => {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isCraftsman = store.vendorType === 'craftsman';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'edit' ? 'تعديل بيانات الصنف' : 'إضافة صنف جديد للمتجر'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
    >
      <div className="bg-white border border-[#E5DEC9] rounded-2xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Clean Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#EAE2D3] bg-[#FAF6EE] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#1C1917] text-[#D4AF5A] flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917] truncate">
                {mode === 'edit'
                  ? `تعديل: ${title || 'صنف'}`
                  : isCraftsman
                    ? 'إضافة خدمة مهنية جديدة'
                    : 'إضافة صنف جديد لواجهة المتجر'}
              </h2>
              <p className="text-[11px] text-[#6B6255] truncate">
                تُرفع الصور والفيديوهات بضغط خفيف دون تحميل قاعدة البيانات ملفات كبيرة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الصنف"
            className="w-10 h-10 rounded-xl bg-white border border-[#E5DEC9] text-[#1C1917] hover:bg-[#FAF8F4] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Wrapper: Scrollable Body + Pinned Footer */}
        <form
          id="merchant-product-editor-form"
          onSubmit={onSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {errorNotice && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold"
            >
              {errorNotice}
            </div>
          )}
          {/* Row 1: Title + Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="modal-prod-title"
                className="block text-xs font-bold text-[#1C1917] mb-1.5"
              >
                اسم الصنف أو الوجبة أو الخدمة
              </label>
              <input
                id="modal-prod-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: بن حراز محمص مختص / مندي لحم بلدي"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>

            <div>
              <label
                htmlFor="modal-prod-price"
                className="block text-xs font-bold text-[#1C1917] mb-1.5"
              >
                السعر (ريال يمني)
              </label>
              <input
                id="modal-prod-price"
                type="number"
                required
                min={100}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="4500"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>
          </div>

          {/* Row 2: Description + AI Copywriter */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="modal-prod-desc"
                className="text-xs font-bold text-[#1C1917]"
              >
                وصف الصنف والمكونات
              </label>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void onAiAssist()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#0E7C5B]/15 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {aiLoading ? 'جاري التوليد...' : 'توليد وصف بالذكاء الاصطناعي'}
                </span>
              </button>
            </div>
            <textarea
              id="modal-prod-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="المكونات، طريقة التحضير أو الاستخدام، الوزن والمواصفات..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D1CEC5] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
            />
            {aiPromoHint && (
              <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <strong className="block mb-0.5">مقترح ترويجي:</strong>
                <span>{aiPromoHint}</span>
              </div>
            )}
          </div>

          {/* Row 3: Media Controls */}
          <AssortmentMediaControls
            subjectType={isCraftsman ? 'service' : 'product'}
            itemTitle={title}
            itemDescription={description}
            itemPrice={Number(price) || undefined}
            imageValue={image}
            onImageChange={setImage}
            videoValue={videoUrl}
            onVideoChange={setVideoUrl}
            defaultVideoExpanded={Boolean(videoUrl)}
            onErrorToast={onErrorNotice}
          />

          {/* Row 4: Featured Checkbox + Secondary Collapsibles */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3]">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#C8A24D]"
              />
              <Star className="w-4 h-4 text-[#C8A24D]" />
              <span>تثبيت الصنف في مقدمة متجرك أمام العملاء</span>
            </label>
          </div>

          <CollapsibleFormSection
            title="باركود الصنف واستدعاء البيانات"
            icon={<ScanBarcode className="w-4 h-4" />}
            summary={barcode ? `باركود: ${barcode}` : 'اختياري · مسح بالكاميرا أو استدعاء'}
            defaultOpen={Boolean(barcode)}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="modal-prod-barcode"
                className="text-xs font-semibold text-[#4B5563]"
              >
                رقم الباركود
              </label>
              <button
                type="button"
                onClick={onOpenBarcodeScanner}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-[#1C1917] text-white text-xs font-semibold rounded-xl hover:bg-[#272D33] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>مسح بالكاميرا</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                id="modal-prod-barcode"
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="امسح أو أدخل رقم الباركود..."
                className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
              />
              <button
                type="button"
                disabled={barcodeLookupBusy || !barcode.trim()}
                onClick={() => void onLookupBarcode(barcode)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer whitespace-nowrap"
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

          <CollapsibleFormSection
            title="الوحدة، المخزون والتصنيف"
            icon={<Boxes className="w-4 h-4" />}
            summary={[
              unitLabel ? `الوحدة: ${unitLabel}` : '',
              !isCraftsman && mode === 'create' ? `كمية: ${initialStockQty || 0}` : '',
              prodMainCatId
                ? mainCategories.find((c) => c.id === prodMainCatId)?.name
                : 'تصنيف المتجر',
            ]
              .filter(Boolean)
              .join(' · ')}
            defaultOpen={mode === 'edit'}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="modal-prod-unit"
                  className="block text-xs font-semibold text-[#121619] mb-1.5"
                >
                  الوحدة / المقاس
                </label>
                <input
                  id="modal-prod-unit"
                  type="text"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="وجبة / قطعة / كيلو"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>

              {!isCraftsman && mode === 'create' && (
                <div>
                  <label
                    htmlFor="modal-prod-stock-qty"
                    className="block text-xs font-semibold text-[#121619] mb-1.5"
                  >
                    الكمية الافتتاحية
                  </label>
                  <input
                    id="modal-prod-stock-qty"
                    type="number"
                    min={0}
                    value={initialStockQty}
                    onChange={(e) => setInitialStockQty(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
              )}

              {!isCraftsman && (
                <div>
                  <label
                    htmlFor="modal-prod-min-stock"
                    className="block text-xs font-semibold text-[#121619] mb-1.5"
                  >
                    حد التنبيه للنفاد
                  </label>
                  <input
                    id="modal-prod-min-stock"
                    type="number"
                    min={0}
                    value={initialMinStock}
                    onChange={(e) => setInitialMinStock(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
              )}
            </div>

            {mainCategories.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="modal-prod-main-cat"
                    className="block text-xs font-semibold text-[#121619] mb-1.5"
                  >
                    القسم الرئيسي للصنف
                  </label>
                  <select
                    id="modal-prod-main-cat"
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
                    htmlFor="modal-prod-sub-cat"
                    className="block text-xs font-semibold text-[#121619] mb-1.5"
                  >
                    القسم الفرعي للصنف
                  </label>
                  <select
                    id="modal-prod-sub-cat"
                    value={prodSubCatId}
                    onChange={(e) => setProdSubCatId(e.target.value)}
                    disabled={subCategories.length === 0}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl disabled:bg-[#F7F6F2]"
                  >
                    <option value="">
                      {subCategories.length > 0
                        ? 'بدون قسم فرعي'
                        : 'لا توجد أقسام فرعية'}
                    </option>
                    {subCategories.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </CollapsibleFormSection>

          <ProductVariantsEditor
            variants={variants}
            onChange={setVariants}
            fallbackPrice={Number(price) || 0}
            defaultOpen={variants.length > 0}
            onErrorToast={onErrorNotice}
          />

          {Number(price) > 0 && (
            <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] text-xs space-y-1.5">
              <div className="flex justify-between text-[#4B5563]">
                <span>عمولة المنصة ({rate}%)</span>
                <span className="font-mono-num">
                  {formatYER(Math.round((Number(price) * rate) / 100))}
                </span>
              </div>
              <div className="flex justify-between font-extrabold text-[#0E7C5B]">
                <span>صافي ربحك بعد العمولة</span>
                <span className="font-mono-num">
                  {formatYER(
                    Number(price) - Math.round((Number(price) * rate) / 100)
                  )}
                </span>
              </div>
            </div>
          )}

          </div>

          {/* Pinned Non-Scrolling Footer CTA Row */}
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#EAE2D3] bg-[#FAF6EE] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl border border-[#D1CEC5] bg-white text-xs sm:text-sm font-semibold text-[#4B5563] hover:bg-[#FAF8F4] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="modal-save-product-btn"
              className="min-h-[44px] px-6 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs sm:text-sm font-extrabold shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving
                ? 'جاري الحفظ...'
                : mode === 'edit'
                  ? 'حفظ التعديلات'
                  : 'نشر الصنف في المتجر'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

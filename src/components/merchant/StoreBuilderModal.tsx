import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ImagePlus,
  LayoutGrid,
  List,
  Palette,
  Sparkles,
  Store,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import type {
  PlatformCategory,
  PlatformUser,
  StoreBusinessType,
  StoreDisplayLayoutId,
  StoreDisplayThemeId,
  StoreVendor,
  YemenGovernorate,
} from '../../types/platform';
import {
  STORE_LAYOUT_PRESETS,
  STORE_TEMPLATE_PACKS,
  STORE_THEME_PRESETS,
  STORE_TYPE_PRESETS,
  applyStoreTemplatePack,
  resolveStoreLayout,
  resolveStoreTemplatePack,
  resolveStoreTheme,
  resolveStoreType,
} from '../../utils/storeThemeEngine';
import { getMainCategories, getSubCategories } from '../../utils/categoryEngine';
import { formatYER } from '../../utils/commissionEngine';
import {
  compressImageToDataUrl,
  uploadMediaDataUrlToServer,
} from '../../utils/imageHelpers';
import { getAuthBearerHeaders } from '../../services/localAppStorage';

export interface CreateStoreSubmitPayload {
  name: string;
  tagline: string;
  description: string;
  vendorType: 'store' | 'craftsman';
  storeType: StoreBusinessType;
  displayTheme: StoreDisplayThemeId;
  displayLayout: StoreDisplayLayoutId;
  governorate: string;
  district: string;
  categoryId?: string;
  subCategoryId?: string;
  category?: string;
  deliveryMinutes: number;
  image?: string;
  coverImage?: string;
}

interface StoreBuilderModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: PlatformUser | null;
  categories: PlatformCategory[];
  governorates: YemenGovernorate[];
  onCreateStore: (payload: CreateStoreSubmitPayload) => Promise<StoreVendor | void>;
}

const LAYOUT_ICONS: Record<StoreDisplayLayoutId, React.ReactNode> = {
  grid_cards: <LayoutGrid className="w-4 h-4 shrink-0" />,
  editorial_showcase: <Sparkles className="w-4 h-4 shrink-0" />,
  compact_menu: <List className="w-4 h-4 shrink-0" />,
  visual_catalog: <ImagePlus className="w-4 h-4 shrink-0" />,
  table_wholesale: <Table2 className="w-4 h-4 shrink-0" />,
};

export const StoreBuilderModal: React.FC<StoreBuilderModalProps> = ({
  open,
  onClose,
  currentUser,
  categories,
  governorates,
  onCreateStore,
}) => {
  const defaultGov =
    currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة';
  const defaultDist =
    currentUser?.district ||
    governorates.find((g) => g.name === defaultGov)?.districts[0] ||
    'السبعين';

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [storeType, setStoreType] = useState<StoreBusinessType>(
    currentUser?.role === 'craftsman' ? 'craft_services' : 'retail_market'
  );
  const [displayTheme, setDisplayTheme] = useState<StoreDisplayThemeId>(
    currentUser?.role === 'craftsman' ? 'coastal_aden' : 'emerald_heritage'
  );
  const [displayLayout, setDisplayLayout] = useState<StoreDisplayLayoutId>(
    currentUser?.role === 'craftsman' ? 'compact_menu' : 'grid_cards'
  );
  const [governorate, setGovernorate] = useState(defaultGov);
  const [district, setDistrict] = useState(defaultDist);
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [deliveryMinutes, setDeliveryMinutes] = useState('35');
  const [image, setImage] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [selectedTemplatePackId, setSelectedTemplatePackId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    const handleKey = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const mainCategories = useMemo(
    () => getMainCategories(categories, { activeOnly: true }),
    [categories]
  );
  const subCategories = useMemo(
    () => getSubCategories(categories, categoryId, { activeOnly: true }),
    [categories, categoryId]
  );
  const districtsForGov = useMemo(
    () => governorates.find((g) => g.name === governorate)?.districts || [],
    [governorates, governorate]
  );

  const selectedTheme = resolveStoreTheme(displayTheme);
  const selectedType = resolveStoreType(storeType);
  const selectedLayout = resolveStoreLayout(displayLayout);
  const previewPack = useMemo(() => {
    return (
      resolveStoreTemplatePack(selectedTemplatePackId) ||
      STORE_TEMPLATE_PACKS.find((p) => p.storeType === storeType) ||
      STORE_TEMPLATE_PACKS[0]
    );
  }, [selectedTemplatePackId, storeType]);

  if (!open) return null;

  const handleApplyTemplatePack = (packId: string) => {
    const applied = applyStoreTemplatePack(packId);
    setSelectedTemplatePackId(applied.pack.id);
    setStoreType(applied.storeType);
    setDisplayTheme(applied.displayTheme);
    setDisplayLayout(applied.displayLayout);
    setCoverImage(applied.coverImage);
    if (!tagline.trim()) {
      setTagline(applied.tagline);
    }
  };

  const handlePickStoreType = (nextType: StoreBusinessType) => {
    const preset = resolveStoreType(nextType);
    setSelectedTemplatePackId('');
    setStoreType(nextType);
    setDisplayTheme(preset.recommendedTheme);
    setDisplayLayout(preset.recommendedLayout);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.8);
      const uploadRes = await uploadMediaDataUrlToServer(
        dataUrl,
        getAuthBearerHeaders() as HeadersInit
      );
      const finalUrl = uploadRes.url || dataUrl;
      if (target === 'logo') setImage(finalUrl);
      else setCoverImage(finalUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg('يرجى إدخال اسم واضح للمتجر (حرفان على الأقل).');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onCreateStore({
        name: name.trim(),
        tagline: tagline.trim() || selectedType.labelAr,
        description:
          description.trim() ||
          `${selectedType.labelAr} في ${governorate} - ${district}.`,
        vendorType: storeType === 'craft_services' ? 'craftsman' : 'store',
        storeType,
        displayTheme,
        displayLayout,
        governorate,
        district,
        categoryId: categoryId || undefined,
        subCategoryId: subCategoryId || undefined,
        category: selectedType.defaultCategoryHint,
        deliveryMinutes: Math.max(10, Number(deliveryMinutes) || 35),
        image: image.trim() || undefined,
        coverImage: coverImage.trim() || undefined,
      });
      setName('');
      setTagline('');
      setDescription('');
      setImage('');
      setCoverImage('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إنشاء المتجر الجديد حالياً.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-builder-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-t-3xl sm:rounded-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-right"
      >
        {/* Header */}
        <div className="bg-[#121619] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B] text-[#D4A459] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="store-builder-title" className="text-sm sm:text-base font-bold truncate">
                إنشاء متجرك الخاص وتخصيص المظهر وطريقة العرض
              </h2>
              <p className="text-[11px] text-[#CBD5E1] truncate">
                اختر نوع نشاطك التجاري، السمة اللونية المناسبة لهويتك، ونمط عرض المنتجات للعملاء
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إنشاء المتجر"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6"
        >
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs font-semibold rounded-xl"
            >
              {errorMsg}
            </div>
          )}

          {/* Step 0: Ready-Made Multi-Store Template Packs */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4A459]" />
                  <span>0. قوالب المتاجر الجاهزة (تطبيق فوري بضغطة واحدة)</span>
                </h3>
                <p className="text-[11px] text-[#4B5563]">
                  اختر قالباً متكاملاً يجمع النشاط والسمة اللونية ونمط عرض المنتجات وصورة الغلاف تلقائياً
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#F7F6F2] border border-[#E2DFD7] text-[11px] font-bold font-mono-num text-[#0E7C5B]">
                {STORE_TEMPLATE_PACKS.length} قوالب جاهزة
              </span>
            </div>
            <div
              data-testid="store-template-packs-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
            >
              {STORE_TEMPLATE_PACKS.map((pack) => {
                const packTheme = resolveStoreTheme(pack.displayTheme);
                const packLayout = resolveStoreLayout(pack.displayLayout);
                const isSelected =
                  selectedTemplatePackId === pack.id ||
                  (storeType === pack.storeType &&
                    displayTheme === pack.displayTheme &&
                    displayLayout === pack.displayLayout);
                return (
                  <button
                    key={pack.id}
                    type="button"
                    data-testid={`template-pack-${pack.id}`}
                    onClick={() => handleApplyTemplatePack(pack.id)}
                    className={`group rounded-xl border text-right overflow-hidden transition-all cursor-pointer flex flex-col ${
                      isSelected
                        ? 'bg-[#F2FBF8] border-[#0E7C5B] ring-1 ring-[#0E7C5B]'
                        : 'bg-[#FAF9F6] border-[#E2DFD7] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div
                      className="h-14 relative overflow-hidden p-2 flex items-end justify-between"
                      style={{
                        backgroundColor: packTheme.headerBg,
                        color: packTheme.headerText,
                      }}
                    >
                      <img
                        src={pack.coverImage}
                        alt={pack.titleAr}
                        className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
                      />
                      <span
                        className="relative z-10 px-1.5 py-0.5 rounded text-[10px] font-bold"
                        style={{
                          backgroundColor: packTheme.accentBg,
                          color: '#FFFFFF',
                        }}
                      >
                        {pack.badgeAr}
                      </span>
                      <div className="relative z-10 flex items-center gap-1">
                        <span
                          className="w-3 h-3 rounded-full border border-white/50"
                          style={{ backgroundColor: packTheme.headerBg }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-white/50"
                          style={{ backgroundColor: packTheme.accentBg }}
                        />
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 space-y-1 flex-1">
                      <div className="text-xs font-extrabold text-[#121619] line-clamp-1">
                        {pack.titleAr}
                      </div>
                      <p className="text-[10px] text-[#4B5563] line-clamp-2 leading-relaxed">
                        {pack.descriptionAr}
                      </p>
                      <div className="text-[10px] font-bold text-[#0E7C5B] pt-0.5">
                        {packLayout.shortAr} · {packTheme.labelAr}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 1: Identity & Location */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Store className="w-4 h-4 text-[#0E7C5B]" />
              <span>1. البيانات الأساسية وموقع المتجر</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-store-name"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  اسم المتجر أو المنشأة *
                </label>
                <input
                  id="new-store-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: بيت العسل والبن الدوعني"
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="new-store-tagline"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  عبارة ترويجية قصيرة (Tagline)
                </label>
                <input
                  id="new-store-tagline"
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="مثال: أجود أنواع العسل والبن اليمني مضمونة 100%"
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="new-store-gov"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  المحافظة
                </label>
                <select
                  id="new-store-gov"
                  value={governorate}
                  onChange={(e) => {
                    const g = e.target.value;
                    setGovernorate(g);
                    setDistrict(
                      governorates.find((x) => x.name === g)?.districts[0] || ''
                    );
                  }}
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="new-store-dist"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  المديرية
                </label>
                <select
                  id="new-store-dist"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  {districtsForGov.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {mainCategories.length > 0 && (
                <>
                  <div>
                    <label
                      htmlFor="new-store-cat"
                      className="block text-xs font-bold text-[#121619] mb-1"
                    >
                      القسم الرئيسي في السوق
                    </label>
                    <select
                      id="new-store-cat"
                      value={categoryId}
                      onChange={(e) => {
                        setCategoryId(e.target.value);
                        setSubCategoryId('');
                      }}
                      className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                    >
                      <option value="">تلقائي حسب نوع المتجر</option>
                      {mainCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="new-store-subcat"
                      className="block text-xs font-bold text-[#121619] mb-1"
                    >
                      القسم الفرعي (اختياري)
                    </label>
                    <select
                      id="new-store-subcat"
                      value={subCategoryId}
                      onChange={(e) => setSubCategoryId(e.target.value)}
                      disabled={subCategories.length === 0}
                      className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl disabled:opacity-60"
                    >
                      <option value="">
                        {subCategories.length > 0
                          ? 'اختر القسم الفرعي'
                          : 'لا توجد أقسام فرعية'}
                      </option>
                      {subCategories.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="new-store-mins"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  متوسط وقت التجهيز (دقيقة)
                </label>
                <input
                  id="new-store-mins"
                  type="number"
                  min={10}
                  max={240}
                  value={deliveryMinutes}
                  onChange={(e) => setDeliveryMinutes(e.target.value)}
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
                />
              </div>

              <div>
                <label
                  htmlFor="new-store-desc"
                  className="block text-xs font-bold text-[#121619] mb-1"
                >
                  نبذة عن المتجر والمنتجات
                </label>
                <input
                  id="new-store-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="وصف مختصر يظهر للعملاء في بطاقة المتجر..."
                  className="w-full px-3.5 min-h-[44px] text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            {/* Optional Logo & Cover Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#121619]">
                    شعار / صورة المتجر
                  </div>
                  <div className="text-[11px] text-[#4B5563] truncate">
                    {image ? 'تم إرفاق الشعار بنجاح' : 'اختياري (يستخدم صورة افتراضية)'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 min-h-[38px] bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handleUploadImage(e, 'logo')}
                  />
                </label>
              </div>

              <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#121619]">
                    صورة غلاف البنر (Cover)
                  </div>
                  <div className="text-[11px] text-[#4B5563] truncate">
                    {coverImage ? 'تم إرفاق الغلاف بنجاح' : 'اختياري للواجهة المفتوحة'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 min-h-[38px] bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>رفع</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handleUploadImage(e, 'cover')}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Step 2: Store Business Type */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">
                2. اختر نوع المتجر ونشاطه التجاري
              </h3>
              <p className="text-[11px] text-[#4B5563]">
                اختيار نوع المتجر يقترح عليك أنسب سمة ونمط عرض، ويمكنك تخصيصهما بحرية تامة أدناه
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STORE_TYPE_PRESETS.map((t) => {
                const active = storeType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handlePickStoreType(t.id)}
                    className={`p-3 rounded-xl border text-right transition-colors cursor-pointer space-y-1 ${
                      active
                        ? 'bg-[#F2FBF8] border-[#0E7C5B] ring-1 ring-[#0E7C5B]'
                        : 'bg-[#F7F6F2] border-[#E2DFD7] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#121619]">
                        {t.labelAr}
                      </span>
                      {active && (
                        <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#4B5563] leading-relaxed">
                      {t.descriptionAr}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Theme Preset */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#0E7C5B]" />
              <span>3. اختر سمة وألوان المتجر المميزة</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STORE_THEME_PRESETS.map((th) => {
                const active = displayTheme === th.id;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setDisplayTheme(th.id)}
                    className={`p-3 rounded-xl border text-right transition-colors cursor-pointer space-y-2 ${
                      active
                        ? 'bg-white border-[#121619] ring-1 ring-[#121619]'
                        : 'bg-[#F7F6F2] border-[#E2DFD7] hover:border-[#121619]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded border border-black/15 shrink-0"
                          style={{ backgroundColor: th.headerBg }}
                        />
                        <span
                          className="w-4 h-4 rounded border border-black/15 shrink-0"
                          style={{ backgroundColor: th.accentBg }}
                        />
                        <span
                          className="w-4 h-4 rounded border border-black/15 shrink-0"
                          style={{ backgroundColor: th.badgeColor }}
                        />
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#121619]">
                        {th.labelAr}
                      </div>
                      <div className="text-[11px] text-[#4B5563]">
                        {th.subtitleAr}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 4: Multiple Display Layouts */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-[#0E7C5B]" />
              <span>4. اختر نمط عرض المنتجات الافتراضي في واجهة متجرك</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STORE_LAYOUT_PRESETS.map((lay) => {
                const active = displayLayout === lay.id;
                return (
                  <button
                    key={lay.id}
                    type="button"
                    onClick={() => setDisplayLayout(lay.id)}
                    className={`p-3 rounded-xl border text-right transition-colors cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[#F2FBF8] border-[#0E7C5B] ring-1 ring-[#0E7C5B]'
                        : 'bg-[#F7F6F2] border-[#E2DFD7] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[#121619]">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                        <span className="text-[#0E7C5B]">{LAYOUT_ICONS[lay.id]}</span>
                        <span>{lay.labelAr}</span>
                      </span>
                      {active && (
                        <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#4B5563] leading-relaxed">
                      {lay.descriptionAr}
                    </p>
                    <div className="text-[10px] font-bold text-[#0E7C5B]">
                      مناسب لـ: {lay.bestForAr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Interactive Storefront Preview */}
          <div
            data-testid="store-builder-live-preview"
            className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#121619]">
                معاينة حية لهوية وعرض متجرك داخل السوق
              </div>
              <span className="text-[11px] font-semibold text-[#4B5563]">
                {selectedTheme.labelAr} · {selectedLayout.labelAr}
              </span>
            </div>
            <div
              className="rounded-xl overflow-hidden border"
              style={{ borderColor: selectedTheme.borderColor }}
            >
              <div
                className="relative p-4 flex flex-wrap items-center justify-between gap-3 overflow-hidden"
                style={{
                  backgroundColor: selectedTheme.headerBg,
                  color: selectedTheme.headerText,
                }}
              >
                <img
                  src={coverImage.trim() || selectedType.defaultCoverImage}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                />
                <div className="relative z-10 space-y-0.5 min-w-0">
                  <div
                    className="text-[11px] font-bold"
                    style={{ color: selectedTheme.headerSubtext }}
                  >
                    {selectedType.labelAr} · {governorate} ({district}) ·{' '}
                    <span className="font-mono-num">{deliveryMinutes || 35} د</span>
                  </div>
                  <div className="text-base font-extrabold truncate">
                    {name.trim() || 'اسم متجرك الجديد'}
                  </div>
                  <div
                    className="text-xs line-clamp-1"
                    style={{ color: selectedTheme.headerSubtext }}
                  >
                    {tagline.trim() || selectedType.descriptionAr}
                  </div>
                </div>
                <span
                  className="relative z-10 px-3 py-1.5 rounded-lg text-xs font-bold shrink-0"
                  style={{
                    backgroundColor: selectedTheme.accentBg,
                    color: '#FFFFFF',
                  }}
                >
                  نمط العرض: {selectedLayout.shortAr}
                </span>
              </div>

              {/* Simulated Sample Items Reflecting Chosen Layout */}
              <div
                className="p-3 space-y-2.5"
                style={{ backgroundColor: selectedTheme.surfaceTint }}
              >
                {displayLayout === 'table_wholesale' ? (
                  <div className="bg-white rounded-lg border border-black/10 overflow-hidden text-[11px]">
                    {previewPack.previewItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 border-b last:border-b-0 border-black/5"
                      >
                        <span className="font-bold text-[#121619] truncate">
                          {item.title}
                        </span>
                        <span className="text-[#4B5563] shrink-0">{item.unitLabel}</span>
                        <span
                          className="font-mono-num font-bold shrink-0"
                          style={{ color: selectedTheme.accentText }}
                        >
                          {formatYER(item.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : displayLayout === 'compact_menu' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {previewPack.previewItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2 bg-white rounded-lg border border-black/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#121619] truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-[#4B5563] font-mono-num">
                            {formatYER(item.price)} / {item.unitLabel}
                          </div>
                        </div>
                        <span
                          className="px-2 py-1 rounded text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: selectedTheme.accentBg }}
                        >
                          + أضف
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {previewPack.previewItems.map((item, idx) => {
                      const isHeroCard =
                        displayLayout === 'editorial_showcase' && idx === 0;
                      return (
                        <div
                          key={idx}
                          className={`bg-white rounded-lg border p-2.5 flex flex-col justify-between gap-1.5 ${
                            isHeroCard
                              ? 'sm:col-span-3 sm:flex-row sm:items-center ring-1'
                              : ''
                          }`}
                          style={{
                            borderColor: isHeroCard
                              ? selectedTheme.accentBg
                              : 'rgba(0,0,0,0.08)',
                          }}
                        >
                          <div className="min-w-0 space-y-0.5">
                            {isHeroCard && (
                              <span
                                className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold text-white mb-0.5"
                                style={{ backgroundColor: selectedTheme.accentBg }}
                              >
                                منتج بارز (Editorial Spotlight)
                              </span>
                            )}
                            <div className="text-[11px] font-bold text-[#121619] truncate">
                              {item.title}
                            </div>
                            <div className="text-[10px] text-[#4B5563]">
                              {item.categoryHint} · {item.unitLabel}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 shrink-0">
                            <span
                              className="text-[11px] font-extrabold font-mono-num"
                              style={{ color: selectedTheme.accentText }}
                            >
                              {formatYER(item.price)}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: selectedTheme.accentBg }}
                            >
                              طلب
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[44px] bg-white border border-[#D1CEC5] text-xs font-bold text-[#4B5563] rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting || name.trim().length < 2}
              className="inline-flex items-center gap-2 px-6 min-h-[44px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Store className="w-4 h-4" />
              <span>
                {submitting ? 'جاري إنشاء المتجر...' : 'إنشاء المتجر ونشره الآن'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

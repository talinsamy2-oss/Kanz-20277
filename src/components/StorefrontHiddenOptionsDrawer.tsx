import React, { useEffect } from 'react';
import {
  FileText,
  PackageCheck,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  YemenGovernorate,
} from '../types/platform';
import { getOrderStatusLabel } from '../utils/commissionEngine';
import type { StoreSortMode } from '../utils/craftEngine';

interface StorefrontHiddenOptionsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  governorates: YemenGovernorate[];
  selectedGov: string;
  onChangeGov: (gov: string) => void;
  districtsForFilter: string[];
  selectedDistrict: string;
  onChangeDistrict: (district: string) => void;
  vendorFilter: 'all' | 'store' | 'craftsman';
  onChangeVendorFilter: (vendor: 'all' | 'store' | 'craftsman') => void;
  activeMainCategories: PlatformCategory[];
  selectedMainCategoryId: string;
  onSelectMainCategory: (catId: string) => void;
  activeSubCategories: PlatformCategory[];
  selectedSubCategoryId: string;
  onSelectSubCategory: (subId: string) => void;
  sortMode: StoreSortMode;
  onChangeSortMode: (mode: StoreSortMode) => void;
  onlyOpenNow: boolean;
  onToggleOpenNow: () => void;
  onlyFavorites: boolean;
  onToggleFavorites: () => void;
  activeStoreFilterCount: number;
  onResetFilters: () => void;
  currentUser: PlatformUser | null;
  fmtPrice: (yer: number) => string;
  myCustomerOrders: PlatformOrder[];
  craftQuotesCount: number;
  onInspectOrder: (orderId: string) => void;
  onExportOrdersPdf: () => void;
  onExportWalletPdf: () => void;
  onOpenCraftQuotes: () => void;
  onOpenAuth: () => void;
  ctaBg: string;
}

export const StorefrontHiddenOptionsDrawer: React.FC<
  StorefrontHiddenOptionsDrawerProps
> = ({
  isOpen,
  onClose,
  governorates,
  selectedGov,
  onChangeGov,
  districtsForFilter,
  selectedDistrict,
  onChangeDistrict,
  vendorFilter,
  onChangeVendorFilter,
  activeMainCategories,
  selectedMainCategoryId,
  onSelectMainCategory,
  activeSubCategories,
  selectedSubCategoryId,
  onSelectSubCategory,
  sortMode,
  onChangeSortMode,
  onlyOpenNow,
  onToggleOpenNow,
  onlyFavorites,
  onToggleFavorites,
  activeStoreFilterCount,
  onResetFilters,
  currentUser,
  fmtPrice,
  myCustomerOrders,
  craftQuotesCount,
  onInspectOrder,
  onExportOrdersPdf,
  onExportWalletPdf,
  onOpenCraftQuotes,
  onOpenAuth,
  ctaBg,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="hidden-options-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="القائمة والخيارات المخفية"
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex justify-start"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-md h-[100dvh] max-h-[100dvh] flex flex-col border-l border-[#E2DFD7] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#0E7C5B] shrink-0" />
            <h2 className="text-base font-bold text-[#121619] truncate">
              القائمة والخيارات
            </h2>
            {activeStoreFilterCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-[#E6F4EF] text-[#0E7C5B] text-[11px] font-bold font-mono-num">
                {activeStoreFilterCount} فلتر نشط
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة والخيارات"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
          {/* Marketplace Filters Section */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-[#121619]">
                تصفية المتاجر والخدمات العامة
              </h3>
              {activeStoreFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة ضبط</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="نوع المزود">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'store', label: 'المتاجر' },
                  { id: 'craftsman', label: 'خدمات عامة' },
                ] as const
              ).map((item) => {
                const active = vendorFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeVendorFilter(item.id)}
                    className={`py-2 px-2.5 text-xs font-bold rounded-lg border cursor-pointer ${
                      active
                        ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                        : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="drawer-gov"
                  className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                >
                  المحافظة
                </label>
                <select
                  id="drawer-gov"
                  value={selectedGov}
                  onChange={(e) => {
                    onChangeGov(e.target.value);
                    onChangeDistrict('all');
                  }}
                  className="w-full h-10 px-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">كل المحافظات</option>
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="drawer-district"
                  className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                >
                  المديرية
                </label>
                <select
                  id="drawer-district"
                  value={selectedDistrict}
                  disabled={selectedGov === 'all'}
                  onChange={(e) => onChangeDistrict(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg disabled:opacity-50"
                >
                  <option value="all">كل المديريات</option>
                  {districtsForFilter.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="drawer-main-cat"
                  className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                >
                  القسم الرئيسي
                </label>
                <select
                  id="drawer-main-cat"
                  value={selectedMainCategoryId}
                  onChange={(e) => onSelectMainCategory(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">كل الأقسام</option>
                  {activeMainCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="drawer-sort"
                  className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                >
                  الترتيب
                </label>
                <select
                  id="drawer-sort"
                  value={sortMode}
                  onChange={(e) => onChangeSortMode(e.target.value as StoreSortMode)}
                  className="w-full h-10 px-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="default">الافتراضي</option>
                  <option value="rating">الأعلى تقييماً</option>
                  <option value="fast_delivery">الأسرع توصيلاً</option>
                  <option value="verified">المتاجر الموثقة</option>
                </select>
              </div>
            </div>

            {activeSubCategories.length > 0 && (
              <div>
                <label
                  htmlFor="drawer-sub-cat"
                  className="block text-[11px] font-semibold text-[#4B5563] mb-1"
                >
                  القسم الفرعي
                </label>
                <select
                  id="drawer-sub-cat"
                  value={selectedSubCategoryId}
                  onChange={(e) => onSelectSubCategory(e.target.value)}
                  className="w-full h-10 px-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">كل الأقسام الفرعية</option>
                  {activeSubCategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleOpenNow}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  onlyOpenNow
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                }`}
              >
                المفتوحة الآن فقط
              </button>
              <button
                type="button"
                onClick={onToggleFavorites}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  onlyFavorites
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                }`}
              >
                المتاجر المفضلة
              </button>
            </div>
          </section>

          {/* Customer Workspace Actions Section */}
          <section className="pt-5 border-t border-[#E2DFD7] space-y-3">
            <h3 className="text-xs font-extrabold text-[#121619]">
              حساب العميل وطلباتي
            </h3>

            {!currentUser ? (
              <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2.5 text-xs">
                <p className="text-[#4B5563] leading-relaxed">
                  سجّل دخولك لمتابعة طلباتك وكشف محفظتك وإضافة المراجعات السريعة.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="w-full py-2.5 px-4 text-white font-bold rounded-lg cursor-pointer"
                  style={{ backgroundColor: ctaBg }}
                >
                  تسجيل الدخول / إنشاء حساب
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#121619]">
                      {currentUser.name}
                    </div>
                    <div className="text-[11px] text-[#4B5563]">
                      {currentUser.governorate} · {currentUser.district}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-[10px] text-[#4B5563]">رصيد المحفظة</div>
                    <div className="text-sm font-bold text-[#0E7C5B] font-mono-num">
                      {fmtPrice(currentUser.walletBalance)}
                    </div>
                  </div>
                </div>

                {myCustomerOrders.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#4B5563]">
                      طلباتك الأخيرة
                    </div>
                    {myCustomerOrders.map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onInspectOrder(ord.id);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold font-mono-num text-[#121619]">
                          <PackageCheck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          {ord.trackingCode}
                        </span>
                        <span className="text-[#4B5563]">
                          {getOrderStatusLabel(ord)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2">
                  {craftQuotesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCraftQuotes();
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#0B6449] rounded-lg cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>عروض أسعار الصيانة ({craftQuotesCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onExportOrdersPdf();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>كشف طلباتي PDF / واتساب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onExportWalletPdf();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>كشف محفظتي PDF / واتساب</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2DFD7] bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 text-xs font-bold text-white rounded-xl cursor-pointer"
            style={{ backgroundColor: ctaBg }}
          >
            تطبيق وعرض النتائج
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Package, Plus, Search, X } from 'lucide-react';
import type { ProductItem } from '../../types/platform';
import { resolveProductUnit } from '../../utils/businessEngine';
import { formatYER } from '../../utils/commissionEngine';
import {
  extractCatalogCategories,
  filterCatalogForQuickPicker,
} from '../../utils/invoiceViewModes';

interface InvoiceCatalogQuickPickerProps {
  products: ProductItem[];
  composeType: 'sale' | 'purchase';
  onPickProduct: (productId: string, unitName: string, title: string) => void;
}

export const InvoiceCatalogQuickPicker: React.FC<InvoiceCatalogQuickPickerProps> = ({
  products,
  composeType,
  onPickProduct,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => extractCatalogCategories(products), [products]);

  const filtered = useMemo(
    () => filterCatalogForQuickPicker(products, selectedCategory, query, 60),
    [products, selectedCategory, query]
  );

  return (
    <div
      data-testid="invoice-split-catalog"
      className="flex flex-col h-full min-h-0 bg-white border border-[#E2DFD7] rounded-xl overflow-hidden"
    >
      <div className="shrink-0 p-2.5 border-b border-[#EFECE4] bg-[#FAF9F6] space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="تصفية سريعة للأصناف بالاسم أو الباركود..."
            aria-label="تصفية الأصناف للإضافة السريعة"
            className="w-full min-h-[36px] pr-8 pl-7 text-xs border border-[#D1CEC5] rounded-lg bg-white focus:border-[#0E7C5B] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح تصفية الأصناف"
              className="absolute left-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#121619] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer border transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                  : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#EFECE4]'
              }`}
            >
              الكل ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer border transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#EFECE4]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
        {filtered.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center gap-1.5 text-[#6B7280]">
            <Package className="w-6 h-6 opacity-60" />
            <span className="text-xs font-semibold">لا توجد أصناف مطابقة</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
            {filtered.map((prod) => {
              const baseUnit = prod.baseUnit || prod.unitLabel || 'قطعة';
              const unitInfo = resolveProductUnit(prod, baseUnit);
              const displayPrice =
                composeType === 'purchase'
                  ? unitInfo.purchasePrice || unitInfo.salePrice
                  : unitInfo.salePrice;
              const stock = Math.round(prod.stockQty ?? 0);
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onPickProduct(prod.id, unitInfo.unitName, prod.title)}
                  className="text-right p-2.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:bg-[#ECFDF5] hover:border-[#0E7C5B] transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#121619] line-clamp-2 leading-snug">
                      {prod.title}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#6B7280] mt-0.5 truncate">
                      {unitInfo.unitName} · متاح {stock}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#EFECE4]">
                    <span className="text-xs font-extrabold font-mono-num text-[#0E7C5B]">
                      {formatYER(displayPrice)}
                    </span>
                    <span className="w-6 h-6 rounded-md bg-white border border-[#D1CEC5] flex items-center justify-center text-[#0E7C5B] shrink-0">
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

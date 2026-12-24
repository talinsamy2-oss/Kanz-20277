import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ProductVariant } from '../../types/platform';
import {
  appendPresetVariants,
  createVariantId,
  formatVariantCountLabel,
  MAX_PRODUCT_VARIANTS,
  VARIANT_PRESET_GROUPS,
} from '../../utils/productVariants';
import { CollapsibleFormSection } from '../ui/CollapsibleFormSection';
import {
  compressImageToDataUrl,
  uploadMediaDataUrlToServer,
} from '../../utils/imageHelpers';
import { getAuthBearerHeaders } from '../../services/localAppStorage';

interface ProductVariantsEditorProps {
  variants: ProductVariant[];
  onChange: (next: ProductVariant[]) => void;
  fallbackPrice: number;
  defaultOpen?: boolean;
  onErrorToast?: (msg: string) => void;
}

export const ProductVariantsEditor: React.FC<ProductVariantsEditorProps> = ({
  variants,
  onChange,
  fallbackPrice,
  defaultOpen,
  onErrorToast,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('weights');
  const [customLabel, setCustomLabel] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [uploadingRowId, setUploadingRowId] = useState<string | null>(null);

  const activePreset =
    VARIANT_PRESET_GROUPS.find((g) => g.id === selectedPresetId) ||
    VARIANT_PRESET_GROUPS[0];

  const hasLabel = (label: string) =>
    variants.some((v) => v.label.trim().toLowerCase() === label.trim().toLowerCase());

  const handleAddSingle = (label: string, groupName?: string) => {
    const clean = label.trim();
    if (!clean) return;
    if (variants.length >= MAX_PRODUCT_VARIANTS) {
      onErrorToast?.(`الحد الأقصى ${MAX_PRODUCT_VARIANTS} مقاساً أو حجماً لكل منتج.`);
      return;
    }
    if (hasLabel(clean)) return;
    onChange([
      ...variants,
      {
        id: createVariantId('var'),
        label: clean,
        group: groupName,
        price: Math.max(0, Math.round(Number(fallbackPrice) || 0)),
        inStock: true,
      },
    ]);
  };

  const handleAddCustom = () => {
    if (!customLabel.trim()) return;
    handleAddSingle(customLabel, activePreset.groupName);
    setCustomLabel('');
  };

  const handleAddAllFromPreset = () => {
    const next = appendPresetVariants(
      variants,
      activePreset.labels,
      activePreset.groupName,
      fallbackPrice
    );
    onChange(next);
  };

  const handleUpdate = (id: string, patch: Partial<ProductVariant>) => {
    onChange(variants.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  };

  const handleRemove = (id: string) => {
    onChange(variants.filter((v) => v.id !== id));
    if (expandedRowId === id) setExpandedRowId(null);
  };

  const handleVariantImageUpload = async (
    id: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingRowId(id);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.8);
      const uploadRes = await uploadMediaDataUrlToServer(
        dataUrl,
        getAuthBearerHeaders() as HeadersInit
      );
      handleUpdate(id, { image: uploadRes.url || dataUrl });
    } catch (err) {
      onErrorToast?.(
        err instanceof Error ? err.message : 'تعذر قراءة صورة المقاس.'
      );
    } finally {
      setUploadingRowId(null);
    }
  };

  const summaryText =
    variants.length > 0
      ? variants.map((v) => v.label).filter(Boolean).slice(0, 6).join('، ')
      : 'اختياري · أوزان (5 كيلو، 10 كيلو) أو مقاسات (S, M, L, XL)';

  return (
    <CollapsibleFormSection
      title="الأحجام والمقاسات والخيارات"
      icon={<Layers className="w-4 h-4" />}
      badge={variants.length > 0 ? formatVariantCountLabel(variants) : undefined}
      summary={summaryText}
      defaultOpen={defaultOpen ?? variants.length > 0}
    >
      <div className="space-y-3.5 text-xs">
        {/* Preset Group Tabs */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#4B5563] dark:text-slate-300">
              قوالب سريعة بنقرة واحدة:
            </span>
            <button
              type="button"
              onClick={handleAddAllFromPreset}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0E7C5B]/10 hover:bg-[#0E7C5B]/20 text-[#0E7C5B] dark:text-emerald-300 font-bold cursor-pointer transition-colors"
            >
              + إضافة كل ({activePreset.labelAr})
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VARIANT_PRESET_GROUPS.map((group) => {
              const active = group.id === activePreset.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setSelectedPresetId(group.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#121619] dark:bg-emerald-600 text-white border-[#121619] dark:border-emerald-600'
                      : 'bg-white dark:bg-slate-900 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-700 hover:bg-[#F7F6F2] dark:hover:bg-slate-800'
                  }`}
                >
                  {group.labelAr}
                </button>
              );
            })}
          </div>

          {/* Preset Individual Chips */}
          <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-slate-900/60 border border-[#E2DFD7] dark:border-slate-700">
            {activePreset.labels.map((label) => {
              const added = hasLabel(label);
              return (
                <button
                  key={label}
                  type="button"
                  disabled={added}
                  onClick={() => handleAddSingle(label, activePreset.groupName)}
                  className={`min-h-[32px] px-3 py-1 rounded-lg font-bold border transition-colors ${
                    added
                      ? 'bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0E7C5B] dark:text-emerald-300 border-[#A7F3D0] dark:border-emerald-800 cursor-default'
                      : 'bg-white dark:bg-slate-800 text-[#121619] dark:text-slate-100 border-[#D1CEC5] dark:border-slate-600 hover:border-[#0E7C5B] hover:text-[#0E7C5B] cursor-pointer'
                  }`}
                >
                  {added ? `✓ ${label}` : `+ ${label}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Add Input */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="أضف مقاس أو حجم مخصص (مثلاً: 15 كيلو، وسط أسود...)"
            aria-label="اسم المقاس أو الحجم المخصص"
            className="flex-1 min-h-[40px] px-3 text-xs bg-white dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-xl placeholder:text-[#9CA3AF]"
          />
          <button
            type="button"
            onClick={handleAddCustom}
            className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة</span>
          </button>
        </div>

        {/* Active Variants List */}
        {variants.length > 0 && (
          <div className="divide-y divide-[#E2DFD7] dark:divide-slate-700 rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-900/40 overflow-hidden">
            {variants.map((variant) => {
              const isExpanded = expandedRowId === variant.id;
              return (
                <div key={variant.id} className="p-2.5 sm:p-3 space-y-2.5">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5 sm:col-span-4">
                      <label className="sr-only">اسم الحجم أو المقاس</label>
                      <input
                        type="text"
                        value={variant.label}
                        onChange={(e) =>
                          handleUpdate(variant.id, { label: e.target.value })
                        }
                        placeholder="5 كيلو / XL"
                        className="w-full min-h-[38px] px-2.5 text-xs font-bold bg-[#FAF9F6] dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-lg"
                      />
                    </div>

                    <div className="col-span-4 sm:col-span-3">
                      <label className="sr-only">سعر هذا المقاس</label>
                      <input
                        type="number"
                        min={1}
                        value={variant.price || ''}
                        onChange={(e) =>
                          handleUpdate(variant.id, {
                            price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        placeholder="السعر ر.ي"
                        className="w-full min-h-[38px] px-2.5 text-xs font-mono-num font-semibold bg-[#FAF9F6] dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-lg"
                      />
                    </div>

                    <div className="col-span-3 sm:col-span-5 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdate(variant.id, {
                            inStock: variant.inStock === false,
                          })
                        }
                        className={`hidden sm:inline-flex min-h-[34px] px-2.5 items-center rounded-lg text-[11px] font-bold border cursor-pointer ${
                          variant.inStock === false
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                            : 'bg-[#E6F4EF] dark:bg-emerald-950/50 text-[#0E7C5B] dark:text-emerald-300 border-[#A7F3D0] dark:border-emerald-800'
                        }`}
                      >
                        {variant.inStock === false ? 'نافذ' : 'متوفر'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRowId(isExpanded ? null : variant.id)
                        }
                        aria-label={`خيارات إضافية لـ ${variant.label}`}
                        title="الكمية، الباركود، صورة خاصة"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 hover:text-[#121619] cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemove(variant.id)}
                        aria-label={`حذف ${variant.label}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-dashed border-[#E2DFD7] dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 mb-1">
                          الكمية بالمخزون (اختياري)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={variant.stockQty ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              handleUpdate(variant.id, { stockQty: undefined });
                            } else {
                              const qty = Math.max(0, Math.round(Number(raw) || 0));
                              handleUpdate(variant.id, {
                                stockQty: qty,
                                inStock: qty > 0,
                              });
                            }
                          }}
                          placeholder="غير محدد"
                          className="w-full min-h-[36px] px-2.5 text-xs font-mono-num bg-[#FAF9F6] dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 mb-1">
                          باركود المقاس (اختياري)
                        </label>
                        <input
                          type="text"
                          value={variant.barcode || ''}
                          onChange={(e) =>
                            handleUpdate(variant.id, {
                              barcode: e.target.value.trim() || undefined,
                            })
                          }
                          placeholder="باركود خاص..."
                          className="w-full min-h-[36px] px-2.5 text-xs font-mono-num bg-[#FAF9F6] dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 mb-1">
                          صورة خاصة (اختياري)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={variant.image || ''}
                            onChange={(e) =>
                              handleUpdate(variant.id, {
                                image: e.target.value.trim() || undefined,
                              })
                            }
                            placeholder="رابط صورة..."
                            className="flex-1 min-w-0 min-h-[36px] px-2.5 text-xs bg-[#FAF9F6] dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-lg"
                          />
                          <label
                            title="رفع صورة للمقاس"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#0E7C5B] text-[#0E7C5B] dark:text-emerald-400 hover:bg-[#E6F4EF] cursor-pointer shrink-0"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingRowId === variant.id}
                              onChange={(e) => handleVariantImageUpload(variant.id, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      </div>

                      <div className="sm:hidden flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(variant.id, {
                              inStock: variant.inStock === false,
                            })
                          }
                          className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            variant.inStock === false
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-[#E6F4EF] text-[#0E7C5B] border-[#A7F3D0]'
                          }`}
                        >
                          {variant.inStock === false ? 'نافذ' : 'متوفر للطلب'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {variants.length > 0 && (
          <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-relaxed">
            سيظهر المنتج في المتجر ببطاقة واحدة مع أزرار اختيار سريعة للمشتري، ويتغيّر السعر والصورة وحالة التوفر فورياً حسب اختياره.
          </p>
        )}
      </div>
    </CollapsibleFormSection>
  );
};

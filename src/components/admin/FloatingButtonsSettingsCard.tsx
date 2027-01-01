import React from 'react';
import {
  Monitor,
  Radio,
  RotateCcw,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
import type {
  FloatingButtonConfig,
  FloatingButtonsSettings,
} from '../../types/platform';
import {
  DEFAULT_FLOATING_BUTTONS,
  FLOATING_BUTTON_COLOR_PRESETS,
  isCustomFloatingButtonColor,
  resolveFloatingButtonPlacement,
  sanitizeFloatingButtonsSettings,
} from '../../utils/floatingButtonsConfig';

interface FloatingButtonsSettingsCardProps {
  value?: Partial<FloatingButtonsSettings> | null;
  onChange: (next: FloatingButtonsSettings) => void;
}

export const FloatingButtonsSettingsCard: React.FC<
  FloatingButtonsSettingsCardProps
> = ({ value, onChange }) => {
  const settings = sanitizeFloatingButtonsSettings(value);

  const updateButton = (
    key: 'cart' | 'kanzLive',
    patch: Partial<FloatingButtonConfig>
  ) => {
    const next = sanitizeFloatingButtonsSettings(
      {
        ...settings,
        [key]: {
          ...settings[key],
          ...patch,
        },
      },
      settings
    );
    onChange(next);
  };

  const handleReset = () => {
    onChange(sanitizeFloatingButtonsSettings(DEFAULT_FLOATING_BUTTONS));
  };

  const cartPreviewPlacement = resolveFloatingButtonPlacement({
    button: 'cart',
    settings,
    kanzLivePresent: false,
    hasMobileBottomNav: false,
  });
  const livePreviewPlacement = resolveFloatingButtonPlacement({
    button: 'kanzLive',
    settings,
    kanzLivePresent: false,
    hasMobileBottomNav: false,
  });

  const renderControlGroup = (
    key: 'kanzLive' | 'cart',
    title: string,
    subtitle: string,
    icon: React.ReactNode
  ) => {
    const cfg = settings[key];
    return (
      <div
        data-testid={`floating-btn-settings-${key}`}
        className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${
          cfg.enabled
            ? 'border-[#CFC8BA] bg-[#FCFBF8]'
            : 'border-dashed border-[#D1CEC5] bg-[#F3F1EB] opacity-80'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white border border-[#CFC8BA] flex items-center justify-center shrink-0 text-[#0E7C5B]">
              {icon}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#121619] truncate">
                {title}
              </div>
              <div className="text-[11px] text-[#4A535E]">{subtitle}</div>
            </div>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#121619] cursor-pointer shrink-0 select-none">
            <span>{cfg.enabled ? 'مفعّل' : 'مخفي'}</span>
            <input
              type="checkbox"
              data-testid={`floating-btn-${key}-enabled`}
              checked={cfg.enabled}
              onChange={(e) => updateButton(key, { enabled: e.target.checked })}
              className="w-4 h-4 accent-[#0E7C5B] cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4A535E]">
              نص الزر
            </span>
            <input
              type="text"
              data-testid={`floating-btn-${key}-label`}
              maxLength={24}
              value={cfg.label}
              onChange={(e) => updateButton(key, { label: e.target.value })}
              placeholder={DEFAULT_FLOATING_BUTTONS[key].label}
              className="w-full h-9 px-3 rounded-xl border border-[#CFC8BA] bg-white text-xs font-bold text-[#121619] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/40"
            />
          </label>

          <div className="space-y-1">
            <span className="text-[11px] font-bold text-[#4A535E] block">
              الموضع الأفقي
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['left', 'يسار الشاشة'],
                  ['right', 'يمين الشاشة'],
                ] as const
              ).map(([side, label]) => (
                <button
                  key={side}
                  type="button"
                  data-testid={`floating-btn-${key}-side-${side}`}
                  onClick={() => updateButton(key, { side })}
                  className={`h-9 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                    cfg.side === side
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-white text-[#4A535E] border-[#CFC8BA] hover:text-[#121619]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#4A535E]">
            <span>الارتفاع عن أسفل الشاشة (سطح المكتب)</span>
            <span className="font-mono-num text-[#121619] tabular-nums">
              {cfg.offsetBottomPx}px
            </span>
          </div>
          <input
            type="range"
            data-testid={`floating-btn-${key}-offset`}
            min={0}
            max={200}
            step={4}
            value={cfg.offsetBottomPx}
            onChange={(e) =>
              updateButton(key, { offsetBottomPx: Number(e.target.value) })
            }
            className="w-full accent-[#0E7C5B] cursor-pointer"
          />
          <div className="text-[10px] text-[#6B7280]">
            على الجوال يُضاف هامش أمان تلقائي (+56px) عند تفعيل الشريط السفلي.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#CFC8BA] bg-white text-[11px] font-bold text-[#121619] cursor-pointer">
            <Smartphone className="w-3.5 h-3.5 text-[#0E7C5B]" />
            <span>الجوال</span>
            <input
              type="checkbox"
              data-testid={`floating-btn-${key}-mobile`}
              checked={cfg.showOnMobile}
              onChange={(e) =>
                updateButton(key, { showOnMobile: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-[#0E7C5B] cursor-pointer"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#CFC8BA] bg-white text-[11px] font-bold text-[#121619] cursor-pointer">
            <Monitor className="w-3.5 h-3.5 text-[#0E7C5B]" />
            <span>سطح المكتب</span>
            <input
              type="checkbox"
              data-testid={`floating-btn-${key}-desktop`}
              checked={cfg.showOnDesktop}
              onChange={(e) =>
                updateButton(key, { showOnDesktop: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-[#0E7C5B] cursor-pointer"
            />
          </label>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-[#E6E1D7]">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#4A535E]">
            <span>لون الزر</span>
            <span className="font-mono-num text-[10px] text-[#6B7280] tabular-nums">
              {cfg.bgColor}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {FLOATING_BUTTON_COLOR_PRESETS.map((preset) => {
              const selected =
                (cfg.bgColor || '#0E7C5B').toUpperCase() ===
                preset.bgColor.toUpperCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.labelAr}
                  onClick={() =>
                    updateButton(key, {
                      bgColor: preset.bgColor,
                      textColor: preset.textColor,
                    })
                  }
                  className={`h-7 px-2 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                    selected
                      ? 'border-[#121619] bg-white text-[#121619] ring-1 ring-[#121619]/25'
                      : 'border-[#D8D2C6] bg-white text-[#4A535E] hover:border-[#0E7C5B]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: preset.bgColor }}
                  />
                  <span>{preset.labelAr}</span>
                </button>
              );
            })}
            <label
              title="اختيار لون مخصص"
              className="h-7 px-2 rounded-lg border border-[#D8D2C6] bg-white text-[10px] font-bold text-[#4A535E] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>مخصص</span>
              <input
                type="color"
                data-testid={`floating-btn-${key}-color`}
                value={cfg.bgColor || '#0E7C5B'}
                onChange={(e) =>
                  updateButton(key, { bgColor: e.target.value.toUpperCase() })
                }
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="floating-buttons-settings-card"
      className="lg:col-span-12 bg-white border border-[#CFC8BA] rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(18,22,25,0.05)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EAE5DC]">
        <div>
          <h3 className="text-sm font-extrabold text-[#121619]">
            إعدادات الشخصية المساعدة 3D والسلة العائمة
          </h3>
          <p className="text-[11px] text-[#4A535E]">
            تحكم بإظهار أو إخفاء الشخصية المساعدة العائمة وزر السلة، الموضع (يمين/يسار)، الارتفاع عن الأسفل، وظهور كل منهما على الجوال وسطح المكتب.
          </p>
        </div>
        <button
          type="button"
          data-testid="floating-btn-reset"
          onClick={handleReset}
          className="h-8 px-2.5 rounded-lg border border-[#CFC8BA] bg-[#FAF9F6] hover:bg-white text-[11px] font-bold text-[#121619] inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>استعادة الافتراضي</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderControlGroup(
          'kanzLive',
          'الشخصية المساعدة العائمة 3D',
          'تتواصل صوتياً وتتفاعل تلقائياً مع المستخدم بديلاً عن كنز لايف',
          <Radio className="w-4 h-4" />
        )}
        {renderControlGroup(
          'cart',
          'زر السلة العائم',
          'يظهر للزوار والمستخدمين لفتح السلة السريعة',
          <ShoppingBag className="w-4 h-4" />
        )}
      </div>

      {/* Live Mini Preview */}
      <div className="rounded-xl border border-[#DFD9CC] bg-[#F7F6F2] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-[#121619]">
            معاينة مصغّرة لموضع الزرين
          </span>
          {cartPreviewPlacement.stackOffsetPx > 0 && (
            <span className="text-[11px] font-semibold text-amber-800">
              يُرفع زر السلة تلقائياً فوق الشخصية المساعدة عند اجتماعهما في نفس الجهة لتجنب التداخل.
            </span>
          )}
        </div>
        <div className="relative h-32 rounded-xl border border-[#CFC8BA] bg-white overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-6 bg-[#0F4D39]/90 flex items-center justify-between px-3">
            <span className="w-16 h-2 rounded bg-white/40" />
            <span className="w-10 h-2 rounded bg-amber-300/70" />
          </div>
          <div className="absolute inset-x-3 top-9 flex gap-2">
            <div className="flex-1 h-12 rounded-lg bg-[#F3F1EB] border border-[#E5E0D6]" />
            <div className="flex-1 h-12 rounded-lg bg-[#F3F1EB] border border-[#E5E0D6]" />
          </div>

          {livePreviewPlacement.visible && (
            <div
              style={{
                bottom: `${Math.min(72, Math.max(8, Math.round(livePreviewPlacement.desktopBottomPx * 0.6)))}px`,
              }}
              className={`absolute ${
                livePreviewPlacement.side === 'right' ? 'right-3' : 'left-3'
              } h-8 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 shadow-md ${
                isCustomFloatingButtonColor(settings.kanzLive.bgColor)
                  ? 'border-white/25'
                  : 'bg-gradient-to-l from-[#0E7C5B] to-[#044732] text-white border-emerald-300/40'
              }`}
              data-testid="floating-preview-kanzLive"
            >
              <span
                className="inline-flex items-center gap-1.5"
                style={
                  isCustomFloatingButtonColor(settings.kanzLive.bgColor)
                    ? {
                        color: settings.kanzLive.textColor || '#FFFFFF',
                        backgroundColor: settings.kanzLive.bgColor,
                        padding: '0 8px',
                        height: '30px',
                        borderRadius: '10px',
                        margin: '0 -10px',
                      }
                    : undefined
                }
              >
                <Radio className="w-3 h-3 text-amber-300 shrink-0" />
                <span>الشخصية المساعدة 3D</span>
              </span>
            </div>
          )}

          {cartPreviewPlacement.visible && (
            <div
              style={{
                bottom: `${Math.min(82, Math.max(8, Math.round(cartPreviewPlacement.desktopBottomPx * 0.6)))}px`,
              }}
              className={`absolute ${
                cartPreviewPlacement.side === 'right' ? 'right-3' : 'left-3'
              } h-8 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 shadow-md ${
                isCustomFloatingButtonColor(settings.cart.bgColor)
                  ? 'border-white/25'
                  : 'bg-gradient-to-l from-[#0E7C5B] to-[#044732] text-white border-emerald-300/40'
              }`}
              data-testid="floating-preview-cart"
            >
              <span
                className="inline-flex items-center gap-1.5"
                style={
                  isCustomFloatingButtonColor(settings.cart.bgColor)
                    ? {
                        color: settings.cart.textColor || '#FFFFFF',
                        backgroundColor: settings.cart.bgColor,
                        padding: '0 8px',
                        height: '30px',
                        borderRadius: '10px',
                        margin: '0 -10px',
                      }
                    : undefined
                }
              >
                <ShoppingBag className="w-3 h-3 text-amber-300 shrink-0" />
                <span>{settings.cart.label}</span>
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[#121619] text-[9px] font-black inline-flex items-center justify-center">
                  2
                </span>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Maximize2,
  Monitor,
  PanelBottom,
  RotateCcw,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BottomNavItemId, DisplayFitModeId, PlatformUser } from '../types/platform';
import {
  BOTTOM_NAV_ITEM_CATALOG,
  DISPLAY_FIT_PRESETS,
  VALID_ZOOM_PERCENTS,
  stepZoomPercent,
  toggleBottomNavItemPreference,
  type UserDisplayPreferences,
} from '../utils/displayPreferences';
import {
  canUserAccessSection,
  resolvePrimaryPortalTarget,
} from '../utils/roleArchitecture';
import {
  getStoredVoiceSpeed,
  setStoredVoiceSpeed,
} from '../utils/arabicSpeechPlayer';
import { AppManualUpdateControl } from './PWAInstallButton';

interface SidebarDisplayControlsProps {
  prefs: UserDisplayPreferences;
  onChangePrefs: (next: UserDisplayPreferences) => void;
  onResetPrefs: () => void;
  currentUser: PlatformUser | null;
  hasBusinessAccess: boolean;
  accentColor?: string;
  borderColor?: string;
  mutedColor?: string;
  surfaceMutedBg?: string;
  compact?: boolean;
}

function isBottomNavItemPermitted(
  id: BottomNavItemId,
  currentUser: PlatformUser | null,
  hasBusinessAccess: boolean
): boolean {
  if (id === 'storefront') return canUserAccessSection(currentUser, 'storefront', hasBusinessAccess);
  if (id === 'haraj') return canUserAccessSection(currentUser, 'haraj', hasBusinessAccess);
  if (id === 'real_estate') return canUserAccessSection(currentUser, 'real_estate', hasBusinessAccess);
  if (id === 'transport') return canUserAccessSection(currentUser, 'transport', hasBusinessAccess);
  if (id === 'tracking') return canUserAccessSection(currentUser, 'tracking', hasBusinessAccess);
  if (id === 'portal') {
    return resolvePrimaryPortalTarget(currentUser, hasBusinessAccess).allowed;
  }
  return true;
}

export const SidebarDisplayControls: React.FC<SidebarDisplayControlsProps> = ({
  prefs,
  onChangePrefs,
  onResetPrefs,
  currentUser,
  hasBusinessAccess,
  accentColor = '#0E7C5B',
  borderColor = '#E2DFD7',
  mutedColor = '#4B5563',
  surfaceMutedBg = '#F7F6F2',
  compact = false,
}) => {
  const [voiceSpeed, setVoiceSpeed] = useState<number>(() => getStoredVoiceSpeed());

  const minZoom = VALID_ZOOM_PERCENTS[0];
  const maxZoom = VALID_ZOOM_PERCENTS[VALID_ZOOM_PERCENTS.length - 1];

  const permittedItems = BOTTOM_NAV_ITEM_CATALOG.filter((entry) =>
    isBottomNavItemPermitted(entry.id, currentUser, hasBusinessAccess)
  );

  return (
    <div
      data-testid="sidebar-display-controls"
      className={`rounded-xl border ${compact ? 'p-2.5 space-y-3' : 'p-3.5 space-y-4'}`}
      style={{
        borderColor,
        backgroundColor: surfaceMutedBg,
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Monitor className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
          <span>مقياس العرض والشريط السفلي</span>
        </div>
        <button
          type="button"
          onClick={onResetPrefs}
          title="استعادة الإعدادات الافتراضية"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer"
          style={{ borderColor, color: mutedColor }}
        >
          <RotateCcw className="w-3 h-3" />
          <span>افتراضي</span>
        </button>
      </div>

      {/* 1. Window / UI Zoom Scale */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold" style={{ color: mutedColor }}>
            تكبير وتصغير النوافذ
          </span>
          <span
            data-testid="zoom-percent-badge"
            className="font-mono-num font-bold text-xs"
            style={{ color: accentColor }}
          >
            {prefs.zoomPercent}%
          </span>
        </div>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1.5">
          <button
            type="button"
            data-testid="zoom-out-btn"
            aria-label="تصغير حجم العرض"
            disabled={prefs.zoomPercent <= minZoom}
            onClick={() =>
              onChangePrefs({
                ...prefs,
                zoomPercent: stepZoomPercent(prefs.zoomPercent, -1),
              })
            }
            className="p-2 min-h-[34px] rounded-lg border bg-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
            style={{ borderColor }}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="zoom-reset-btn"
            onClick={() => onChangePrefs({ ...prefs, zoomPercent: 100 })}
            title="إعادة التكبير إلى 100%"
            className="px-2 py-1.5 min-h-[34px] rounded-lg border bg-white text-[11px] font-semibold font-mono-num cursor-pointer"
            style={{ borderColor }}
          >
            {prefs.zoomPercent === 100 ? 'الحجم القياسي 100%' : `إعادة إلى 100%`}
          </button>

          <button
            type="button"
            data-testid="zoom-in-btn"
            aria-label="تكبير حجم العرض"
            disabled={prefs.zoomPercent >= maxZoom}
            onClick={() =>
              onChangePrefs({
                ...prefs,
                zoomPercent: stepZoomPercent(prefs.zoomPercent, 1),
              })
            }
            className="p-2 min-h-[34px] rounded-lg border bg-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
            style={{ borderColor }}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Display Fit / Container Width */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: mutedColor }}>
          <Maximize2 className="w-3 h-3 shrink-0" />
          <span>ملائمة العرض مع الشاشة</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {DISPLAY_FIT_PRESETS.map((preset) => {
            const active = prefs.displayFit === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`fit-mode-${preset.id}`}
                onClick={() =>
                  onChangePrefs({
                    ...prefs,
                    displayFit: preset.id as DisplayFitModeId,
                  })
                }
                title={preset.descriptionAr}
                aria-pressed={active}
                className="px-2 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer text-center truncate"
                style={
                  active
                    ? {
                        backgroundColor: accentColor,
                        borderColor: accentColor,
                        color: '#FFFFFF',
                      }
                    : {
                        backgroundColor: '#FFFFFF',
                        borderColor,
                      }
                }
              >
                {preset.shortAr}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Bottom Navigation Bar Master + Per-Item Toggles */}
      <div className="space-y-2 pt-2 border-t" style={{ borderColor }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <PanelBottom className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
            <span>تفعيل الشريط السفلي</span>
          </div>
          <button
            type="button"
            role="switch"
            dir="ltr"
            data-testid="toggle-bottom-nav-master"
            aria-checked={prefs.bottomNavEnabled}
            aria-label="تفعيل أو إيقاف الشريط السفلي"
            onClick={() =>
              onChangePrefs({
                ...prefs,
                bottomNavEnabled: !prefs.bottomNavEnabled,
              })
            }
            className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors cursor-pointer ${
              prefs.bottomNavEnabled ? 'justify-end' : 'justify-start'
            }`}
            style={{
              backgroundColor: prefs.bottomNavEnabled ? accentColor : '#94A3B8',
            }}
          >
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs" />
          </button>
        </div>

        {prefs.bottomNavEnabled && (
          <>
            <div className="hidden md:flex items-center justify-between gap-2 text-[11px] py-1">
              <span style={{ color: mutedColor }}>إظهار الشريط السفلي على سطح المكتب</span>
              <button
                type="button"
                role="switch"
                dir="ltr"
                data-testid="toggle-bottom-nav-desktop"
                aria-checked={prefs.bottomNavDesktopVisible}
                aria-label="إظهار الشريط السفلي على سطح المكتب"
                onClick={() =>
                  onChangePrefs({
                    ...prefs,
                    bottomNavDesktopVisible: !prefs.bottomNavDesktopVisible,
                  })
                }
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors cursor-pointer ${
                  prefs.bottomNavDesktopVisible ? 'justify-end' : 'justify-start'
                }`}
                style={{
                  backgroundColor: prefs.bottomNavDesktopVisible ? accentColor : '#94A3B8',
                }}
              >
                <span className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                عناصر الشريط السفلي (تفعيل / إيقاف)
              </div>
              <div className="space-y-1">
                {permittedItems.map((item) => {
                  const enabled = prefs.enabledBottomNavIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border bg-white"
                      style={{ borderColor }}
                    >
                      <span className="text-[11px] font-semibold truncate">
                        {item.labelAr}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        dir="ltr"
                        data-testid={`toggle-bottom-item-${item.id}`}
                        aria-checked={enabled}
                        aria-label={`تفعيل أو إيقاف ${item.labelAr} في الشريط السفلي`}
                        onClick={() =>
                          onChangePrefs(
                            toggleBottomNavItemPreference(prefs, item.id)
                          )
                        }
                        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors cursor-pointer ${
                          enabled ? 'justify-end' : 'justify-start'
                        }`}
                        style={{
                          backgroundColor: enabled ? accentColor : '#94A3B8',
                        }}
                      >
                        <span className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. Voice Speech Rate Selector (محدد سرعة الصوت للمساعد الذكي) */}
      <div className="space-y-2 pt-2.5 border-t" style={{ borderColor }}>
        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 font-bold">
            <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
            <span>محدد سرعة الصوت للمساعد</span>
          </div>
          <span className="font-mono-num font-bold text-xs" style={{ color: accentColor }}>
            {voiceSpeed.toFixed(2)}x
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {[
            { label: '0.85x', rate: 0.85, title: 'هادئ ومتأنٍ' },
            { label: '1.00x', rate: 1.0, title: 'طبيعي قياسي' },
            { label: '1.15x', rate: 1.15, title: 'سريع وتفاعلي' },
            { label: '1.25x', rate: 1.25, title: 'خاطف' },
          ].map((s) => (
            <button
              key={s.label}
              type="button"
              title={s.title}
              onClick={() => {
                setVoiceSpeed(s.rate);
                setStoredVoiceSpeed(s.rate);
              }}
              className={`py-1 rounded-md text-[11px] font-bold border cursor-pointer transition-colors ${
                Math.abs(voiceSpeed - s.rate) < 0.04
                  ? 'bg-white shadow-xs'
                  : 'bg-transparent hover:bg-white/60'
              }`}
              style={{
                borderColor: Math.abs(voiceSpeed - s.rate) < 0.04 ? accentColor : borderColor,
                color: Math.abs(voiceSpeed - s.rate) < 0.04 ? accentColor : undefined,
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <input
          type="range"
          min={0.7}
          max={1.35}
          step={0.05}
          value={voiceSpeed}
          onChange={(e) => {
            const val = Number(e.target.value);
            setVoiceSpeed(val);
            setStoredVoiceSpeed(val);
          }}
          className="w-full accent-[#0E7C5B] h-6 cursor-pointer"
        />
      </div>

      {/* 5. Cross-Device App Update Check */}
      <div className="pt-2.5 border-t" style={{ borderColor }}>
        <AppManualUpdateControl mode="card" compact />
      </div>
    </div>
  );
};

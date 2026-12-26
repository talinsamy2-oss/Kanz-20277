import React, { useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  BellRing,
  Check,
  Compass,
  Copy,
  Flame,
  Gift,
  Megaphone,
  Share2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  KanzLiveCampaign,
  KanzLiveProactiveConfig,
  PlatformSectionId,
} from '../../types/platform';
import {
  ROLE_QUICK_TOURS,
  getCampaignsForContext,
  getMissionsForRole,
  type ProactiveRoleGroup,
  type ProactiveUserState,
} from '../../utils/kanzLiveProactiveEngine';

export type KanzLiveEngagementTab = 'campaigns' | 'missions' | 'tour';

interface KanzLiveEngagementDrawerProps {
  open: boolean;
  activeTab: KanzLiveEngagementTab;
  onChangeTab: (tab: KanzLiveEngagementTab) => void;
  onClose: () => void;
  onOpenVoiceLive: () => void;
  proactiveConfig: KanzLiveProactiveConfig;
  userState: ProactiveUserState;
  roleGroup: ProactiveRoleGroup;
  governorate?: string;
  isMutedThisSession: boolean;
  onToggleMuteSession: () => void;
  speakingId: string | null;
  onSpeakText: (id: string, text: string) => void;
  onCopyCoupon: (code: string) => void;
  onShareCampaign: (campaign: KanzLiveCampaign) => void;
  onNavigateSection: (section: PlatformSectionId) => void;
  onClaimMission: (missionId: string) => void;
  onCompleteTour: () => void;
  onRecordCampaignView: () => void;
  dockClass: string;
}

const SECTION_SHORT_LABELS: Partial<Record<PlatformSectionId, string>> = {
  storefront: 'المتاجر',
  haraj: 'الحراج',
  real_estate: 'العقارات',
  transport: 'النقل',
  tracking: 'الطلبات',
  driver: 'السائق',
  merchant: 'المتجر',
  business: 'الأعمال',
  craftsman: 'الحرفيين',
  healthcare: 'الصحة',
  jobs: 'الوظائف',
  admin: 'الإدارة',
};

export const KanzLiveEngagementDrawer: React.FC<KanzLiveEngagementDrawerProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
  onOpenVoiceLive,
  proactiveConfig,
  userState,
  roleGroup,
  governorate,
  isMutedThisSession,
  onToggleMuteSession,
  speakingId,
  onSpeakText,
  onCopyCoupon,
  onShareCampaign,
  onNavigateSection,
  onClaimMission,
  onCompleteTour,
  onRecordCampaignView,
  dockClass,
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [tourIndex, setTourIndex] = useState(0);
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  if (!open) return null;

  const campaigns = getCampaignsForContext(proactiveConfig, roleGroup, governorate);
  const missions = getMissionsForRole(proactiveConfig, roleGroup);
  const tourSteps = ROLE_QUICK_TOURS[roleGroup] || ROLE_QUICK_TOURS.customer;
  const activeStep = tourSteps[Math.min(tourIndex, tourSteps.length - 1)];
  const tourAlreadyDone = userState.completedTourRoles.includes(roleGroup);

  const handleCopy = (code: string) => {
    onCopyCoupon(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleClaim = (missionId: string, points: number) => {
    onClaimMission(missionId);
    setCelebrationMsg(`كفو عليك! انضافت ${points} نقطة لرصيدك.`);
    window.setTimeout(() => setCelebrationMsg(null), 2600);
  };

  return (
    <aside
      dir="rtl"
      role="dialog"
      aria-label="مركز عروض وتحديات كنز لايف"
      data-testid="kanz-live-engagement-drawer"
      className={`kanz-ai-launcher-anchor fixed bottom-20 sm:bottom-24 ${dockClass} z-50 w-[calc(100vw-1.5rem)] max-w-[400px] max-h-[78dvh] bg-[#F7F6F2] border border-[#D1CEC5] rounded-2xl shadow-2xl overflow-hidden flex flex-col`}
    >
      {/* Header */}
      <div className="bg-[#121619] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold truncate">كنز لايف التفاعلي</h2>
          <p className="text-[11px] text-[#CBD5E1] flex items-center gap-1.5 tabular-nums">
            <span>سلسلتك: {userState.streakDays} يوم</span>
            <span aria-hidden="true">·</span>
            <span>نقاطك: {userState.totalPoints}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMuteSession}
            aria-label={isMutedThisSession ? 'تفعيل نبضات كنز لايف' : 'كتم النبضات لهذه الجلسة'}
            title={isMutedThisSession ? 'تفعيل النبضات' : 'كتم مؤقت لهذه الجلسة'}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
          >
            {isMutedThisSession ? (
              <BellOff className="w-4 h-4 text-amber-300" />
            ) : (
              <BellRing className="w-4 h-4 text-[#6EE7B7]" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق مركز كنز لايف"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="px-3 pt-2.5 pb-2 bg-white border-b border-[#E2DFD7] shrink-0">
        <div
          role="tablist"
          aria-label="تبويبات كنز لايف التفاعلي"
          className="grid grid-cols-3 gap-1 p-1 bg-[#F3F2EE] rounded-xl"
        >
          {(
            [
              { id: 'campaigns', label: 'العروض', Icon: Megaphone },
              { id: 'missions', label: 'التحديات', Icon: Flame },
              { id: 'tour', label: 'جولة سريعة', Icon: Compass },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`kanz-live-tab-${id}`}
                onClick={() => {
                  onChangeTab(id);
                  if (id === 'campaigns') onRecordCampaignView();
                }}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-[#0E7C5B] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Celebration Notice */}
      {celebrationMsg && (
        <div
          role="status"
          className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold"
        >
          {celebrationMsg}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {activeTab === 'campaigns' && (
          <>
            {campaigns.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7280] bg-white rounded-xl border border-[#E2DFD7]">
                لا توجد حملات نشطة لدورك حالياً — ترقب عروضنا القريبة.
              </div>
            ) : (
              campaigns.map((camp) => {
                const isGovMatch = Boolean(
                  governorate && camp.governorate !== 'all' && camp.governorate === governorate
                );
                const speakKey = `camp-${camp.id}`;
                const isSpeaking = speakingId === speakKey;
                return (
                  <article
                    key={camp.id}
                    className="p-3 bg-white border border-[#E2DFD7] rounded-xl space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#6B7280] flex flex-wrap items-center gap-1.5">
                          <span className={isGovMatch ? 'text-[#0E7C5B] font-bold' : ''}>
                            {isGovMatch
                              ? `قريب منك في ${governorate}`
                              : camp.governorate === 'all'
                                ? 'كل المحافظات'
                                : camp.governorate}
                          </span>
                          {camp.targetSection !== 'all' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{SECTION_SHORT_LABELS[camp.targetSection] || camp.targetSection}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-xs font-extrabold text-[#121619] mt-0.5">
                          {camp.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSpeakText(speakKey, camp.yemeniMessage)}
                        aria-label={`استمع إلى عرض ${camp.title}`}
                        className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                          isSpeaking
                            ? 'bg-[#0E7C5B] text-white'
                            : 'bg-[#F3F2EE] text-[#0E7C5B] hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {isSpeaking ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed text-[#374151]">
                      {camp.yemeniMessage}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F3F2EE]">
                      {camp.couponCode && (
                        <button
                          type="button"
                          onClick={() => handleCopy(camp.couponCode!)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#FDF8EE] border border-[#E5C97B] text-[#78350F] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === camp.couponCode ? (
                            <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span className="tabular-nums">
                            {copiedCode === camp.couponCode ? 'تم النسخ' : camp.couponCode}
                          </span>
                        </button>
                      )}
                      {camp.targetSection !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateSection(camp.targetSection as PlatformSectionId);
                            onClose();
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{camp.actionLabel}</span>
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onShareCampaign(camp)}
                        aria-label={`مشاركة ${camp.title}`}
                        className="min-h-[36px] px-2.5 mr-auto rounded-lg bg-[#F3F2EE] hover:bg-[#E5E4DE] text-[#374151] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>مشاركة</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </>
        )}

        {activeTab === 'missions' && (
          <>
            <div className="p-3 bg-white border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-[#121619]">
                  سلسلة نشاطك اليومي
                </div>
                <p className="text-[11px] text-[#6B7280]">
                  استمر بالتصفح اليومي عشان تزيد مكافآتك.
                </p>
              </div>
              <div className="text-left tabular-nums">
                <div className="text-lg font-black text-[#0E7C5B] leading-none">
                  {userState.streakDays}
                </div>
                <div className="text-[11px] text-[#6B7280]">يوم متتالي</div>
              </div>
            </div>

            {missions.map((mission) => {
              const curr = Math.min(
                mission.targetCount,
                userState.missionProgress[mission.id] || 0
              );
              const pct = Math.round((curr / Math.max(1, mission.targetCount)) * 100);
              const isDone = curr >= mission.targetCount;
              const isClaimed = userState.claimedMissionIds.includes(mission.id);
              return (
                <article
                  key={mission.id}
                  className="p-3 bg-white border border-[#E2DFD7] rounded-xl space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-extrabold text-[#121619]">
                        {mission.title}
                      </h3>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {mission.yemeniTip}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#92400E] whitespace-nowrap shrink-0 tabular-nums">
                      +{mission.rewardPoints} نقطة
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
                      <span>التقدم</span>
                      <span>
                        {curr} / {mission.targetCount}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#ECEAE4] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0E7C5B] rounded-full transition-transform duration-300 origin-right"
                        style={{ transform: `scaleX(${Math.max(0.04, pct / 100)})` }}
                      />
                    </div>
                  </div>

                  {isClaimed ? (
                    <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C5B]">
                      <Check className="w-3.5 h-3.5" />
                      <span>تم استلام المكافأة</span>
                    </div>
                  ) : isDone ? (
                    <button
                      type="button"
                      data-testid={`claim-mission-${mission.id}`}
                      onClick={() => handleClaim(mission.id, mission.rewardPoints)}
                      className="w-full min-h-[40px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      <span>استلم {mission.rewardPoints} نقطة الآن</span>
                    </button>
                  ) : (
                    <div className="text-[11px] text-[#6B7280]">
                      أكمل المهمة داخل التطبيق لفتح زر الاستلام.
                    </div>
                  )}
                </article>
              );
            })}
          </>
        )}

        {activeTab === 'tour' && activeStep && (
          <div className="p-4 bg-white border border-[#E2DFD7] rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] tabular-nums">
              <span>
                الخطوة {tourIndex + 1} من {tourSteps.length}
              </span>
              {tourAlreadyDone && (
                <span className="text-[#0E7C5B] font-bold">مكتملة اليوم</span>
              )}
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-[#121619]">
                {activeStep.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#374151]">
                {activeStep.body}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeakText(`tour-${activeStep.id}`, activeStep.spokenText)}
                className="min-h-[40px] px-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0E7C5B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {speakingId === `tour-${activeStep.id}` ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                <span>اسمع الشرح</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigateSection(activeStep.targetSection);
                  onClose();
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#F3F2EE] hover:bg-[#E5E4DE] text-[#121619] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{activeStep.actionLabel}</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-2 border-t border-[#F0EEE8] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={tourIndex === 0}
                onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
                className="min-h-[40px] px-3 rounded-xl bg-[#F3F2EE] text-[#374151] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                السابق
              </button>
              {tourIndex < tourSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setTourIndex((i) => Math.min(tourSteps.length - 1, i + 1))}
                  className="min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                >
                  التالي
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="complete-tour-btn"
                  onClick={() => {
                    onCompleteTour();
                    setCelebrationMsg('أتممت الجولة السريعة! تقدر تستلم نقاطك من التحديات.');
                    onChangeTab('missions');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                >
                  إنهاء الجولة
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer CTA back to live voice */}
      <div className="p-2.5 bg-white border-t border-[#E2DFD7] shrink-0">
        <button
          type="button"
          onClick={onOpenVoiceLive}
          className="w-full min-h-[44px] rounded-xl bg-[#121619] hover:bg-[#1F2937] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>افتح المحادثة الصوتية مع كنز لايف</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};

import React from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import { FloatingVoiceCharacter } from './common/FloatingVoiceCharacter';
import { Clock, ShieldAlert, MessageCircle, RefreshCw, LogOut, CheckCircle2, FileCheck2 } from 'lucide-react';
import type { PlatformUser, SiteContentConfig } from '../types/platform';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import { ROLE_CATALOG } from '../utils/roleArchitecture';
import { isMedicalRole, MEDICAL_SUBSCRIPTION_STATUS_LABELS } from '../utils/medicalSubscriptionEngine';
import { ApkDownloadButton } from './PWAInstallButton';

interface PendingApprovalViewProps {
  user: PlatformUser;
  supportWhatsappNumber: string;
  apkDownloadUrl?: string;
  siteContent?: SiteContentConfig;
  onRefreshStatus: () => Promise<void>;
  onLogout: () => void;
}

export const PendingApprovalView: React.FC<PendingApprovalViewProps> = ({
  user,
  supportWhatsappNumber,
  apkDownloadUrl,
  siteContent: rawSiteContent,
  onRefreshStatus,
  onLogout,
}) => {
  const isSuspended = user.accountStatus === 'suspended';
  const siteContent = mergeSiteContent(rawSiteContent);
  const logoSrc = sanitizeSafeMediaUrl(siteContent.siteLogoUrl, '/icon.svg') || '/icon.svg';
  const roleDef = ROLE_CATALOG[user.role] || ROLE_CATALOG.customer;
  const isMedical = isMedicalRole(user.role);

  return (
    <div dir="rtl" className="min-h-screen bg-[#F7F6F2] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#F7F6F2]/95 backdrop-blur-md border-b border-[#E2DFD7]">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#121619] font-bold text-sm sm:text-base whitespace-nowrap shrink-0">
            <img
              src={logoSrc}
              alt={siteContent.siteName}
              className="w-7 h-7 rounded-lg border border-[#E2DFD7] shrink-0 object-cover"
            />
            <span>{siteContent.siteName}</span>
          </div>
          <ApkDownloadButton apkUrl={apkDownloadUrl} />
        </div>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 gap-4">
        <div className="w-full max-w-xl">
          <CharacterDialogueBanner section="pending" enableLocalFallbackReplies />
        </div>
        <FloatingVoiceCharacter sectionOverride="pending" storageKey="kanz_floating_voice_pending_v1" />
        <div className="w-full max-w-xl bg-white border border-[#E2DFD7] rounded-2xl p-6 sm:p-8 space-y-5 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F7F6F2] border border-[#E2DFD7] flex items-center justify-center">
          {isSuspended ? (
            <ShieldAlert className="w-7 h-7 text-red-700" />
          ) : (
            <Clock className="w-7 h-7 text-[#B4741E]" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-[#121619]">
            {isSuspended
              ? 'تم إيقاف الحساب مؤقتاً من قبل الإدارة'
              : 'حسابك بانتظار موافقة الإدارة وتحديد الصلاحيات'}
          </h1>
          <p className="text-sm text-[#4B5563] leading-relaxed">
            {isSuspended
              ? 'هذا الحساب مقيد حالياً ولا يمكنه الوصول إلى بوابات المنصة. يرجى مراجعة الإدارة عبر الواتساب الرسمي.'
              : isMedical
                ? 'تم استلام طلب اشتراك المنشأة الطبية والوثائق القانونية، ويقوم فريق المراجعة بالتدقيق قبل تفعيل البوابة وربطها بالدليل والسوق.'
                : 'تم توثيق رقمك وإدراج حسابك في قائمة الاعتماد داخل لوحة التحكم. فور موافقة المدير وتفعيل صلاحياتك ستتمكن من الدخول مباشرة.'}
          </p>
        </div>

        <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-4 text-right text-xs space-y-2">
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">الاسم:</span>
            <span className="font-bold text-[#121619]">{user.name}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">الجوال:</span>
            <span className="font-mono-num font-semibold text-[#121619]">
              {user.phone}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">الدور المطلوب:</span>
            <span className="font-bold text-[#0E7C5B]">
              {user.staffTitle || roleDef.labelAr}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">واجهة العمل المخصصة:</span>
            <span className="font-semibold text-[#121619]">
              {roleDef.workspaceLabelAr}
            </span>
          </div>
          {user.email && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">البريد الإلكتروني:</span>
              <span className="font-mono-num font-semibold text-[#121619]">
                {user.email}
              </span>
            </div>
          )}
          {user.role === 'merchant' && user.storeName && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">اسم المتجر:</span>
              <span className="font-semibold text-[#121619]">
                {user.storeName}
                {user.storeCategory ? ` · ${user.storeCategory}` : ''}
              </span>
            </div>
          )}
          {user.role === 'driver' && (user.vehicleType || user.vehiclePlateNumber) && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">المركبة واللوحة:</span>
              <span className="font-semibold text-[#121619]">
                {user.vehicleType || 'مركبة توصيل'}
                {user.vehiclePlateNumber ? ` · ${user.vehiclePlateNumber}` : ''}
              </span>
            </div>
          )}
          {user.role === 'craftsman' && (user.craftSpecialty || user.workshopName) && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">التخصص / الورشة:</span>
              <span className="font-semibold text-[#121619]">
                {user.workshopName ? `${user.workshopName} — ` : ''}
                {user.craftSpecialty || 'خدمات مهنية'}
              </span>
            </div>
          )}
          {isMedical && user.medicalEntityName && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">اسم المنشأة:</span>
              <span className="font-semibold text-[#121619]">
                {user.medicalEntityName}
              </span>
            </div>
          )}
          {isMedical && user.medicalEntityPhone && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">هاتف المنشأة / الطوارئ:</span>
              <span className="font-mono-num font-semibold text-[#121619]">
                {user.medicalEntityPhone}
              </span>
            </div>
          )}
          {isMedical && user.medicalLicenseNumber && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">رقم الترخيص الرسمي:</span>
              <span className="font-mono-num font-semibold text-[#121619]">
                {user.medicalLicenseNumber}
              </span>
            </div>
          )}
          {isMedical && user.medicalSubscriptionStatus && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">حالة الاعتماد الطبي:</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#0B6449]">
                <FileCheck2 className="w-3.5 h-3.5" />
                {MEDICAL_SUBSCRIPTION_STATUS_LABELS[user.medicalSubscriptionStatus]}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">المنطقة:</span>
            <span className="font-semibold text-[#121619]">
              {user.governorate} · {user.district}
            </span>
          </div>
          {user.savedAddress && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5563]">العنوان:</span>
              <span className="font-semibold text-[#121619] truncate">
                {user.savedAddress}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5563]">الحالة الحالية:</span>
            <span
              className={`font-bold ${
                isSuspended ? 'text-red-700' : 'text-[#B4741E]'
              }`}
            >
              {isSuspended ? 'موقوف مؤقتاً' : 'قيد انتظار موافقة لوحة التحكم'}
            </span>
          </div>
          {user.medicalVerificationNote && (
            <div className="mt-2 pt-2 border-t border-[#E2DFD7] text-[11px] text-[#374151]">
              <strong className="text-[#121619]">ملاحظة الإدارة: </strong>
              {user.medicalVerificationNote}
            </div>
          )}
        </div>

        {!isSuspended && (
          <div className="bg-[#0E7C5B]/5 border border-[#0E7C5B]/20 rounded-xl p-4 text-right space-y-2">
            <div className="text-xs font-bold text-[#0B6449]">
              المهام والأقسام التي ستُفتح فور التفعيل:
            </div>
            <ul className="space-y-1.5">
              {roleDef.tasksAr.map((task) => (
                <li key={task} className="flex items-start gap-2 text-xs text-[#1F2937]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0 mt-0.5" />
                  <span>{task}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRefreshStatus}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#0E7C5B] text-white rounded-xl hover:bg-[#0B6449] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث حالة الموافقة
          </button>

          <a
            href={`https://wa.me/${supportWhatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] text-xs font-semibold border border-[#D1CEC5] text-[#121619] rounded-xl hover:bg-[#F7F6F2]"
          >
            <MessageCircle className="w-4 h-4 text-[#0E7C5B]" />
            تواصل واتساب {supportWhatsappNumber}
          </a>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#121619] text-white rounded-xl hover:bg-[#272D33] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج / دخول بحساب آخر
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};

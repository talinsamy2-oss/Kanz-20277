import React, { useEffect, useMemo, useRef, useState } from 'react';
import { shouldHydrateEditForm } from '../utils/syncHelper';
import {
  X,
  MessageCircle,
  UserCog,
  Wallet,
  LogOut,
  Share2,
  ReceiptText,
  FileText,
} from 'lucide-react';
import type {
  CustomPaymentMethod,
  PlatformSectionId,
  PlatformUser,
  StoreVendor,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import {
  TX_TYPE_LABELS,
  WALLET_LABELS,
  formatYER,
  isValidYemeniMobile,
} from '../utils/commissionEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import { getTransactionsForUser } from '../utils/accountingEngine';
import { buildWalletStatementPdfSpec, type PdfDocumentSpec } from '../utils/pdfExport';
import { DocumentExportModal } from './business/DocumentExportModal';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ALL_PERMISSION_LABELS,
  ROLE_CATALOG,
  ROLE_LABELS,
  getAccessibleSectionsForUser,
  getUserTaskSummary,
} from '../utils/roleArchitecture';
import { AppManualUpdateControl } from './PWAInstallButton';
import { getEffectivePermissions } from '../utils/permissions';
import { isMedicalRole } from '../utils/medicalSubscriptionEngine';
import {
  MERCHANT_STORE_CATEGORIES,
  isValidOptionalEmail,
} from '../utils/registrationValidation';

import { loadSavedLogin } from '../utils/authPersistence';
import {
  LocationPickerMap,
  type PickedLocationValue,
} from './maps/LocationPickerMap';

interface AuthOtpModalProps {
  isOpen: boolean;
  onClose: () => void;
  governorates: YemenGovernorate[];
  currentUser: PlatformUser | null;
  mapsApiKey?: string;
  transactions?: WalletTransaction[];
  stores?: StoreVendor[];
  paymentMethods?: CustomPaymentMethod[];
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
  hasBusinessAccess?: boolean;
  onNavigateSection?: (section: PlatformSectionId) => void;
  supportNumber: string;
  onUpdateProfile: (
    userId: string,
    payload: Partial<PlatformUser>
  ) => Promise<void>;
  onTopupWallet: (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    referenceCode: string
  ) => Promise<void>;
  onLogout: (forgetSavedCredentials?: boolean) => void;
}

export const AuthOtpModal: React.FC<AuthOtpModalProps> = ({
  isOpen,
  onClose,
  governorates,
  currentUser,
  mapsApiKey = '',
  transactions = [],
  stores = [],
  paymentMethods,
  liteMode = false,
  onToggleLiteMode,
  hasBusinessAccess = false,
  onNavigateSection,
  supportNumber,
  onUpdateProfile,
  onTopupWallet,
  onLogout,
}) => {
  const [showAllPerms, setShowAllPerms] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGov, setEditGov] = useState('أمانة العاصمة');
  const [editDistrict, setEditDistrict] = useState('السبعين');
  const [editAddress, setEditAddress] = useState('');
  const [editLocation, setEditLocation] = useState<PickedLocationValue>({});
  const [editWalletProvider, setEditWalletProvider] =
    useState<WalletProvider>('jaib');
  const [editWalletNumber, setEditWalletNumber] = useState('');
  const [editVehicle, setEditVehicle] = useState('');
  const [editVehiclePlate, setEditVehiclePlate] = useState('');
  const [editDrivingLicense, setEditDrivingLicense] = useState('');
  const [editVehicleModel, setEditVehicleModel] = useState('');
  const [editNationalIdNumber, setEditNationalIdNumber] = useState('');
  const [editStoreName, setEditStoreName] = useState('');
  const [editStoreCategory, setEditStoreCategory] = useState('');
  const [editCommercialReg, setEditCommercialReg] = useState('');
  const [editWorkingHours, setEditWorkingHours] = useState('');
  const [editStoreDesc, setEditStoreDesc] = useState('');
  const [editWorkshopName, setEditWorkshopName] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [editCraftExpYears, setEditCraftExpYears] = useState('');
  const [editCraftWarranty, setEditCraftWarranty] = useState('');
  const [editCraftHours, setEditCraftHours] = useState('');
  const [editCraftEmergency, setEditCraftEmergency] = useState(false);
  const [editCraftBio, setEditCraftBio] = useState('');
  const [editMedPhone, setEditMedPhone] = useState('');
  const [editMedHours, setEditMedHours] = useState('');
  const [editMedSpecialties, setEditMedSpecialties] = useState('');
  const [editMedEmergency, setEditMedEmergency] = useState(false);

  const [topupAmount, setTopupAmount] = useState('5000');
  const [topupWallet, setTopupWallet] = useState<WalletProvider>('jaib');
  const [topupRef, setTopupRef] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  const lastHydratedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      lastHydratedUserIdRef.current = null;
      return;
    }
    if (
      !currentUser ||
      !shouldHydrateEditForm({
        isOpen,
        entityKey: currentUser.id,
        lastHydratedKey: lastHydratedUserIdRef.current,
      })
    ) {
      return;
    }
    lastHydratedUserIdRef.current = currentUser.id;
    const govDistricts =
      governorates.find((g) => g.name === currentUser.governorate)?.districts ||
      ['السبعين'];
    setEditName(currentUser.name);
    setEditPhone(currentUser.phone);
    setEditEmail(currentUser.email || '');
    setEditGov(currentUser.governorate);
    setEditDistrict(
      govDistricts.includes(currentUser.district)
        ? currentUser.district
        : govDistricts[0] || currentUser.district
    );
    setEditAddress(currentUser.savedAddress || '');
    setEditLocation({
      lat: currentUser.lat,
      lng: currentUser.lng,
      locationLabel: currentUser.locationLabel || '',
    });
    setEditWalletProvider(currentUser.preferredWallet);
    setEditWalletNumber(currentUser.walletNumber);
    setEditVehicle(currentUser.vehicleType || '');
    setEditVehiclePlate(currentUser.vehiclePlateNumber || '');
    setEditDrivingLicense(currentUser.drivingLicenseNumber || '');
    setEditVehicleModel(currentUser.vehicleModel || '');
    setEditNationalIdNumber(currentUser.nationalIdNumber || '');
    setEditStoreName(currentUser.storeName || '');
    setEditStoreCategory(currentUser.storeCategory || '');
    setEditCommercialReg(currentUser.commercialRegisterNumber || '');
    setEditWorkingHours(currentUser.workingHours || '');
    setEditStoreDesc(currentUser.storeDescription || '');
    setEditWorkshopName(currentUser.workshopName || '');
    setEditSpecialty(currentUser.craftSpecialty || '');
    setEditCraftExpYears(
      currentUser.craftExperienceYears !== undefined
        ? String(currentUser.craftExperienceYears)
        : ''
    );
    setEditCraftWarranty(
      currentUser.craftWarrantyDays !== undefined
        ? String(currentUser.craftWarrantyDays)
        : ''
    );
    setEditCraftHours(currentUser.craftWorkingHours || '');
    setEditCraftEmergency(Boolean(currentUser.craftEmergencyAvailable));
    setEditCraftBio(currentUser.craftBio || '');
    setEditMedPhone(currentUser.medicalEntityPhone || '');
    setEditMedHours(currentUser.medicalWorkingHours || '');
    setEditMedSpecialties(currentUser.medicalSpecialties || '');
    setEditMedEmergency(Boolean(currentUser.medicalHasEmergency24h));
    setErrorMsg('');
    setSuccessMsg('');
  }, [currentUser, governorates, isOpen]);

  const editDistricts = useMemo(() => {
    const base =
      governorates.find((g) => g.name === editGov)?.districts || ['السبعين'];
    if (editDistrict && !base.includes(editDistrict)) {
      return [editDistrict, ...base];
    }
    return base;
  }, [governorates, editGov, editDistrict]);

  const fullUserTransactions = useMemo(() => {
    return getTransactionsForUser(currentUser, transactions, stores);
  }, [currentUser, transactions, stores]);

  const userTransactions = useMemo(
    () => fullUserTransactions.slice(0, 10),
    [fullUserTransactions]
  );

  const activePaymentMethods = useMemo(
    () => getActivePaymentMethods(paymentMethods),
    [paymentMethods]
  );

  const digitalTopupMethods = useMemo(
    () => activePaymentMethods.filter((m) => m.code !== 'cod'),
    [activePaymentMethods]
  );

  useEffect(() => {
    if (
      digitalTopupMethods.length > 0 &&
      !digitalTopupMethods.some((m) => m.code === topupWallet)
    ) {
      setTopupWallet(digitalTopupMethods[0].code as WalletProvider);
    }
  }, [digitalTopupMethods, topupWallet]);

  const handleShareApp = async () => {
    const shareUrl = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'منصة كنز اليمن — التجارة والخدمات المتكاملة',
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setSuccessMsg('تم نسخ رابط التطبيق الرسمي لمشاركته ونشره.');
    } catch {
      setSuccessMsg(`رابط التطبيق الرسمي: ${shareUrl}`);
    }
  };

  if (!isOpen || !currentUser) return null;

  const handleSaveOwnProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (editName.trim().length < 2) {
      setErrorMsg('يرجى إدخال الاسم الكامل (حرفين على الأقل).');
      return;
    }
    if (!isValidYemeniMobile(editPhone)) {
      setErrorMsg('يرجى إدخال رقم جوال يمني صحيح.');
      return;
    }
    if (!isValidOptionalEmail(editEmail)) {
      setErrorMsg('صيغة البريد الإلكتروني غير صحيحة.');
      return;
    }
    setLoading(true);
    try {
      const isMed = isMedicalRole(currentUser.role);
      await onUpdateProfile(currentUser.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        governorate: editGov,
        district: editDistrict,
        savedAddress: editAddress.trim(),
        lat: editLocation.lat ?? (null as unknown as number),
        lng: editLocation.lng ?? (null as unknown as number),
        locationLabel: editLocation.locationLabel?.trim() || '',
        preferredWallet: editWalletProvider,
        walletNumber: editWalletNumber.trim(),
        vehicleType: currentUser.role === 'driver' ? editVehicle.trim() : undefined,
        vehiclePlateNumber:
          currentUser.role === 'driver' ? editVehiclePlate.trim() : undefined,
        drivingLicenseNumber:
          currentUser.role === 'driver' ? editDrivingLicense.trim() : undefined,
        vehicleModel:
          currentUser.role === 'driver' ? editVehicleModel.trim() : undefined,
        nationalIdNumber:
          currentUser.role === 'driver' || currentUser.role === 'craftsman'
            ? editNationalIdNumber.trim()
            : undefined,
        storeName:
          currentUser.role === 'merchant' ? editStoreName.trim() : undefined,
        storeCategory:
          currentUser.role === 'merchant' ? editStoreCategory.trim() : undefined,
        commercialRegisterNumber:
          currentUser.role === 'merchant' ? editCommercialReg.trim() : undefined,
        workingHours:
          currentUser.role === 'merchant' ? editWorkingHours.trim() : undefined,
        storeDescription:
          currentUser.role === 'merchant' ? editStoreDesc.trim() : undefined,
        workshopName:
          currentUser.role === 'craftsman' ? editWorkshopName.trim() : undefined,
        craftSpecialty:
          currentUser.role === 'craftsman' ? editSpecialty.trim() : undefined,
        craftExperienceYears:
          currentUser.role === 'craftsman' && editCraftExpYears !== ''
            ? Number(editCraftExpYears)
            : undefined,
        craftWarrantyDays:
          currentUser.role === 'craftsman' && editCraftWarranty !== ''
            ? Number(editCraftWarranty)
            : undefined,
        craftWorkingHours:
          currentUser.role === 'craftsman' ? editCraftHours.trim() : undefined,
        craftEmergencyAvailable:
          currentUser.role === 'craftsman' ? editCraftEmergency : undefined,
        craftBio:
          currentUser.role === 'craftsman' ? editCraftBio.trim() : undefined,
        medicalEntityPhone: isMed ? editMedPhone.trim() : undefined,
        medicalWorkingHours: isMed ? editMedHours.trim() : undefined,
        medicalSpecialties: isMed ? editMedSpecialties.trim() : undefined,
        medicalHasEmergency24h:
          isMed && currentUser.role !== 'medical_wholesaler'
            ? editMedEmergency
            : undefined,
      });
      setSuccessMsg('تم حفظ وتحديث بيانات حسابك والمحفظة بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحديث البيانات.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTopupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const refCheck = validateRealTransferReference(topupRef);
    if (!refCheck.ok) {
      setErrorMsg(refCheck.error);
      return;
    }
    setLoading(true);
    try {
      await onTopupWallet(
        currentUser.id,
        Number(topupAmount),
        topupWallet,
        refCheck.reference
      );
      setTopupRef('');
      setSuccessMsg(
        `تم تسجيل طلب شحن بمبلغ ${formatYER(Number(topupAmount))} قيد مراجعة المالية — سيُضاف لرصيدك فور المطابقة.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل طلب شحن المحفظة.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-4 gap-3">
          <div>
            <h2
              id="auth-modal-title"
              className="text-lg sm:text-xl font-bold text-[#121619]"
            >
              حسابي ومحفظتي
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5">
              إدارة البيانات الشخصية والمحفظة · واتساب الدعم{' '}
              <span className="font-mono-num">{supportNumber}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold border border-red-200 text-red-700 bg-red-50 rounded-xl hover:bg-red-100 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              تسجيل الخروج
            </button>
            {Boolean(loadSavedLogin()?.rememberMe) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold border border-[#D1CEC5] text-[#4B5563] bg-[#F7F6F2] rounded-xl hover:text-red-700 cursor-pointer"
              >
                مسح حفظ الاسم والخروج
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الحساب"
              className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B5563] hover:bg-[#F7F6F2] hover:text-[#121619] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm rounded-xl"
          >
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div
            role="status"
            className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs sm:text-sm rounded-xl font-medium"
          >
            {successMsg}
          </div>
        )}

        {/* Account Summary Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F6F2] border border-[#E2DFD7] p-4 rounded-xl">
          <div className="flex items-center gap-2.5">
            <UserCog className="w-5 h-5 text-[#0E7C5B]" />
            <div>
              <div className="text-sm font-bold text-[#121619]">
                {currentUser.name}
              </div>
              <div className="text-xs text-[#4B5563] font-mono-num">
                {currentUser.staffTitle || ROLE_LABELS[currentUser.role]} ·{' '}
                {ROLE_CATALOG[currentUser.role]?.workspaceLabelAr} ·{' '}
                {currentUser.username || currentUser.phone}
              </div>
            </div>
          </div>
          <div className="text-left">
            <div className="text-[11px] text-[#4B5563]">رصيد المحفظة</div>
            <div className="text-base font-bold text-[#0E7C5B] font-mono-num">
              {formatYER(currentUser.walletBalance)}
            </div>
          </div>
        </div>

        <AppManualUpdateControl mode="card" />

        {/* Role, Unlocked Sections & Active Tasks Blueprint */}
        {(() => {
          const effectivePerms = getEffectivePermissions(currentUser);
          const unlockedSections = getAccessibleSectionsForUser(
            currentUser,
            hasBusinessAccess
          );
          const tasks = getUserTaskSummary(currentUser, hasBusinessAccess);
          return (
            <div
              data-testid="account-role-blueprint"
              className="bg-[#0E7C5B]/5 border border-[#0E7C5B]/20 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#0B6449]">
                    دوري وصلاحياتي والأقسام المفعّلة ({effectivePerms.length} صلاحية)
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    {ROLE_CATALOG[currentUser.role]?.descriptionAr}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllPerms((v) => !v)}
                  className="text-[11px] font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                >
                  {showAllPerms ? 'إخفاء الصلاحيات التفصيلية' : 'عرض الصلاحيات التفصيلية'}
                </button>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#121619] mb-1.5">
                  الأقسام والبوابات المتاحة لك (اضغط للانتقال السريع):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unlockedSections.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        if (onNavigateSection) {
                          onNavigateSection(sec.id);
                          onClose();
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[11px] font-semibold text-[#121619] cursor-pointer transition-colors"
                    >
                      {sec.labelAr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[#121619]">
                  المهام المصرّح بها لحسابك:
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[#374151]">
                  {tasks.map((t) => (
                    <li key={t} className="flex items-start gap-1.5">
                      <span className="text-[#0E7C5B] font-bold">•</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {showAllPerms && (
                <div className="pt-2 border-t border-[#0E7C5B]/20 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#1F2937]">
                  {effectivePerms.map((p) => (
                    <div
                      key={p}
                      className="bg-white border border-[#E2DFD7] rounded-lg px-2 py-1"
                    >
                      {ALL_PERMISSION_LABELS[p] || p}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Own Profile Form */}
        <form onSubmit={handleSaveOwnProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="prof-name"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                الاسم الكامل
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
              />
            </div>
            <div>
              <label
                htmlFor="prof-phone"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                رقم الجوال اليمني
              </label>
              <input
                id="prof-phone"
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label
                htmlFor="prof-gov"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                المحافظة
              </label>
              <select
                id="prof-gov"
                value={editGov}
                onChange={(e) => {
                  const g = e.target.value;
                  setEditGov(g);
                  setEditDistrict(
                    governorates.find((x) => x.name === g)?.districts[0] || ''
                  );
                }}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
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
                htmlFor="prof-dist"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                المديرية
              </label>
              <select
                id="prof-dist"
                value={editDistrict}
                onChange={(e) => setEditDistrict(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
              >
                {editDistricts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="prof-wallet-prov"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                المحفظة المعتمدة
              </label>
              <select
                id="prof-wallet-prov"
                value={editWalletProvider}
                onChange={(e) =>
                  setEditWalletProvider(e.target.value as WalletProvider)
                }
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
              >
                {activePaymentMethods.map((pm) => (
                  <option key={pm.code} value={pm.code}>
                    {pm.nameAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="prof-wallet-num"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                رقم حساب المحفظة
              </label>
              <input
                id="prof-wallet-num"
                type="text"
                value={editWalletNumber}
                onChange={(e) => setEditWalletNumber(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="prof-email"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                البريد الإلكتروني (اختياري)
              </label>
              <input
                id="prof-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label
                htmlFor="prof-address"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                العنوان المحفوظ للتوصيل / الموقع
              </label>
              <input
                id="prof-address"
                type="text"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                placeholder="الشارع، الحي، المعلم الأقرب..."
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
              />
            </div>
          </div>

          {(currentUser.role === 'merchant' ||
            currentUser.role === 'craftsman' ||
            isMedicalRole(currentUser.role)) && (
            <LocationPickerMap
              apiKey={mapsApiKey}
              governorate={editGov}
              value={editLocation}
              onChange={setEditLocation}
              compact
              title="موقع المتجر / المنشأة على الخريطة"
              subtitle="تحديث الدبوس يزامن موقعك مباشرة في بطاقة المتجر والبحث عن القريبين من العملاء."
            />
          )}

          {currentUser.role === 'merchant' && (
            <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
              <div className="text-xs font-bold text-[#121619]">بيانات المتجر والنشاط التجاري</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-store-name" className="block text-xs font-semibold text-[#121619] mb-1">
                    اسم المتجر
                  </label>
                  <input
                    id="prof-store-name"
                    type="text"
                    value={editStoreName}
                    onChange={(e) => setEditStoreName(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="prof-store-cat" className="block text-xs font-semibold text-[#121619] mb-1">
                    التصنيف الرئيسي
                  </label>
                  <select
                    id="prof-store-cat"
                    value={editStoreCategory}
                    onChange={(e) => setEditStoreCategory(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="">اختر التصنيف</option>
                    {MERCHANT_STORE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-comm-reg" className="block text-xs font-semibold text-[#121619] mb-1">
                    رقم السجل التجاري
                  </label>
                  <input
                    id="prof-comm-reg"
                    type="text"
                    value={editCommercialReg}
                    onChange={(e) => setEditCommercialReg(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-store-hours" className="block text-xs font-semibold text-[#121619] mb-1">
                    أوقات العمل
                  </label>
                  <input
                    id="prof-store-hours"
                    type="text"
                    value={editWorkingHours}
                    onChange={(e) => setEditWorkingHours(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="prof-store-desc" className="block text-xs font-semibold text-[#121619] mb-1">
                  نبذة عن المتجر
                </label>
                <textarea
                  id="prof-store-desc"
                  rows={2}
                  value={editStoreDesc}
                  onChange={(e) => setEditStoreDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>
          )}

          {currentUser.role === 'driver' && (
            <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
              <div className="text-xs font-bold text-[#121619]">بيانات المركبة والهوية</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-vehicle" className="block text-xs font-semibold text-[#121619] mb-1">
                    وسيلة التوصيل
                  </label>
                  <input
                    id="prof-vehicle"
                    type="text"
                    value={editVehicle}
                    onChange={(e) => setEditVehicle(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="prof-plate" className="block text-xs font-semibold text-[#121619] mb-1">
                    رقم لوحة المركبة
                  </label>
                  <input
                    id="prof-plate"
                    type="text"
                    value={editVehiclePlate}
                    onChange={(e) => setEditVehiclePlate(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-driver-id" className="block text-xs font-semibold text-[#121619] mb-1">
                    رقم البطاقة الشخصية
                  </label>
                  <input
                    id="prof-driver-id"
                    type="text"
                    value={editNationalIdNumber}
                    onChange={(e) => setEditNationalIdNumber(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-license" className="block text-xs font-semibold text-[#121619] mb-1">
                    رقم رخصة القيادة
                  </label>
                  <input
                    id="prof-license"
                    type="text"
                    value={editDrivingLicense}
                    onChange={(e) => setEditDrivingLicense(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prof-vehicle-model" className="block text-xs font-semibold text-[#121619] mb-1">
                    الموديل واللون
                  </label>
                  <input
                    id="prof-vehicle-model"
                    type="text"
                    value={editVehicleModel}
                    onChange={(e) => setEditVehicleModel(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>
            </div>
          )}

          {currentUser.role === 'craftsman' && (
            <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
              <div className="text-xs font-bold text-[#121619]">بيانات المهنة والورشة</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-spec" className="block text-xs font-semibold text-[#121619] mb-1">
                    التخصص المهني
                  </label>
                  <input
                    id="prof-spec"
                    type="text"
                    value={editSpecialty}
                    onChange={(e) => setEditSpecialty(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="prof-workshop" className="block text-xs font-semibold text-[#121619] mb-1">
                    اسم الورشة / المركز
                  </label>
                  <input
                    id="prof-workshop"
                    type="text"
                    value={editWorkshopName}
                    onChange={(e) => setEditWorkshopName(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="prof-craft-exp" className="block text-xs font-semibold text-[#121619] mb-1">
                    سنوات الخبرة
                  </label>
                  <input
                    id="prof-craft-exp"
                    type="number"
                    min={0}
                    max={60}
                    value={editCraftExpYears}
                    onChange={(e) => setEditCraftExpYears(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-craft-warranty" className="block text-xs font-semibold text-[#121619] mb-1">
                    ضمان العمل (بالأيام)
                  </label>
                  <input
                    id="prof-craft-warranty"
                    type="number"
                    min={0}
                    max={365}
                    value={editCraftWarranty}
                    onChange={(e) => setEditCraftWarranty(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-craft-hours" className="block text-xs font-semibold text-[#121619] mb-1">
                    أوقات العمل
                  </label>
                  <input
                    id="prof-craft-hours"
                    type="text"
                    value={editCraftHours}
                    onChange={(e) => setEditCraftHours(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label htmlFor="prof-craft-id" className="block text-xs font-semibold text-[#121619] mb-1">
                    رقم البطاقة الشخصية
                  </label>
                  <input
                    id="prof-craft-id"
                    type="text"
                    value={editNationalIdNumber}
                    onChange={(e) => setEditNationalIdNumber(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editCraftEmergency}
                    onChange={(e) => setEditCraftEmergency(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>أستقبل طلبات الصيانة العاجلة والطوارئ</span>
                </label>
              </div>
              <div>
                <label htmlFor="prof-craft-bio" className="block text-xs font-semibold text-[#121619] mb-1">
                  وصف الخدمات ومناطق التغطية
                </label>
                <textarea
                  id="prof-craft-bio"
                  rows={2}
                  value={editCraftBio}
                  onChange={(e) => setEditCraftBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>
          )}

          {isMedicalRole(currentUser.role) && (
            <div className="p-3.5 bg-[#0E7C5B]/5 border border-[#0E7C5B]/25 rounded-xl space-y-3">
              <div className="text-xs font-bold text-[#0B6449]">بيانات المنشأة الطبية</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-med-phone" className="block text-xs font-semibold text-[#121619] mb-1">
                    هاتف المنشأة / الطوارئ
                  </label>
                  <input
                    id="prof-med-phone"
                    type="tel"
                    value={editMedPhone}
                    onChange={(e) => setEditMedPhone(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="prof-med-hours" className="block text-xs font-semibold text-[#121619] mb-1">
                    أوقات الدوام
                  </label>
                  <input
                    id="prof-med-hours"
                    type="text"
                    value={editMedHours}
                    onChange={(e) => setEditMedHours(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prof-med-specs" className="block text-xs font-semibold text-[#121619] mb-1">
                    التخصصات / الأقسام أو أصناف الجملة
                  </label>
                  <input
                    id="prof-med-specs"
                    type="text"
                    value={editMedSpecialties}
                    onChange={(e) => setEditMedSpecialties(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                {currentUser.role !== 'medical_wholesaler' && (
                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-[#0B6449] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editMedEmergency}
                      onChange={(e) => setEditMedEmergency(e.target.checked)}
                      className="w-4 h-4 accent-[#0E7C5B]"
                    />
                    <span>خدمة طوارئ / مناوبة 24 ساعة</span>
                  </label>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-sm font-semibold rounded-xl hover:bg-[#0B6449] disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'جاري حفظ التعديلات...' : 'حفظ تعديلات بياناتي'}
            </button>
          </div>
        </form>

        {/* Wallet Topup Box */}
        <form
          onSubmit={handleTopupSubmit}
          className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121619]">
              <Wallet className="w-4 h-4 text-[#0E7C5B]" />
              <span>شحن رصيد المحفظة عبر المحافظ اليمنية</span>
            </div>
            {onToggleLiteMode && (
              <button
                type="button"
                onClick={onToggleLiteMode}
                className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                  liteMode
                    ? 'bg-[#FEF3C7] text-[#78350F] border-[#D4A459]'
                    : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                }`}
              >
                {liteMode ? 'الوضع السريع: مفعّل' : 'تفعيل الوضع السريع'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="محفظة الشحن"
              value={topupWallet}
              onChange={(e) =>
                setTopupWallet(e.target.value as WalletProvider)
              }
              className="px-3 py-2 min-h-[44px] text-xs bg-white border border-[#D1CEC5] rounded-xl"
            >
              {(digitalTopupMethods.length > 0
                ? digitalTopupMethods
                : Object.entries(WALLET_LABELS)
                    .filter(([k]) => k !== 'cod')
                    .map(([code, nameAr]) => ({ code, nameAr }))
              ).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.nameAr}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={500}
              step={500}
              aria-label="مبلغ الشحن"
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value)}
              className="px-3 py-2 min-h-[44px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
            />
            <input
              type="text"
              required
              minLength={4}
              aria-label="رقم إشعار الشحن"
              value={topupRef}
              onChange={(e) => setTopupRef(e.target.value)}
              placeholder="رقم إشعار الحوالة (إلزامي)"
              className="px-3 py-2 min-h-[44px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2 min-h-[44px] bg-[#121619] text-white text-xs font-semibold rounded-xl hover:bg-[#272D33] cursor-pointer"
            >
              إرسال طلب الشحن للمطابقة
            </button>
          </div>
        </form>

        {/* Account Wallet Statement */}
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121619]">
              <ReceiptText className="w-4 h-4 text-[#0E7C5B]" />
              <span>كشف حساب المحفظة والحركات المالية</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#4B5563] font-mono-num">
                {fullUserTransactions.length} حركة
              </span>
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildWalletStatementPdfSpec(currentUser, fullUserTransactions)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-[#0E7C5B] text-white text-xs font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>كشف المحفظة PDF / واتساب</span>
              </button>
            </div>
          </div>

          {userTransactions.length === 0 ? (
            <div className="py-4 text-center text-xs text-[#6B7280]">
              لا توجد حركات مالية مسجلة على هذا الحساب بعد.
            </div>
          ) : (
            <div className="divide-y divide-[#E2DFD7] max-h-56 overflow-y-auto text-xs">
              {userTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#121619] truncate">
                      {TX_TYPE_LABELS[tx.txType]} ·{' '}
                      <span className="font-mono-num">{tx.referenceCode}</span>
                    </div>
                    <div className="text-[#4B5563] truncate mt-0.5">
                      {tx.note || `${tx.fromUser} ← ${tx.toUser}`}
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="font-bold font-mono-num text-[#121619]">
                      {formatYER(tx.amount)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        tx.status === 'verified'
                          ? 'text-[#0E7C5B]'
                          : tx.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-[#B4741E]'
                      }`}
                    >
                      {tx.status === 'verified'
                        ? 'معتمد'
                        : tx.status === 'rejected'
                          ? 'مرفوض ومسترد'
                          : 'قيد المراجعة'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mobile App Install, Share Link & WhatsApp Support Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2DFD7]">
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleShareApp}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] rounded-xl hover:border-[#0E7C5B] cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#0E7C5B]" />
              <span>مشاركة رابط التطبيق</span>
            </button>
          </div>
          <a
            href={`https://wa.me/${supportNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C5B] hover:underline min-h-[44px]"
          >
            <MessageCircle className="w-4 h-4" />
            تواصل مع الدعم ({supportNumber})
          </a>
        </div>
      </div>

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};

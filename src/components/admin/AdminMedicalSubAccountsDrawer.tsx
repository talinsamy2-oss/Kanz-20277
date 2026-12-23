import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Plus,
  Shield,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  DOCTOR_TITLES,
  type HealthcareDoctor,
  type HealthcareFacility,
} from '../../utils/communityHubEngine';
import {
  MEDICAL_ROLE_LABELS,
  isMedicalCareProviderRole,
  type MedicalEntityRole,
  type MedicalSubAccountPreset,
  type MedicalSubAccountSummary,
} from '../../utils/medicalSubscriptionEngine';
import { formatYER } from '../../utils/commissionEngine';

interface AdminMedicalSubAccountsDrawerProps {
  open: boolean;
  entityUserId: string | null;
  facilityFallback?: HealthcareFacility | null;
  onClose: () => void;
  onChanged: () => void;
}

interface DoctorRosterItem extends HealthcareDoctor {
  accountStatus?: 'active' | 'pending_approval' | 'suspended';
}

export const AdminMedicalSubAccountsDrawer: React.FC<AdminMedicalSubAccountsDrawerProps> = ({
  open,
  entityUserId,
  facilityFallback,
  onClose,
  onChanged,
}) => {
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [entityInfo, setEntityInfo] = useState<{
    id: string;
    role: MedicalEntityRole;
    name: string;
    medicalEntityName: string;
    linkedFacilityId: string | null;
    linkedFacilityName: string | null;
    linkedStoreId: string | null;
    linkedStoreName: string | null;
  } | null>(null);
  const [doctors, setDoctors] = useState<DoctorRosterItem[]>([]);
  const [staffSubAccounts, setStaffSubAccounts] = useState<MedicalSubAccountSummary[]>([]);
  const [presets, setPresets] = useState<MedicalSubAccountPreset[]>([]);

  // Add/Edit Doctor form
  const [showDoctorForm, setShowDoctorForm] = useState(false);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [docName, setDocName] = useState('');
  const [docTitle, setDocTitle] = useState('أخصائي');
  const [docSpecialty, setDocSpecialty] = useState('طب عام');
  const [docFeeYer, setDocFeeYer] = useState('5000');
  const [docRemoteEnabled, setDocRemoteEnabled] = useState(false);
  const [docRemoteFeeYer, setDocRemoteFeeYer] = useState('');
  const [docAvailable, setDocAvailable] = useState(true);
  const [docBio, setDocBio] = useState('');
  const [docCreatePortal, setDocCreatePortal] = useState(true);
  const [docPhone, setDocPhone] = useState('');
  const [docUsername, setDocUsername] = useState('');
  const [docPassword, setDocPassword] = useState('');
  const [docPortalActive, setDocPortalActive] = useState(true);

  // Add/Edit Staff sub-account form
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffPresetKey, setStaffPresetKey] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffTitleLabel, setStaffTitleLabel] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffActive, setStaffActive] = useState(true);

  const loadData = useCallback(async () => {
    if (!open || (!entityUserId && !facilityFallback)) return;
    if (!entityUserId && facilityFallback) {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch('/api/healthcare/facilities?includeInactive=true', {
          credentials: 'include',
          headers: getAuthBearerHeaders(),
        });
        const data = await res.json().catch(() => null);
        const fresh =
          (Array.isArray(data?.facilities)
            ? data.facilities.find((f: HealthcareFacility) => f.id === facilityFallback.id)
            : null) || facilityFallback;
        setEntityInfo({
          id: fresh.ownerId || '',
          role: fresh.facilityType === 'clinic' ? 'clinic' : 'hospital',
          name: fresh.name,
          medicalEntityName: fresh.name,
          linkedFacilityId: fresh.id,
          linkedFacilityName: fresh.name,
          linkedStoreId: null,
          linkedStoreName: null,
        });
        setDoctors(Array.isArray(fresh.doctors) ? fresh.doctors : []);
        setStaffSubAccounts([]);
        setPresets([]);
      } finally {
        setLoading(false);
      }
      return;
    }
    if (!entityUserId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/medical/accounts/${entityUserId}/subaccounts`, {
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحميل الحسابات الفرعية للمنشأة.');
        return;
      }
      setEntityInfo(data.entity || null);
      setDoctors(Array.isArray(data.doctors) ? data.doctors : []);
      setStaffSubAccounts(Array.isArray(data.staffSubAccounts) ? data.staffSubAccounts : []);
      const fetchedPresets: MedicalSubAccountPreset[] = Array.isArray(data.presets) ? data.presets : [];
      setPresets(fetchedPresets);
      if (fetchedPresets.length > 0) {
        setStaffPresetKey((prev) => prev || fetchedPresets[0].key);
        setStaffTitleLabel((prev) => prev || fetchedPresets[0].label);
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [open, entityUserId, facilityFallback]);

  useEffect(() => {
    if (open && (entityUserId || facilityFallback)) {
      setShowDoctorForm(false);
      setShowStaffForm(false);
      setEditingDoctorId(null);
      setEditingStaffId(null);
      setSuccessMsg('');
      void loadData();
    }
  }, [open, entityUserId, facilityFallback, loadData]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || (!entityUserId && !facilityFallback)) return null;

  const isCareProvider = entityInfo ? isMedicalCareProviderRole(entityInfo.role) : false;

  const resetDoctorForm = (doc?: DoctorRosterItem) => {
    setEditingDoctorId(doc ? doc.id : null);
    setDocName(doc?.name || '');
    setDocTitle(doc?.title || 'أخصائي');
    setDocSpecialty(doc?.specialty || 'طب عام');
    setDocFeeYer(String(doc?.consultationFeeYer ?? 5000));
    setDocRemoteEnabled(Boolean(doc?.remoteConsultationEnabled));
    setDocRemoteFeeYer(
      doc?.remoteConsultationFeeYer !== undefined && doc?.remoteConsultationFeeYer !== null
        ? String(doc.remoteConsultationFeeYer)
        : ''
    );
    setDocAvailable(doc ? doc.available !== false : true);
    setDocBio(doc?.bio || '');
    setDocCreatePortal(doc ? Boolean(doc.linkedUserId) : true);
    setDocPhone(doc?.loginPhone || '');
    setDocUsername(doc?.loginUsername || '');
    setDocPassword('');
    setDocPortalActive(doc ? doc.portalAccountActive !== false : true);
    setShowDoctorForm(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityInfo?.linkedFacilityId) {
      setErrorMsg('لا توجد منشأة طبية مرتبطة لهذا الحساب بعد.');
      return;
    }
    setBusyId('doctor-form');
    setErrorMsg('');
    try {
      const url = editingDoctorId
        ? `/api/healthcare/facilities/${entityInfo.linkedFacilityId}/doctors/${editingDoctorId}`
        : `/api/healthcare/facilities/${entityInfo.linkedFacilityId}/doctors`;
      const method = editingDoctorId ? 'PATCH' : 'POST';

      const payload: Record<string, unknown> = {
        name: docName.trim(),
        title: docTitle.trim() || 'أخصائي',
        specialty: docSpecialty.trim() || 'طب عام',
        consultationFeeYer: Math.max(0, Number(docFeeYer || 0)),
        remoteConsultationEnabled: docRemoteEnabled,
        remoteConsultationFeeYer:
          docRemoteEnabled && docRemoteFeeYer !== '' ? Math.max(0, Number(docRemoteFeeYer)) : null,
        available: docAvailable,
        bio: docBio.trim(),
        createPortalAccount: docCreatePortal,
      };
      if (docCreatePortal) {
        if (docPhone.trim()) payload.portalPhone = docPhone.trim();
        if (docUsername.trim()) payload.portalUsername = docUsername.trim();
        if (docPassword.trim()) payload.portalPassword = docPassword.trim();
        payload.portalAccountActive = docPortalActive;
      }

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ بيانات الطبيب.');
        return;
      }
      setShowDoctorForm(false);
      setEditingDoctorId(null);
      setSuccessMsg(editingDoctorId ? 'تم تحديث بيانات الطبيب وحساب دخوله.' : 'تمت إضافة الطبيب للكادر بنجاح.');
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDoctorPortalActive = async (doc: DoctorRosterItem) => {
    if (!entityInfo?.linkedFacilityId) return;
    setBusyId(doc.id);
    setErrorMsg('');
    try {
      const nextActive = !(doc.portalAccountActive !== false);
      const res = await fetch(
        `/api/healthcare/facilities/${entityInfo.linkedFacilityId}/doctors/${doc.id}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ portalAccountActive: nextActive }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تغيير حالة دخول الطبيب.');
        return;
      }
      setSuccessMsg(nextActive ? `تم تفعيل بوابة د. ${doc.name}.` : `تم إيقاف دخول د. ${doc.name}.`);
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDoctor = async (doc: DoctorRosterItem) => {
    if (!entityInfo?.linkedFacilityId) return;
    setBusyId(doc.id);
    setErrorMsg('');
    try {
      const res = await fetch(
        `/api/healthcare/facilities/${entityInfo.linkedFacilityId}/doctors/${doc.id}`,
        {
          method: 'DELETE',
          credentials: 'include',
          headers: getAuthBearerHeaders(),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف الطبيب من الكادر.');
        return;
      }
      setSuccessMsg(`تمت إزالة ${doc.title} ${doc.name} وإيقاف حسابه.`);
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const resetStaffForm = (sub?: MedicalSubAccountSummary) => {
    setEditingStaffId(sub ? sub.id : null);
    setStaffName(sub?.name || '');
    setStaffTitleLabel(sub?.titleLabel || presets[0]?.label || 'موظف تابع للمنشأة');
    setStaffPhone(sub?.phone || '');
    setStaffUsername(sub?.username || '');
    setStaffPassword('');
    setStaffActive(sub ? sub.accountStatus === 'active' : true);
    if (!sub && presets[0]) {
      setStaffPresetKey(presets[0].key);
    }
    setShowStaffForm(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('staff-form');
    setErrorMsg('');
    try {
      const url = editingStaffId
        ? `/api/admin/medical/subaccounts/${editingStaffId}`
        : `/api/admin/medical/accounts/${entityUserId}/staff`;
      const method = editingStaffId ? 'PATCH' : 'POST';

      const payload: Record<string, unknown> = {
        name: staffName.trim(),
        titleLabel: staffTitleLabel.trim(),
        phone: staffPhone.trim(),
        username: staffUsername.trim(),
        presetKey: staffPresetKey || undefined,
      };
      if (editingStaffId) {
        payload.accountStatus = staffActive ? 'active' : 'suspended';
        if (staffPassword.trim()) payload.password = staffPassword.trim();
      } else {
        payload.password = staffPassword;
        payload.active = staffActive;
      }

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ الحساب الفرعي.');
        return;
      }
      setShowStaffForm(false);
      setEditingStaffId(null);
      setSuccessMsg(editingStaffId ? 'تم تحديث بيانات الحساب الفرعي.' : 'تم إنشاء حساب الموظف الفرعي بنجاح.');
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStaffActive = async (sub: MedicalSubAccountSummary) => {
    setBusyId(sub.id);
    setErrorMsg('');
    try {
      const nextStatus = sub.accountStatus === 'active' ? 'suspended' : 'active';
      const res = await fetch(`/api/admin/medical/subaccounts/${sub.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث حالة الحساب الفرعي.');
        return;
      }
      setSuccessMsg(
        nextStatus === 'active' ? `تم تفعيل حساب ${sub.name}.` : `تم إيقاف حساب ${sub.name}.`
      );
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStaff = async (sub: MedicalSubAccountSummary) => {
    setBusyId(sub.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/medical/subaccounts/${sub.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف الحساب الفرعي.');
        return;
      }
      setSuccessMsg(`تم حذف الحساب الفرعي «${sub.name}».`);
      await loadData();
      onChanged();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex justify-end overflow-hidden"
    >
      <div className="bg-[#F7F6F2] w-full max-w-3xl h-full shadow-2xl border-r border-[#E2DFD7] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619] truncate">
                الحسابات الفرعية — {entityInfo?.medicalEntityName || '...'}
              </h3>
              <p className="text-[11px] text-[#6B7280] truncate">
                {entityInfo ? MEDICAL_ROLE_LABELS[entityInfo.role] : ''}
                {entityInfo?.linkedFacilityName ? ` · منشأة: ${entityInfo.linkedFacilityName}` : ''}
                {entityInfo?.linkedStoreName ? ` · متجر: ${entityInfo.linkedStoreName}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] hover:bg-[#ECE9E0] flex items-center justify-center text-[#121619] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
          {successMsg && (
            <div className="p-3 rounded-xl bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-[#6B7280]">
              جاري تحميل الأطباء والحسابات الفرعية...
            </div>
          ) : (
            <>
              {/* DOCTORS SECTION (Hospital / Clinic only) */}
              {isCareProvider && (
                <section className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EDE6] pb-3">
                    <div className="flex items-center gap-2">
                      <Stethoscope className="w-4 h-4 text-[#0E7C5B]" />
                      <h4 className="text-sm font-extrabold text-[#121619]">
                        الأطباء وحسابات بوابة الطبيب ({doctors.length})
                      </h4>
                    </div>
                    {entityInfo?.linkedFacilityId && (
                      <button
                        type="button"
                        onClick={() => resetDoctorForm()}
                        className="min-h-[36px] px-3 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة طبيب وحساب</span>
                      </button>
                    )}
                  </div>

                  {!entityInfo?.linkedFacilityId ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                      لا يوجد ملف منشأة مرتبط بعد في دليل المنشآت. يمكنك إضافتها من تبويب «المنشآت الطبية» وربطها بهذا الحساب.
                    </div>
                  ) : (
                    <>
                      {showDoctorForm && (
                        <form
                          onSubmit={handleSaveDoctor}
                          className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#121619]">
                              {editingDoctorId ? 'تعديل بيانات الطبيب وحساب الدخول' : 'إضافة طبيب جديد للمنشأة'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowDoctorForm(false)}
                              className="text-[#6B7280] hover:text-[#121619] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block font-bold mb-1">اللقب</label>
                              <select
                                value={docTitle}
                                onChange={(e) => setDocTitle(e.target.value)}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                              >
                                {DOCTOR_TITLES.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold mb-1">اسم الطبيب *</label>
                              <input
                                type="text"
                                required
                                value={docName}
                                onChange={(e) => setDocName(e.target.value)}
                                placeholder="محمد علي ..."
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-bold mb-1">التخصص *</label>
                              <input
                                type="text"
                                required
                                value={docSpecialty}
                                onChange={(e) => setDocSpecialty(e.target.value)}
                                placeholder="باطنية، عظام..."
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-bold mb-1">الكشفية الحضورية (ر.ي)</label>
                              <input
                                type="number"
                                min={0}
                                value={docFeeYer}
                                onChange={(e) => setDocFeeYer(e.target.value)}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white font-mono-num"
                              />
                            </div>
                            <div className="flex items-end pb-1">
                              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                                <input
                                  type="checkbox"
                                  checked={docRemoteEnabled}
                                  onChange={(e) => setDocRemoteEnabled(e.target.checked)}
                                  className="w-4 h-4 accent-[#0E7C5B]"
                                />
                                <span>استشارات عن بُعد</span>
                              </label>
                            </div>
                            {docRemoteEnabled && (
                              <div>
                                <label className="block font-bold mb-1">رسوم الاستشارة عن بُعد</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={docRemoteFeeYer}
                                  onChange={(e) => setDocRemoteFeeYer(e.target.value)}
                                  placeholder="اختياري"
                                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white font-mono-num"
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-4 pt-1">
                            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                              <input
                                type="checkbox"
                                checked={docAvailable}
                                onChange={(e) => setDocAvailable(e.target.checked)}
                                className="w-4 h-4 accent-[#0E7C5B]"
                              />
                              <span>متاح لاستقبال الحجوزات</span>
                            </label>
                            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#0B6449]">
                              <input
                                type="checkbox"
                                checked={docCreatePortal}
                                onChange={(e) => setDocCreatePortal(e.target.checked)}
                                className="w-4 h-4 accent-[#0E7C5B]"
                              />
                              <span>تفعيل حساب دخول لبوابة الطبيب</span>
                            </label>
                          </div>

                          {docCreatePortal && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-2.5 rounded-lg bg-white border border-[#E2DFD7]">
                              <div>
                                <label className="block font-bold mb-1">جوال دخول الطبيب *</label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  required={docCreatePortal && !editingDoctorId}
                                  value={docPhone}
                                  onChange={(e) => setDocPhone(e.target.value)}
                                  placeholder="77XXXXXXX"
                                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D1CEC5] font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block font-bold mb-1">اسم المستخدم (إنجليزي)</label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={docUsername}
                                  onChange={(e) => setDocUsername(e.target.value)}
                                  placeholder="dr_ahmed"
                                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D1CEC5] font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block font-bold mb-1">
                                  {editingDoctorId ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}
                                </label>
                                <input
                                  type="password"
                                  dir="ltr"
                                  required={docCreatePortal && !editingDoctorId}
                                  value={docPassword}
                                  onChange={(e) => setDocPassword(e.target.value)}
                                  placeholder="8 أحرف + رقم"
                                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#D1CEC5]"
                                />
                              </div>
                              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold sm:col-span-3">
                                <input
                                  type="checkbox"
                                  checked={docPortalActive}
                                  onChange={(e) => setDocPortalActive(e.target.checked)}
                                  className="w-4 h-4 accent-[#0E7C5B]"
                                />
                                <span>حساب بوابة الطبيب نشط (يسمح بتسجيل الدخول)</span>
                              </label>
                            </div>
                          )}

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={busyId === 'doctor-form'}
                              className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold cursor-pointer disabled:opacity-60"
                            >
                              {busyId === 'doctor-form' ? 'جاري الحفظ...' : 'حفظ بيانات الطبيب'}
                            </button>
                          </div>
                        </form>
                      )}

                      {doctors.length === 0 ? (
                        <div className="p-4 rounded-xl bg-[#F7F6F2] text-center text-[#6B7280]">
                          لا يوجد أطباء مضافون لهذه المنشأة حتى الآن.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {doctors.map((doc) => {
                            const isBusy = busyId === doc.id;
                            const hasAccount = Boolean(doc.linkedUserId);
                            const portalOn = doc.portalAccountActive !== false;
                            return (
                              <div
                                key={doc.id}
                                className="p-3 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-[#121619]">
                                      {doc.title} {doc.name}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2DFD7] text-[11px] font-semibold">
                                      {doc.specialty}
                                    </span>
                                    {hasAccount ? (
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                          portalOn
                                            ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                                            : 'bg-red-50 text-red-700 border border-red-200'
                                        }`}
                                      >
                                        {portalOn ? 'بوابة الطبيب نشطة' : 'الدخول موقوف'}
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-semibold">
                                        بدون حساب دخول
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#4B5563] flex flex-wrap gap-x-3 gap-y-0.5">
                                    <span>الكشفية: {formatYER(doc.consultationFeeYer ?? 0)}</span>
                                    {doc.remoteConsultationEnabled && (
                                      <span className="text-[#0B6449] font-semibold">
                                        استشارة عن بُعد ({formatYER(doc.remoteConsultationFeeYer ?? doc.consultationFeeYer ?? 0)})
                                      </span>
                                    )}
                                    {doc.loginPhone && (
                                      <span className="font-mono-num">جوال: {doc.loginPhone}</span>
                                    )}
                                    {doc.loginUsername && (
                                      <span className="font-mono-num">@{doc.loginUsername}</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => resetDoctorForm(doc)}
                                    className="min-h-[34px] px-2.5 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#ECE9E0] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>تعديل</span>
                                  </button>
                                  {hasAccount && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleToggleDoctorPortalActive(doc)}
                                      className={`min-h-[34px] px-2.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                        portalOn
                                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                                          : 'border-[#0E7C5B]/30 bg-[#0E7C5B]/10 text-[#0B6449]'
                                      }`}
                                    >
                                      {portalOn ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                                      <span>{portalOn ? 'إيقاف الدخول' : 'تفعيل'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteDoctor(doc)}
                                    aria-label={`حذف ${doc.name}`}
                                    className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* STAFF SUB-ACCOUNTS SECTION (All Medical Entities) */}
              {Boolean(entityUserId) && (
                <section className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EDE6] pb-3">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#0E7C5B]" />
                    <h4 className="text-sm font-extrabold text-[#121619]">
                      حسابات الموظفين الفرعية ({staffSubAccounts.length})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => resetStaffForm()}
                    className="min-h-[36px] px-3 rounded-xl bg-[#121619] hover:bg-[#272D33] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>إضافة موظف فرعي</span>
                  </button>
                </div>

                {showStaffForm && (
                  <form
                    onSubmit={handleSaveStaff}
                    className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#121619]">
                        {editingStaffId ? 'تعديل حساب الموظف الفرعي' : 'إنشاء حساب موظف فرعي مقيد بصلاحيات المنشأة'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowStaffForm(false)}
                        className="text-[#6B7280] hover:text-[#121619] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold mb-1">الدور الوظيفي (صلاحيات محددة)</label>
                        <select
                          value={staffPresetKey}
                          onChange={(e) => {
                            const key = e.target.value;
                            setStaffPresetKey(key);
                            const matched = presets.find((p) => p.key === key);
                            if (matched) setStaffTitleLabel(matched.label);
                          }}
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white font-semibold"
                        >
                          {presets.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1">المسمى الظاهر للموظف *</label>
                        <input
                          type="text"
                          required
                          value={staffTitleLabel}
                          onChange={(e) => setStaffTitleLabel(e.target.value)}
                          placeholder="مثال: موظف استقبال العيادات"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">اسم الموظف الكامل *</label>
                        <input
                          type="text"
                          required
                          value={staffName}
                          onChange={(e) => setStaffName(e.target.value)}
                          placeholder="الاسم الثلاثي"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">رقم الجوال *</label>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={staffPhone}
                          onChange={(e) => setStaffPhone(e.target.value)}
                          placeholder="77XXXXXXX"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">اسم المستخدم (اختياري)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={staffUsername}
                          onChange={(e) => setStaffUsername(e.target.value)}
                          placeholder="staff_alamal"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">
                          {editingStaffId ? 'تغيير كلمة المرور (اختياري)' : 'كلمة المرور *'}
                        </label>
                        <input
                          type="password"
                          dir="ltr"
                          required={!editingStaffId}
                          value={staffPassword}
                          onChange={(e) => setStaffPassword(e.target.value)}
                          placeholder="8 أحرف + رقم"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="checkbox"
                          checked={staffActive}
                          onChange={(e) => setStaffActive(e.target.checked)}
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>الحساب نشط</span>
                      </label>
                      <button
                        type="submit"
                        disabled={busyId === 'staff-form'}
                        className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {busyId === 'staff-form' ? 'جاري الحفظ...' : 'حفظ الموظف الفرعي'}
                      </button>
                    </div>
                  </form>
                )}

                {staffSubAccounts.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#F7F6F2] text-center text-[#6B7280]">
                    لا توجد حسابات موظفين فرعية مسجلة تحت هذا الحساب حالياً.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {staffSubAccounts.map((sub) => {
                      const isBusy = busyId === sub.id;
                      const isActive = sub.accountStatus === 'active';
                      return (
                        <div
                          key={sub.id}
                          className="p-3 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#121619]">{sub.name}</span>
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2DFD7] text-[11px] font-semibold">
                                {sub.titleLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                  isActive
                                    ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                }`}
                              >
                                {isActive ? 'نشط' : 'موقوف'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#4B5563] flex flex-wrap gap-x-3 gap-y-0.5">
                              <span className="font-mono-num">جوال: {sub.phone}</span>
                              {sub.username && <span className="font-mono-num">@{sub.username}</span>}
                              <span>الصلاحيات: {sub.permissions.length}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => resetStaffForm(sub)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#ECE9E0] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStaffActive(sub)}
                              className={`min-h-[34px] px-2.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                isActive
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-[#0E7C5B]/30 bg-[#0E7C5B]/10 text-[#0B6449]'
                              }`}
                            >
                              {isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                              <span>{isActive ? 'إيقاف' : 'تفعيل'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteStaff(sub)}
                              aria-label={`حذف ${sub.name}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

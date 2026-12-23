import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Save, X } from 'lucide-react';
import { YEMEN_GOVERNORATES } from '../../data/yemenLocations';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  MEDICAL_ROLES,
  MEDICAL_ROLE_LABELS,
  MEDICAL_SUBSCRIPTION_STATUS_LABELS,
  type MedicalEntityRole,
  type MedicalSubscriptionStatus,
} from '../../utils/medicalSubscriptionEngine';

export interface AdminMedicalEntityEditable {
  id: string;
  name: string;
  username?: string;
  phone: string;
  email?: string;
  role: MedicalEntityRole;
  governorate: string;
  district: string;
  savedAddress?: string;
  accountStatus: string;
  medicalEntityName: string;
  medicalEntityPhone?: string;
  medicalSpecialties?: string;
  medicalWorkingHours?: string;
  medicalHasEmergency24h?: boolean;
  medicalCommercialRegisterNumber?: string;
  medicalTaxNumber?: string;
  medicalLicenseNumber: string;
  medicalDirectorName: string;
  medicalLicenseExpiry: string;
  medicalSubscriptionStatus: MedicalSubscriptionStatus;
  medicalVerificationNote: string;
}

interface AdminMedicalEntityModalProps {
  open: boolean;
  editingEntity: AdminMedicalEntityEditable | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const AdminMedicalEntityModal: React.FC<AdminMedicalEntityModalProps> = ({
  open,
  editingEntity,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(editingEntity);
  const [role, setRole] = useState<MedicalEntityRole>('hospital');
  const [name, setName] = useState('');
  const [medicalEntityName, setMedicalEntityName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [governorate, setGovernorate] = useState('أمانة العاصمة');
  const [district, setDistrict] = useState('السبعين');
  const [savedAddress, setSavedAddress] = useState('');
  const [medicalEntityPhone, setMedicalEntityPhone] = useState('');
  const [medicalLicenseNumber, setMedicalLicenseNumber] = useState('');
  const [medicalCommercialRegisterNumber, setMedicalCommercialRegisterNumber] = useState('');
  const [medicalTaxNumber, setMedicalTaxNumber] = useState('');
  const [medicalDirectorName, setMedicalDirectorName] = useState('');
  const [medicalLicenseExpiry, setMedicalLicenseExpiry] = useState('');
  const [medicalSpecialties, setMedicalSpecialties] = useState('');
  const [medicalWorkingHours, setMedicalWorkingHours] = useState('يومياً 8:00 ص - 10:00 م');
  const [medicalHasEmergency24h, setMedicalHasEmergency24h] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);
  const [accountStatus, setAccountStatus] = useState<'active' | 'pending_approval' | 'suspended'>('active');
  const [medicalSubscriptionStatus, setMedicalSubscriptionStatus] =
    useState<MedicalSubscriptionStatus>('approved');
  const [medicalVerificationNote, setMedicalVerificationNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingEntity) {
      setRole(editingEntity.role);
      setName(editingEntity.name || '');
      setMedicalEntityName(editingEntity.medicalEntityName || editingEntity.name || '');
      setPhone(editingEntity.phone || '');
      setUsername(editingEntity.username || '');
      setPassword('');
      setEmail(editingEntity.email || '');
      setGovernorate(editingEntity.governorate || 'أمانة العاصمة');
      setDistrict(editingEntity.district || 'السبعين');
      setSavedAddress(editingEntity.savedAddress || '');
      setMedicalEntityPhone(editingEntity.medicalEntityPhone || '');
      setMedicalLicenseNumber(editingEntity.medicalLicenseNumber || '');
      setMedicalCommercialRegisterNumber(editingEntity.medicalCommercialRegisterNumber || '');
      setMedicalTaxNumber(editingEntity.medicalTaxNumber || '');
      setMedicalDirectorName(editingEntity.medicalDirectorName || '');
      setMedicalLicenseExpiry(editingEntity.medicalLicenseExpiry || '');
      setMedicalSpecialties(editingEntity.medicalSpecialties || '');
      setMedicalWorkingHours(editingEntity.medicalWorkingHours || 'يومياً 8:00 ص - 10:00 م');
      setMedicalHasEmergency24h(Boolean(editingEntity.medicalHasEmergency24h));
      setAccountStatus(
        editingEntity.accountStatus === 'suspended' || editingEntity.accountStatus === 'pending_approval'
          ? editingEntity.accountStatus
          : 'active'
      );
      setMedicalSubscriptionStatus(editingEntity.medicalSubscriptionStatus || 'approved');
      setMedicalVerificationNote(editingEntity.medicalVerificationNote || '');
    } else {
      setRole('hospital');
      setName('');
      setMedicalEntityName('');
      setPhone('');
      setUsername('');
      setPassword('');
      setEmail('');
      setGovernorate('أمانة العاصمة');
      setDistrict('السبعين');
      setSavedAddress('');
      setMedicalEntityPhone('');
      setMedicalLicenseNumber('');
      setMedicalCommercialRegisterNumber('');
      setMedicalTaxNumber('');
      setMedicalDirectorName('');
      setMedicalLicenseExpiry('');
      setMedicalSpecialties('');
      setMedicalWorkingHours('يومياً 8:00 ص - 10:00 م');
      setMedicalHasEmergency24h(false);
      setAutoApprove(true);
      setAccountStatus('active');
      setMedicalSubscriptionStatus('approved');
      setMedicalVerificationNote('');
    }
  }, [open, editingEntity]);

  const availableDistricts = useMemo(() => {
    const gov = YEMEN_GOVERNORATES.find((g) => g.name === governorate);
    return gov?.districts || ['المركز'];
  }, [governorate]);

  useEffect(() => {
    if (availableDistricts.length > 0 && !availableDistricts.includes(district)) {
      setDistrict(availableDistricts[0]);
    }
  }, [availableDistricts, district]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const url = isEdit
        ? `/api/admin/medical/accounts/${editingEntity!.id}`
        : '/api/admin/medical/accounts';
      const method = isEdit ? 'PATCH' : 'POST';

      const payload: Record<string, unknown> = {
        name: name.trim(),
        medicalEntityName: medicalEntityName.trim() || name.trim(),
        phone: phone.trim(),
        username: username.trim(),
        email: email.trim(),
        governorate,
        district,
        savedAddress: savedAddress.trim(),
        medicalEntityPhone: medicalEntityPhone.trim(),
        medicalLicenseNumber: medicalLicenseNumber.trim(),
        medicalCommercialRegisterNumber: medicalCommercialRegisterNumber.trim(),
        medicalTaxNumber: medicalTaxNumber.trim(),
        medicalDirectorName: medicalDirectorName.trim(),
        medicalLicenseExpiry: medicalLicenseExpiry.trim(),
        medicalSpecialties: medicalSpecialties.trim(),
        medicalWorkingHours: medicalWorkingHours.trim(),
        medicalHasEmergency24h,
        medicalVerificationNote: medicalVerificationNote.trim(),
      };

      if (!isEdit) {
        payload.role = role;
        payload.password = password;
        payload.autoApprove = autoApprove;
      } else {
        if (password.trim()) payload.password = password;
        payload.accountStatus = accountStatus;
        payload.medicalSubscriptionStatus = medicalSubscriptionStatus;
      }

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || 'تعذر حفظ بيانات الحساب الطبي.');
        return;
      }
      onSaved(
        isEdit
          ? `تم تحديث بيانات حساب «${medicalEntityName.trim() || name.trim()}» ومزامنة ملفه.`
          : `تم إنشاء حساب «${medicalEntityName.trim() || name.trim()}» بنجاح.`
      );
      onClose();
    } catch {
      setError('تعذر الاتصال بالخادم لحفظ الحساب.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2DFD7] bg-[#F7F6F2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619]">
                {isEdit
                  ? `تعديل حساب ${MEDICAL_ROLE_LABELS[role]}`
                  : 'إضافة حساب قطاع طبي جديد'}
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                {isEdit
                  ? 'تحديث بيانات الدخول والترخيص والموقع ومزامنتها تلقائياً مع المنشأة أو المتجر.'
                  : 'إنشاء حساب مستشفى أو عيادة أو صيدلية أو تاجر جملة مع ربطه التلقائي بالدليل أو السوق.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl border border-[#E2DFD7] bg-white hover:bg-[#ECE9E0] flex items-center justify-center text-[#121619] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">
              {error}
            </div>
          )}

          {/* Account Role & Names */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">نوع الحساب الطبي *</label>
              {isEdit ? (
                <div className="min-h-[40px] px-3 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] flex items-center font-bold text-[#0B6449]">
                  {MEDICAL_ROLE_LABELS[role]}
                </div>
              ) : (
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as MedicalEntityRole)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-semibold"
                >
                  {MEDICAL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {MEDICAL_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">الاسم الرسمي للمنشأة *</label>
              <input
                type="text"
                required
                value={medicalEntityName}
                onChange={(e) => setMedicalEntityName(e.target.value)}
                placeholder="مثال: مستشفى الأمل التخصصي"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">اسم المالك / المفوّض *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="الاسم الثلاثي لصاحب الحساب"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
          </div>

          {/* Login Credentials */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7]">
            <div>
              <label className="block font-bold text-[#121619] mb-1">رقم جوال الدخول *</label>
              <input
                type="text"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="77XXXXXXX"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">اسم المستخدم (اختياري)</label>
              <input
                type="text"
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alamal_hosp"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">
                {isEdit ? 'تغيير كلمة المرور (اختياري)' : 'كلمة المرور *'}
              </label>
              <input
                type="password"
                required={!isEdit}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isEdit ? 'اتركه فارغاً للإبقاء على الحالية' : '8 أحرف + رقم'}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="info@hospital.ye"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              />
            </div>
          </div>

          {/* Location */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">المحافظة *</label>
              <select
                value={governorate}
                onChange={(e) => setGovernorate(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {YEMEN_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">المديرية *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {availableDistricts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">العنوان التفصيلي</label>
              <input
                type="text"
                value={savedAddress}
                onChange={(e) => setSavedAddress(e.target.value)}
                placeholder="شارع الزبيري — جوار ..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
          </div>

          {/* License & Director Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">رقم الترخيص الصحي</label>
              <input
                type="text"
                value={medicalLicenseNumber}
                onChange={(e) => setMedicalLicenseNumber(e.target.value)}
                placeholder="MOH-2026-..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">المدير الطبي / الصيدلي المسؤول</label>
              <input
                type="text"
                value={medicalDirectorName}
                onChange={(e) => setMedicalDirectorName(e.target.value)}
                placeholder="د. ..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">انتهاء الترخيص</label>
              <input
                type="date"
                value={medicalLicenseExpiry}
                onChange={(e) => setMedicalLicenseExpiry(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">السجل التجاري</label>
              <input
                type="text"
                value={medicalCommercialRegisterNumber}
                onChange={(e) => setMedicalCommercialRegisterNumber(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">الرقم الضريبي</label>
              <input
                type="text"
                value={medicalTaxNumber}
                onChange={(e) => setMedicalTaxNumber(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">هاتف الاستقبال / المنشأة</label>
              <input
                type="text"
                dir="ltr"
                value={medicalEntityPhone}
                onChange={(e) => setMedicalEntityPhone(e.target.value)}
                placeholder="01XXXXXXX / 77XXXXXXX"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
          </div>

          {/* Specialties & Working Hours */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">التخصصات / الأنشطة (افصل بفاصلة)</label>
              <input
                type="text"
                value={medicalSpecialties}
                onChange={(e) => setMedicalSpecialties(e.target.value)}
                placeholder="مثال: باطنية، قلبية، أطفال، طوارئ"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">ساعات الدوام</label>
              <input
                type="text"
                value={medicalWorkingHours}
                onChange={(e) => setMedicalWorkingHours(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#121619]">
              <input
                type="checkbox"
                checked={medicalHasEmergency24h}
                onChange={(e) => setMedicalHasEmergency24h(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>خدمة / طوارئ 24 ساعة</span>
            </label>

            {!isEdit && (
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#0B6449]">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>اعتماد وتفعيل الحساب والمنشأة/المتجر فوراً</span>
              </label>
            )}
          </div>

          {isEdit && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7]">
              <div>
                <label className="block font-bold text-[#121619] mb-1">حالة الحساب</label>
                <select
                  value={accountStatus}
                  onChange={(e) =>
                    setAccountStatus(e.target.value as 'active' | 'pending_approval' | 'suspended')
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-semibold"
                >
                  <option value="active">نشط</option>
                  <option value="pending_approval">بانتظار التفعيل</option>
                  <option value="suspended">موقوف / معلّق</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#121619] mb-1">حالة الاشتراك الطبي</label>
                <select
                  value={medicalSubscriptionStatus}
                  onChange={(e) =>
                    setMedicalSubscriptionStatus(e.target.value as MedicalSubscriptionStatus)
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-semibold"
                >
                  {(['pending_docs', 'under_review', 'approved', 'rejected'] as MedicalSubscriptionStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {MEDICAL_SUBSCRIPTION_STATUS_LABELS[st]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#121619] mb-1">ملاحظة إدارية / اعتماد</label>
                <input
                  type="text"
                  value={medicalVerificationNote}
                  onChange={(e) => setMedicalVerificationNote(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-xs font-semibold text-[#374151] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'جاري الحفظ...' : isEdit ? 'حفظ التعديلات' : 'إنشاء الحساب'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

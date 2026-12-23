import React, { useEffect, useMemo, useState } from 'react';
import { Save, Stethoscope, X } from 'lucide-react';
import { YEMEN_GOVERNORATES } from '../../data/yemenLocations';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import type { HealthcareFacility, HealthcareFacilityType } from '../../utils/communityHubEngine';

interface OwnerOption {
  id: string;
  label: string;
}

interface AdminFacilityFormModalProps {
  open: boolean;
  editingFacility: HealthcareFacility | null;
  careOwners: OwnerOption[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const AdminFacilityFormModal: React.FC<AdminFacilityFormModalProps> = ({
  open,
  editingFacility,
  careOwners,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(editingFacility);
  const [name, setName] = useState('');
  const [facilityType, setFacilityType] = useState<HealthcareFacilityType>('hospital');
  const [ownerId, setOwnerId] = useState('');
  const [governorate, setGovernorate] = useState('أمانة العاصمة');
  const [district, setDistrict] = useState('السبعين');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [consultationFeeYer, setConsultationFeeYer] = useState('5000');
  const [remoteConsultationEnabled, setRemoteConsultationEnabled] = useState(false);
  const [remoteConsultationFeeYer, setRemoteConsultationFeeYer] = useState('');
  const [workingHours, setWorkingHours] = useState('يومياً 8:00 ص - 10:00 م');
  const [emergency24h, setEmergency24h] = useState(false);
  const [specialtiesText, setSpecialtiesText] = useState('');
  const [description, setDescription] = useState('');
  const [verified, setVerified] = useState(true);
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingFacility) {
      setName(editingFacility.name || '');
      setFacilityType(editingFacility.facilityType === 'clinic' ? 'clinic' : 'hospital');
      setOwnerId(editingFacility.ownerId || '');
      setGovernorate(editingFacility.governorate || 'أمانة العاصمة');
      setDistrict(editingFacility.district || 'السبعين');
      setAddress(editingFacility.address || '');
      setPhone(editingFacility.phone || '');
      setWhatsapp(editingFacility.whatsapp || '');
      setConsultationFeeYer(String(editingFacility.consultationFeeYer ?? 5000));
      setRemoteConsultationEnabled(Boolean(editingFacility.remoteConsultationEnabled));
      setRemoteConsultationFeeYer(
        editingFacility.remoteConsultationFeeYer !== undefined &&
          editingFacility.remoteConsultationFeeYer !== null
          ? String(editingFacility.remoteConsultationFeeYer)
          : ''
      );
      setWorkingHours(editingFacility.workingHours || 'يومياً 8:00 ص - 10:00 م');
      setEmergency24h(Boolean(editingFacility.emergency24h));
      setSpecialtiesText((editingFacility.specialties || []).join('، '));
      setDescription(editingFacility.description || '');
      setVerified(Boolean(editingFacility.verified));
      setActive(Boolean(editingFacility.active));
    } else {
      setName('');
      setFacilityType('hospital');
      setOwnerId('');
      setGovernorate('أمانة العاصمة');
      setDistrict('السبعين');
      setAddress('');
      setPhone('');
      setWhatsapp('');
      setConsultationFeeYer('5000');
      setRemoteConsultationEnabled(false);
      setRemoteConsultationFeeYer('');
      setWorkingHours('يومياً 8:00 ص - 10:00 م');
      setEmergency24h(false);
      setSpecialtiesText('طب عام، باطنية');
      setDescription('');
      setVerified(true);
      setActive(true);
    }
  }, [open, editingFacility]);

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
      const specialties = specialtiesText
        .split(/[,،\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const payload: Record<string, unknown> = {
        name: name.trim(),
        facilityType,
        governorate,
        district,
        address: address.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim(),
        consultationFeeYer: Math.max(0, Number(consultationFeeYer || 0)),
        remoteConsultationEnabled,
        remoteConsultationFeeYer:
          remoteConsultationEnabled && remoteConsultationFeeYer !== ''
            ? Math.max(0, Number(remoteConsultationFeeYer))
            : null,
        workingHours: workingHours.trim(),
        emergency24h,
        specialties,
        description: description.trim() || `${name.trim()} — خدمات طبية معتمدة.`,
        verified,
        active,
        ...(ownerId.trim() ? { ownerId: ownerId.trim() } : {}),
      };

      const url = isEdit
        ? `/api/healthcare/facilities/${editingFacility!.id}`
        : '/api/healthcare/facilities';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || 'تعذر حفظ بيانات المنشأة الطبية.');
        return;
      }

      onSaved(
        isEdit
          ? `تم تحديث بيانات المنشأة «${name.trim()}» بنجاح.`
          : `تمت إضافة المنشأة «${name.trim()}» إلى الدليل الطبي.`
      );
      onClose();
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2DFD7] bg-[#F7F6F2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619]">
                {isEdit ? 'تعديل بيانات المنشأة الطبية' : 'إضافة مستشفى أو عيادة للدليل العام'}
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                المنشآت الطبية تشمل المستشفيات والعيادات والمراكز العلاجية المخصصة للحجز والمعاينة.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl border border-[#E2DFD7] bg-white hover:bg-[#ECE9E0] flex items-center justify-center cursor-pointer"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-[#121619] mb-1">اسم المستشفى / العيادة *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: مستشفى الثورة العام / مركز الرعاية التخصصي"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">تصنيف المنشأة *</label>
              <select
                value={facilityType}
                onChange={(e) => setFacilityType(e.target.value as HealthcareFacilityType)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-semibold"
              >
                <option value="hospital">مستشفى</option>
                <option value="clinic">عيادة / مركز طبي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">ربط بحساب المالك</label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                <option value="">إدارة المنصة (بدون ربط مخصص)</option>
                {careOwners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">العنوان *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="الشارع والحي"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">رقم التواصل *</label>
              <input
                type="text"
                dir="ltr"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="77XXXXXXX"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">واتساب الحجز</label>
              <input
                type="text"
                dir="ltr"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="77XXXXXXX"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7]">
            <div>
              <label className="block font-bold text-[#121619] mb-1">رسوم الكشفية الافتراضية (ر.ي)</label>
              <input
                type="number"
                min={0}
                value={consultationFeeYer}
                onChange={(e) => setConsultationFeeYer(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={remoteConsultationEnabled}
                  onChange={(e) => setRemoteConsultationEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>تفعيل الاستشارات عن بُعد</span>
              </label>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">رسوم الاستشارة عن بُعد</label>
              <input
                type="number"
                min={0}
                disabled={!remoteConsultationEnabled}
                value={remoteConsultationFeeYer}
                onChange={(e) => setRemoteConsultationFeeYer(e.target.value)}
                placeholder="اختياري"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num disabled:opacity-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">التخصصات الطبية (افصل بفاصلة) *</label>
              <input
                type="text"
                required
                value={specialtiesText}
                onChange={(e) => setSpecialtiesText(e.target.value)}
                placeholder="طب عام، باطنية، أطفال"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">ساعات الدوام</label>
              <input
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#121619] mb-1">نبذة وصفية عن المنشأة</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="وصف موجز للعيادات والأقسام والتجهيزات الطبية..."
              className="w-full p-3 rounded-xl border border-[#D1CEC5]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={emergency24h}
                onChange={(e) => setEmergency24h(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>طوارئ 24 ساعة</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#0B6449]">
              <input
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>منشأة موثّقة</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>نشطة وظاهرة في الدليل</span>
            </label>
          </div>

          <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] font-semibold text-[#374151] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'جاري الحفظ...' : isEdit ? 'حفظ التعديلات' : 'إضافة المنشأة'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

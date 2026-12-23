import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Save, X } from 'lucide-react';
import { YEMEN_GOVERNORATES } from '../../data/yemenLocations';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  JOB_APPROVAL_STATUS_LABELS,
  JOB_CATEGORY_LABELS,
  JOB_STATUS_LABELS,
  JOB_WORK_TYPE_LABELS,
  type JobApprovalStatus,
  type JobCategory,
  type JobListing,
  type JobStatus,
  type JobWorkType,
} from '../../utils/communityHubEngine';

interface AdminJobFormModalProps {
  open: boolean;
  editingJob: JobListing | null;
  suggestedCompanyNames: string[];
  defaultDurationDays: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const JOB_CATEGORIES: JobCategory[] = [
  'medical',
  'tech',
  'sales',
  'accounting',
  'engineering',
  'delivery',
  'admin',
  'education',
  'hospitality',
  'crafts',
];

const JOB_WORK_TYPES: JobWorkType[] = [
  'full_time',
  'part_time',
  'remote',
  'contract',
  'internship',
];

export const AdminJobFormModal: React.FC<AdminJobFormModalProps> = ({
  open,
  editingJob,
  suggestedCompanyNames,
  defaultDurationDays,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(editingJob);
  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [category, setCategory] = useState<JobCategory>('medical');
  const [workType, setWorkType] = useState<JobWorkType>('full_time');
  const [governorate, setGovernorate] = useState('أمانة العاصمة');
  const [district, setDistrict] = useState('السبعين');
  const [salaryMinYer, setSalaryMinYer] = useState('');
  const [salaryMaxYer, setSalaryMaxYer] = useState('');
  const [salaryNegotiable, setSalaryNegotiable] = useState(false);
  const [description, setDescription] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [experienceRequired, setExperienceRequired] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [deadline, setDeadline] = useState('');
  const [durationDays, setDurationDays] = useState(String(defaultDurationDays || 30));
  const [featured, setFeatured] = useState(false);
  const [verified, setVerified] = useState(true);
  const [approvalStatus, setApprovalStatus] = useState<JobApprovalStatus>('approved');
  const [status, setStatus] = useState<JobStatus>('open');
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingJob) {
      setTitle(editingJob.title || '');
      setCompanyName(editingJob.companyName || '');
      setCategory(editingJob.category || 'medical');
      setWorkType(editingJob.workType || 'full_time');
      setGovernorate(editingJob.governorate || 'أمانة العاصمة');
      setDistrict(editingJob.district || 'السبعين');
      setSalaryMinYer(editingJob.salaryMinYer ? String(editingJob.salaryMinYer) : '');
      setSalaryMaxYer(editingJob.salaryMaxYer ? String(editingJob.salaryMaxYer) : '');
      setSalaryNegotiable(Boolean(editingJob.salaryNegotiable));
      setDescription(editingJob.description || '');
      setRequirementsText((editingJob.requirements || []).join('\n'));
      setExperienceRequired(editingJob.experienceRequired || '');
      setEducationLevel(editingJob.educationLevel || '');
      setContactPhone(editingJob.contactPhone || '');
      setContactEmail(editingJob.contactEmail || '');
      setDeadline((editingJob.deadline || '').slice(0, 10));
      setDurationDays(String(editingJob.durationDays || defaultDurationDays || 30));
      setFeatured(Boolean(editingJob.featured));
      setVerified(Boolean(editingJob.verified));
      setApprovalStatus(editingJob.approvalStatus || 'approved');
      setStatus(editingJob.status || 'open');
      setAdminNote(editingJob.adminNote || '');
    } else {
      setTitle('');
      setCompanyName('');
      setCategory('medical');
      setWorkType('full_time');
      setGovernorate('أمانة العاصمة');
      setDistrict('السبعين');
      setSalaryMinYer('');
      setSalaryMaxYer('');
      setSalaryNegotiable(true);
      setDescription('');
      setRequirementsText('');
      setExperienceRequired('');
      setEducationLevel('');
      setContactPhone('');
      setContactEmail('');
      setDeadline('');
      setDurationDays(String(defaultDurationDays || 30));
      setFeatured(false);
      setVerified(true);
      setApprovalStatus('approved');
      setStatus('open');
      setAdminNote('');
    }
  }, [open, editingJob, defaultDurationDays]);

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
      const requirements = requirementsText
        .split(/[\n,،]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const payload: Record<string, unknown> = {
        title: title.trim(),
        companyName: companyName.trim(),
        category,
        workType,
        governorate,
        district: district.trim(),
        salaryMinYer: salaryMinYer ? Number(salaryMinYer) : null,
        salaryMaxYer: salaryMaxYer ? Number(salaryMaxYer) : null,
        salaryNegotiable,
        description: description.trim(),
        requirements,
        experienceRequired: experienceRequired.trim(),
        educationLevel: educationLevel.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        durationDays: Math.max(1, Number(durationDays || 30)),
        featured,
        verified,
        approvalStatus,
        status,
        adminNote: adminNote.trim(),
      };
      if (/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())) {
        payload.deadline = deadline.trim();
      }

      const url = isEdit ? `/api/jobs/${editingJob!.id}` : '/api/jobs';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || 'تعذر حفظ إعلان الوظيفة.');
        return;
      }

      onSaved(
        isEdit
          ? `تم تحديث إعلان الوظيفة «${title.trim()}» بنجاح.`
          : `تم نشر إعلان الوظيفة «${title.trim()}» بنجاح.`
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
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619]">
                {isEdit ? 'تعديل إعلان الوظيفة' : 'نشر إعلان وظيفة جديد من الإدارة'}
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                تحكم كامل في المسمى، الجهة، الرواتب، المتطلبات، التمييز، ومدة الظهور.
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">المسمى الوظيفي *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: طبيب مقيم طوارئ / صيدلي مناوب"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">اسم الجهة المعلنة *</label>
              <input
                type="text"
                required
                list="admin-job-companies"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="اسم المستشفى أو الشركة"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5]"
              />
              <datalist id="admin-job-companies">
                {suggestedCompanyNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">المجال</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as JobCategory)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {JOB_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {JOB_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">نوع الدوام</label>
              <select
                value={workType}
                onChange={(e) => setWorkType(e.target.value as JobWorkType)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {JOB_WORK_TYPES.map((w) => (
                  <option key={w} value={w}>
                    {JOB_WORK_TYPE_LABELS[w]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">المحافظة</label>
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
              <label className="block font-bold text-[#121619] mb-1">المديرية</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7]">
            <div>
              <label className="block font-bold text-[#121619] mb-1">الحد الأدنى للراتب (ر.ي)</label>
              <input
                type="number"
                min={0}
                value={salaryMinYer}
                onChange={(e) => setSalaryMinYer(e.target.value)}
                placeholder="اختياري"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">الحد الأعلى للراتب (ر.ي)</label>
              <input
                type="number"
                min={0}
                value={salaryMaxYer}
                onChange={(e) => setSalaryMaxYer(e.target.value)}
                placeholder="اختياري"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white font-mono-num"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={salaryNegotiable}
                  onChange={(e) => setSalaryNegotiable(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>الراتب قابل للتفاوض</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#121619] mb-1">الوصف الوظيفي والمهام *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="تفاصيل الوظيفة، ساعات العمل، المسؤوليات والمزايا..."
              className="w-full p-3 rounded-xl border border-[#D1CEC5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">الشروط والمتطلبات (سطر لكل شرط)</label>
              <textarea
                rows={2}
                value={requirementsText}
                onChange={(e) => setRequirementsText(e.target.value)}
                placeholder="بكالوريوس في التخصص&#10;ترخيص مزاولة ساري"
                className="w-full p-2.5 rounded-xl border border-[#D1CEC5]"
              />
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block font-bold text-[#121619] mb-1">هاتف التواصل</label>
                <input
                  type="text"
                  dir="ltr"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-[#121619] mb-1">بريد التقديم (اختياري)</label>
                <input
                  type="email"
                  dir="ltr"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="hr@hospital.ye"
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[#D1CEC5]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-[#121619] mb-1">المدة (أيام)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">تاريخ الانتهاء</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">الموافقة</label>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as JobApprovalStatus)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {(['approved', 'pending_review', 'rejected'] as JobApprovalStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {JOB_APPROVAL_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#121619] mb-1">حالة الإعلان</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as JobStatus)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white"
              >
                {(['open', 'paused', 'closed'] as JobStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {JOB_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#92400E]">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#D97706]"
              />
              <span>إعلان مميز (يظهر في الأعلى)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#0B6449]">
              <input
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>موثّق من الإدارة</span>
            </label>
          </div>

          {isEdit && (
            <div>
              <label className="block font-bold text-[#121619] mb-1">ملاحظة إدارية (تظهر للمعلن عند التحديث)</label>
              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-[#D1CEC5]"
              />
            </div>
          )}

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
              <span>{submitting ? 'جاري الحفظ...' : isEdit ? 'حفظ التعديلات' : 'نشر الوظيفة'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

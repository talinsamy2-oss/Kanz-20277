import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  MessageSquare,
  Paperclip,
  Send,
  Video,
  X,
} from 'lucide-react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  buildAppointmentWhatsAppUrl,
  type AppointmentAttachment,
  type AppointmentMessage,
  type HealthcareAppointment,
} from '../../utils/communityHubEngine';
import { uploadHealthcareAttachment } from './healthcareAttachmentUpload';

interface AppointmentChatDrawerProps {
  appointment: HealthcareAppointment;
  viewerRole: 'patient' | 'doctor' | 'facility';
  contactPhone?: string;
  onUpdatedAppointment: (updated: HealthcareAppointment) => void;
  onOpenVideoCall?: () => void;
}

const CLINIC_TEMPLATES = [
  'مرحباً، يرجى الحضور قبل الموعد بـ 15 دقيقة لتأكيد تسجيلك في الاستقبال.',
  'يرجى الحضور صائماً لمدة 8-10 ساعات قبل الفحص (يُسمح بشرب الماء).',
  'تم تنظيم موعدك وتحديد الطبيب المختص — نتمنى لك دوام الصحة.',
  'النتائج / التقرير الطبي جاهز، يمكنك الحضور للاستلام أو التواصل معنا.',
];

const DOCTOR_TEMPLATES = [
  'مرحباً، اطلعت على ملفك ومرفقاتك الطبية. يمكنك الانضمام لاتصال الفيديو المباشر الآن.',
  'يرجى إرسال صورة واضحة لنتائج التحاليل المخبرية أو الأشعة السابقة إن وجدت.',
  'تم اعتماد الخطة العلاجية والوصفة الطبية في ملخص الاستشارة — أتمنى لك الشفاء العاجل.',
];

const PATIENT_TEMPLATES = [
  'السلام عليكم، أؤكد حضوري في الموعد المحدد.',
  'أرفقت صورة الفحوصات والتقرير الطبي السابق للمراجعة دكتور.',
  'أنا جاهز للدخول إلى مكالمة الفيديو المباشرة مع الطبيب.',
];

function formatMsgTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const AppointmentChatDrawer: React.FC<AppointmentChatDrawerProps> = ({
  appointment,
  viewerRole,
  contactPhone,
  onUpdatedAppointment,
  onOpenVideoCall,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<AppointmentAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const messages: AppointmentMessage[] = Array.isArray(appointment.messages)
    ? appointment.messages
    : [];

  const targetPhone =
    contactPhone || (viewerRole !== 'patient' ? appointment.patientPhone : '');
  const waSummary =
    viewerRole !== 'patient'
      ? `مرحباً ${appointment.patientName}، بخصوص موعدك رقم ${appointment.bookingCode} في ${appointment.facilityName} بتاريخ ${appointment.appointmentDate}${appointment.scheduledTime ? ` الساعة ${appointment.scheduledTime}` : ''}`
      : `مرحباً ${appointment.facilityName}، أستفسر عن حجزي رقم ${appointment.bookingCode} بتاريخ ${appointment.appointmentDate}`;
  const waUrl = targetPhone ? buildAppointmentWhatsAppUrl(targetPhone, waSummary) : '';

  useEffect(() => {
    let disposed = false;
    const refreshMessages = async () => {
      try {
        const res = await fetch(
          `/api/healthcare/appointments/${encodeURIComponent(appointment.id)}/messages`,
          {
            credentials: 'include',
            headers: getAuthBearerHeaders(),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!disposed && res.ok && Array.isArray(data.messages)) {
          onUpdatedAppointment({ ...appointment, messages: data.messages });
        }
      } catch {
        // Keep the existing conversation visible during a transient network glitch.
      }
    };

    const timer = window.setInterval(refreshMessages, 5000);
    void refreshMessages();
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [appointment.id, onUpdatedAppointment]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingFile(true);
    setError('');
    const res = await uploadHealthcareAttachment(file);
    setUploadingFile(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPendingAttachments((prev) => [...prev, res.attachment].slice(0, 6));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if ((trimmed.length < 2 && pendingAttachments.length === 0) || sending || uploadingFile) {
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await fetch(
        `/api/healthcare/appointments/${encodeURIComponent(appointment.id)}/messages`,
        {
          method: 'POST',
          credentials: 'include',
          headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            body: trimmed,
            ...(pendingAttachments.length > 0 ? { attachments: pendingAttachments } : {}),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'تعذر إرسال الرسالة.');
        return;
      }
      if (data?.appointment) {
        onUpdatedAppointment(data.appointment);
      } else if (Array.isArray(data?.messages)) {
        onUpdatedAppointment({ ...appointment, messages: data.messages });
      }
      setText('');
      setPendingAttachments([]);
    } catch {
      setError('تعذر الاتصال بالخادم أثناء إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const templates =
    viewerRole === 'doctor'
      ? DOCTOR_TEMPLATES
      : viewerRole === 'facility'
        ? CLINIC_TEMPLATES
        : PATIENT_TEMPLATES;

  return (
    <div
      dir="rtl"
      className="mt-2 rounded-xl border border-[#D1CEC5] bg-white p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE9] pb-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#121619]">
          <MessageSquare className="w-3.5 h-3.5 text-[#0E7C5B]" />
          <span>
            {viewerRole !== 'patient'
              ? `مراسلة المريض: ${appointment.patientName}`
              : `مراسلة ${appointment.doctorName || appointment.facilityName}`}
          </span>
          <span className="text-[11px] font-normal text-[#6B7280] font-mono-num">
            ({messages.length})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenVideoCall && appointment.status !== 'cancelled' && (
            <button
              type="button"
              onClick={onOpenVideoCall}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-[11px] font-bold cursor-pointer"
            >
              <Video className="w-3 h-3" />
              <span>اتصال فيديو مباشر</span>
            </button>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold"
            >
              <ExternalLink className="w-3 h-3" />
              <span>واتساب مباشر</span>
            </a>
          )}
        </div>
      </div>

      {messages.length === 0 ? (
        <div className="rounded-lg bg-[#FAF9F6] border border-dashed border-[#E2DFD7] p-3 text-center text-[11px] text-[#6B7280]">
          لا توجد رسائل بعد. يمكنك كتابة رسالة أو إرفاق صور الأشعة والتحاليل والملفات الطبية.
        </div>
      ) : (
        <div className="max-h-60 overflow-y-auto space-y-2 px-0.5">
          {messages.map((msg) => {
            const isMine =
              (viewerRole === 'doctor' && msg.senderRole === 'doctor') ||
              (viewerRole === 'facility' && msg.senderRole === 'facility') ||
              (viewerRole === 'patient' && msg.senderRole === 'patient');
            const msgAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    isMine
                      ? 'bg-[#0E7C5B] text-white'
                      : 'bg-[#F3F4F6] text-[#121619] border border-[#E5E7EB]'
                  }`}
                >
                  <div
                    className={`text-[10px] font-bold mb-0.5 ${
                      isMine ? 'text-emerald-100' : 'text-[#4B5563]'
                    }`}
                  >
                    {msg.senderName}
                    {msg.createdAt ? ` · ${formatMsgTime(msg.createdAt)}` : ''}
                  </div>
                  <div>{msg.body}</div>

                  {msgAttachments.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {msgAttachments.map((att) =>
                        att.kind === 'image' ? (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => setPreviewImageUrl(att.url)}
                            className={`rounded-lg overflow-hidden border text-right cursor-pointer ${
                              isMine
                                ? 'border-emerald-300/40 bg-emerald-950/20'
                                : 'border-[#D1CEC5] bg-white'
                            }`}
                          >
                            <img
                              src={att.url}
                              alt={att.name}
                              className="w-full h-24 object-cover"
                            />
                            <div
                              className={`px-2 py-1 text-[10px] truncate font-semibold ${
                                isMine ? 'text-emerald-50' : 'text-[#374151]'
                              }`}
                            >
                              {att.name}
                            </div>
                          </button>
                        ) : (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 text-[11px] font-bold ${
                              isMine
                                ? 'border-emerald-300/40 bg-emerald-950/20 text-white'
                                : 'border-[#D1CEC5] bg-white text-[#121619]'
                            }`}
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate">{att.name}</span>
                          </a>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pending Upload Chips */}
      {pendingAttachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7]">
          {pendingAttachments.map((att) => (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-[#D1CEC5] text-[11px] font-semibold text-[#121619]"
            >
              {att.kind === 'image' ? (
                <img src={att.url} alt="" className="w-5 h-5 rounded object-cover" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-rose-600" />
              )}
              <span className="max-w-[140px] truncate">{att.name}</span>
              <button
                type="button"
                onClick={() =>
                  setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                }
                className="text-[#6B7280] hover:text-rose-600 cursor-pointer"
                aria-label="إزالة المرفق"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Quick templates */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {templates.map((tpl) => (
          <button
            key={tpl}
            type="button"
            onClick={() => setText(tpl)}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#FAF9F6] hover:bg-[#ECFDF5] border border-[#E2DFD7] text-[11px] text-[#374151] cursor-pointer transition-colors"
          >
            {tpl.length > 42 ? `${tpl.slice(0, 42)}...` : tpl}
          </button>
        ))}
      </div>

      {error && (
        <div className="text-[11px] text-rose-700 font-semibold">{error}</div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileChange}
          className="hidden"
          aria-label="إرفاق ملف أو صورة طبية"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingFile || sending}
          title="إرفاق صورة أو ملف PDF"
          aria-label="إرفاق ملف أو صورة"
          className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 text-[#374151] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Paperclip className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            uploadingFile ? 'جاري رفع المرفق الطبي...' : 'اكتب رسالتك أو أرفق فحوصات/صور...'
          }
          className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] focus:bg-white text-xs text-[#121619]"
        />
        <button
          type="submit"
          disabled={
            sending ||
            uploadingFile ||
            (text.trim().length < 2 && pendingAttachments.length === 0)
          }
          className="min-h-[40px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? 'إرسال...' : 'إرسال'}</span>
        </button>
      </form>

      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-3 -left-3 w-9 h-9 rounded-full bg-white text-slate-900 shadow flex items-center justify-center cursor-pointer"
              aria-label="إغلاق المعاينة"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewImageUrl}
              alt="مرفق طبي"
              className="max-w-full max-h-[85vh] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

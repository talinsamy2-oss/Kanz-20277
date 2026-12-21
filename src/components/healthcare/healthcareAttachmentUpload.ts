import { getAuthBearerHeaders } from '../../services/localAppStorage';
import type { AppointmentAttachment } from '../../utils/communityHubEngine';

const ALLOWED_CLIENT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الملف المحدد.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadHealthcareAttachment(
  file: File
): Promise<{ ok: true; attachment: AppointmentAttachment } | { ok: false; error: string }> {
  const mime = (file.type || '').toLowerCase();
  const isPdfByExt = !mime && file.name.toLowerCase().endsWith('.pdf');
  const effectiveMime = isPdfByExt ? 'application/pdf' : mime === 'image/jpg' ? 'image/jpeg' : mime;

  if (!ALLOWED_CLIENT_MIMES.has(effectiveMime)) {
    return {
      ok: false,
      error: 'نوع الملف غير مدعوم — يرجى رفع صورة (JPG, PNG, WebP) أو ملف تقرير PDF فقط.',
    };
  }

  const maxBytes = effectiveMime === 'application/pdf' ? 6 * 1024 * 1024 : 4 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    return {
      ok: false,
      error:
        effectiveMime === 'application/pdf'
          ? 'حجم ملف PDF يتجاوز الحد الأقصى (6 ميجابايت).'
          : 'حجم الصورة يتجاوز الحد الأقصى (4 ميجابايت).',
    };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const dataUrl =
      effectiveMime === 'application/pdf' && rawDataUrl.startsWith('data:application/octet-stream;')
        ? rawDataUrl.replace('data:application/octet-stream;', 'data:application/pdf;')
        : rawDataUrl;

    const res = await fetch('/api/healthcare/attachments/upload', {
      method: 'POST',
      credentials: 'include',
      headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        fileName: file.name,
        mimeType: effectiveMime,
        dataUrl,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.attachment) {
      return { ok: false, error: data?.error || 'تعذر رفع المرفق الطبي.' };
    }
    return { ok: true, attachment: data.attachment as AppointmentAttachment };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم أثناء رفع الملف.' };
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', quality);
      resolve(compressed || rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function isValidImagePayload(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 3_500_000) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/src/') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://')
  );
}

export async function readVideoToDataUrl(
  file: File,
  maxBytes = 12 * 1024 * 1024
): Promise<string> {
  const allowedTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
  if (!file.type.startsWith('video/') || (allowedTypes.length > 0 && !allowedTypes.includes(file.type) && !file.type.startsWith('video/'))) {
    throw new Error('يرجى اختيار ملف فيديو صالح (MP4 / WebM / OGG).');
  }
  if (file.size > maxBytes) {
    throw new Error(
      `حجم ملف الفيديو كبير جداً (الحد الأقصى ${Math.round(maxBytes / (1024 * 1024))} ميجابايت). يمكنك أيضاً لصق رابط الفيديو الخارجي مباشرة.`
    );
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الفيديو.'));
    reader.readAsDataURL(file);
  });
}

export function isValidVideoPayload(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 18_000_000) return false;
  if (trimmed.startsWith('data:video/')) {
    return /^data:video\/(mp4|webm|ogg|quicktime|x-m4v);base64,/i.test(trimmed);
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export {
  extractSocialVideoEmbedUrl,
  isSupportedSocialVideoUrl,
  parseSocialVideoUrl,
  type ParsedSocialVideo,
  type SocialVideoPlatform,
} from './mediaSearchHelpers';

export function extractYouTubeEmbedUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v');
        return v ? `https://www.youtube.com/embed/${encodeURIComponent(v)}` : null;
      }
      if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
        const id = u.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

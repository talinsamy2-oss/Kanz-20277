import type { PlatformSectionId, UserRole } from '../types/platform';

export type DevNoteCategory =
  | 'bug'
  | 'feature'
  | 'ui_ux'
  | 'performance'
  | 'security'
  | 'ai_live'
  | 'general';

export type DevNotePriority = 'low' | 'medium' | 'high' | 'critical';

export type DevNoteStatus = 'open' | 'in_progress' | 'done' | 'archived';

export type DevNoteSource = 'live_voice' | 'admin_panel' | 'app_widget';

export interface DevNote {
  id: string;
  title: string;
  content: string;
  category: DevNoteCategory;
  priority: DevNotePriority;
  status: DevNoteStatus;
  section?: PlatformSectionId;
  adminTab?: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  source: DevNoteSource;
  createdAt: string;
  updatedAt: string;
}

export interface DevNoteCreateInput {
  title?: string;
  content: string;
  category?: DevNoteCategory;
  priority?: DevNotePriority;
  section?: PlatformSectionId;
  adminTab?: string;
  source?: DevNoteSource;
}

export interface DevNoteUpdateInput {
  title?: string;
  content?: string;
  category?: DevNoteCategory;
  priority?: DevNotePriority;
  status?: DevNoteStatus;
  section?: PlatformSectionId;
  adminTab?: string;
}

export interface DevNotesSummary {
  total: number;
  open: number;
  inProgress: number;
  done: number;
  archived: number;
  highOrCriticalOpen: number;
}

export const DEV_NOTE_CATEGORY_LABELS: Record<DevNoteCategory, string> = {
  bug: 'عطل / خلل',
  feature: 'ميزة جديدة',
  ui_ux: 'واجهة وتجربة مستخدم',
  performance: 'أداء وسرعة',
  security: 'أمان وصلاحيات',
  ai_live: 'كنز لايف والذكاء',
  general: 'ملاحظة عامة',
};

export const DEV_NOTE_PRIORITY_LABELS: Record<DevNotePriority, string> = {
  critical: 'حرجة',
  high: 'عالية',
  medium: 'متوسطة',
  low: 'منخفضة',
};

export const DEV_NOTE_STATUS_LABELS: Record<DevNoteStatus, string> = {
  open: 'مفتوحة',
  in_progress: 'قيد التنفيذ',
  done: 'مكتملة',
  archived: 'مؤرشفة',
};

export const DEV_NOTE_SOURCE_LABELS: Record<DevNoteSource, string> = {
  live_voice: 'كنز لايف',
  admin_panel: 'لوحة التحكم',
  app_widget: 'واجهات التطبيق',
};

const VALID_CATEGORIES = new Set<DevNoteCategory>([
  'bug',
  'feature',
  'ui_ux',
  'performance',
  'security',
  'ai_live',
  'general',
]);

const VALID_PRIORITIES = new Set<DevNotePriority>(['low', 'medium', 'high', 'critical']);
const VALID_STATUSES = new Set<DevNoteStatus>(['open', 'in_progress', 'done', 'archived']);
const VALID_SOURCES = new Set<DevNoteSource>(['live_voice', 'admin_panel', 'app_widget']);

const VALID_SECTIONS = new Set<PlatformSectionId>([
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'healthcare',
  'jobs',
  'tracking',
  'driver',
  'merchant',
  'business',
  'craftsman',
  'medical',
  'admin',
]);

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function inferDevNoteCategory(text: string): DevNoteCategory {
  const t = text.toLowerCase();
  if (/عطل|خلل|خطا|خطأ|مشكلة|لا يعمل|ما يشتغل|bug|crash|error|تعليق|ينهار/.test(t)) {
    return 'bug';
  }
  if (/امان|أمان|صلاحية|صلاحيات|اختراق|تشفير|ثغرة|security|auth|rbac|كلمة مرور/.test(t)) {
    return 'security';
  }
  if (/بطء|بطيء|سرعة|اداء|أداء|تحميل|ثقيل|lag|slow|performance|تاخير|تأخير/.test(t)) {
    return 'performance';
  }
  if (/كنز لايف|المساعد|الصوت|ذكاء|سيادي|لهجة|ai|live|voice|tts/.test(t)) {
    return 'ai_live';
  }
  if (/تصميم|واجهة|الوان|ألوان|خط|زر|شاشة|موبايل|هاتف|عرض|rtl|ui|ux|layout|ايقونة|أيقونة/.test(t)) {
    return 'ui_ux';
  }
  if (/اضافة|إضافة|ميزة|اقترح|نطور|تطوير|جديد|فكرة|feature|تحسين|دعم/.test(t)) {
    return 'feature';
  }
  return 'general';
}

export function inferDevNotePriority(text: string): DevNotePriority {
  const t = text.toLowerCase();
  if (/حرج|طارئ|عاجل جدا|فوري|ايقاف|توقف كامل|critical|urgent|اختراق|ثغرة خطيرة/.test(t)) {
    return 'critical';
  }
  if (/عاجل|مهم جدا|مهمة|اولوية عالية|أولوية عالية|ضروري|high|خسارة|دفع/.test(t)) {
    return 'high';
  }
  if (/بسيط|لاحقا|لاحظت|اقتراح بسيط|منخفض|ثانوي|low|minor/.test(t)) {
    return 'low';
  }
  return 'medium';
}

export function sanitizeDevNoteCreateInput(
  raw: unknown
): { valid: true; data: DevNoteCreateInput } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'بيانات الملاحظة غير صالحة.' };
  }
  const obj = raw as Record<string, unknown>;
  const content = cleanText(obj.content, 1200);
  if (content.length < 4) {
    return { valid: false, error: 'يرجى كتابة نص ملاحظة التطوير (4 أحرف على الأقل).' };
  }
  const rawTitle = cleanText(obj.title, 110);
  const title =
    rawTitle.length >= 2
      ? rawTitle
      : content.length > 56
        ? `${content.slice(0, 56).trim()}…`
        : content;

  const categoryCandidate = typeof obj.category === 'string' ? (obj.category as DevNoteCategory) : null;
  const category: DevNoteCategory =
    categoryCandidate && VALID_CATEGORIES.has(categoryCandidate)
      ? categoryCandidate
      : inferDevNoteCategory(`${title} ${content}`);

  const priorityCandidate = typeof obj.priority === 'string' ? (obj.priority as DevNotePriority) : null;
  const priority: DevNotePriority =
    priorityCandidate && VALID_PRIORITIES.has(priorityCandidate)
      ? priorityCandidate
      : inferDevNotePriority(`${title} ${content}`);

  const sourceCandidate = typeof obj.source === 'string' ? (obj.source as DevNoteSource) : null;
  const source: DevNoteSource =
    sourceCandidate && VALID_SOURCES.has(sourceCandidate) ? sourceCandidate : 'admin_panel';

  const sectionCandidate =
    typeof obj.section === 'string' ? (obj.section as PlatformSectionId) : undefined;
  const section =
    sectionCandidate && VALID_SECTIONS.has(sectionCandidate) ? sectionCandidate : undefined;

  const adminTab = cleanText(obj.adminTab, 40) || undefined;

  return {
    valid: true,
    data: {
      title,
      content,
      category,
      priority,
      source,
      section,
      adminTab,
    },
  };
}

export function sanitizeDevNoteUpdateInput(
  raw: unknown
): { valid: true; patch: DevNoteUpdateInput } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'بيانات التحديث غير صالحة.' };
  }
  const obj = raw as Record<string, unknown>;
  const patch: DevNoteUpdateInput = {};

  if ('title' in obj) {
    const t = cleanText(obj.title, 110);
    if (t.length >= 2) patch.title = t;
  }
  if ('content' in obj) {
    const c = cleanText(obj.content, 1200);
    if (c.length < 4) {
      return { valid: false, error: 'نص الملاحظة قصير جداً.' };
    }
    patch.content = c;
  }
  if (typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category as DevNoteCategory)) {
    patch.category = obj.category as DevNoteCategory;
  }
  if (typeof obj.priority === 'string' && VALID_PRIORITIES.has(obj.priority as DevNotePriority)) {
    patch.priority = obj.priority as DevNotePriority;
  }
  if (typeof obj.status === 'string' && VALID_STATUSES.has(obj.status as DevNoteStatus)) {
    patch.status = obj.status as DevNoteStatus;
  }
  if (typeof obj.section === 'string' && VALID_SECTIONS.has(obj.section as PlatformSectionId)) {
    patch.section = obj.section as PlatformSectionId;
  }
  if (typeof obj.adminTab === 'string') {
    const cleanedTab = cleanText(obj.adminTab, 40);
    patch.adminTab = cleanedTab || undefined;
  }

  if (Object.keys(patch).length === 0) {
    return { valid: false, error: 'لا توجد تغييرات صالحة للتحديث.' };
  }
  return { valid: true, patch };
}

export function extractDevNoteFromVoiceCommand(command: string): DevNoteCreateInput | null {
  const cleaned = cleanText(command, 1000);
  if (!cleaned) return null;
  const stripped = cleaned
    .replace(
      /^(?:لو\s+سمحت\s+)?(?:سجل|سجّل|أضف|اضف|اكتب|دوّن|دون|ارسل|أرسل|احفظ)\s+(?:لي\s+)?(?:ملاحظة\s+تطوير|ملاحظه\s+تطوير|ملاحظة\s+للتطوير|ملاحظه\s+للتطوير|ملاحظة|ملاحظه|فكرة\s+تطوير|بلاغ\s+تطوير|مهمة\s+تطوير|تذكرة\s+تطوير)(?:\s+جديدة|\s+عاجلة|\s+مهمة|\s+في\s+لوحة\s+التحكم|\s+بعنوان|\s*[:：-])?\s*/i,
      ''
    )
    .trim();

  const content = stripped.length >= 4 ? stripped : cleaned;
  return {
    content,
    title: content.length > 56 ? `${content.slice(0, 56).trim()}…` : content,
    category: inferDevNoteCategory(cleaned),
    priority: inferDevNotePriority(cleaned),
    source: 'live_voice',
  };
}

export function summarizeDevNotes(notes: DevNote[]): DevNotesSummary {
  let open = 0;
  let inProgress = 0;
  let done = 0;
  let archived = 0;
  let highOrCriticalOpen = 0;

  for (const n of notes) {
    if (n.status === 'open') open += 1;
    else if (n.status === 'in_progress') inProgress += 1;
    else if (n.status === 'done') done += 1;
    else if (n.status === 'archived') archived += 1;

    if (
      (n.status === 'open' || n.status === 'in_progress') &&
      (n.priority === 'high' || n.priority === 'critical')
    ) {
      highOrCriticalOpen += 1;
    }
  }

  return {
    total: notes.length,
    open,
    inProgress,
    done,
    archived,
    highOrCriticalOpen,
  };
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { readAiClientAuthHeaders } from '../../lib/ai/privateModelCore';
import {
  DEV_NOTE_CATEGORY_LABELS,
  DEV_NOTE_PRIORITY_LABELS,
  DEV_NOTE_SOURCE_LABELS,
  DEV_NOTE_STATUS_LABELS,
  type DevNote,
  type DevNoteCategory,
  type DevNotePriority,
  type DevNoteStatus,
  type DevNotesSummary,
} from '../../lib/devNotesCore';
import type { PlatformSectionId } from '../../types/platform';

interface DevNotesPanelProps {
  activeAdminTab?: string;
  onNavigateAdminTab?: (tabId: string) => void;
  onNavigateSection?: (section: PlatformSectionId) => void;
}

const EMPTY_SUMMARY: DevNotesSummary = {
  total: 0,
  open: 0,
  inProgress: 0,
  done: 0,
  archived: 0,
  highOrCriticalOpen: 0,
};

const PRIORITY_BADGE_CLASS: Record<DevNotePriority, string> = {
  critical: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
  high: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  medium: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
  low: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const STATUS_BADGE_CLASS: Record<DevNoteStatus, string> = {
  open: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  in_progress: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  done: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  archived: 'bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400',
};

export const DevNotesPanel: React.FC<DevNotesPanelProps> = ({
  onNavigateAdminTab,
  onNavigateSection,
}) => {
  const [notes, setNotes] = useState<DevNote[]>([]);
  const [summary, setSummary] = useState<DevNotesSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<DevNoteStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<DevNoteCategory | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<DevNotePriority | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create form
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<DevNoteCategory>('feature');
  const [priority, setPriority] = useState<DevNotePriority>('medium');
  const [targetTab, setTargetTab] = useState('');
  const [saving, setSaving] = useState(false);

  // Row state
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchNotes = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/dev-notes', {
        method: 'GET',
        credentials: 'include',
        signal,
        headers: readAiClientAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        notes?: DevNote[];
        summary?: DevNotesSummary;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر جلب ملاحظات التطوير.');
      }
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      setSummary(data.summary || EMPTY_SUMMARY);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : 'تعذر جلب ملاحظات التطوير.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchNotes(controller.signal);
    return () => controller.abort();
  }, [fetchNotes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && n.priority !== priorityFilter) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.authorName} ${n.adminTab || ''} ${n.section || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [notes, statusFilter, categoryFilter, priorityFilter, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (content.trim().length < 4) {
      setErrorMsg('يرجى كتابة تفاصيل ملاحظة التطوير (4 أحرف على الأقل).');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch('/api/dev-notes', {
        method: 'POST',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
        body: JSON.stringify({
          title: title.trim() || undefined,
          content: content.trim(),
          category,
          priority,
          section: targetTab ? 'admin' : undefined,
          adminTab: targetTab.trim() || undefined,
          source: 'admin_panel',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        notes?: DevNote[];
        summary?: DevNotesSummary;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حفظ ملاحظة التطوير.');
      }
      if (Array.isArray(data.notes)) setNotes(data.notes);
      if (data.summary) setSummary(data.summary);
      setTitle('');
      setContent('');
      setTargetTab('');
      setNotice('تم تسجيل ملاحظة التطوير بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ ملاحظة التطوير.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (noteId: string, nextStatus: DevNoteStatus) => {
    setUpdatingId(noteId);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/dev-notes/${encodeURIComponent(noteId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        notes?: DevNote[];
        summary?: DevNotesSummary;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحديث حالة الملاحظة.');
      }
      if (Array.isArray(data.notes)) setNotes(data.notes);
      if (data.summary) setSummary(data.summary);
      setNotice(`تم تحديث الحالة إلى «${DEV_NOTE_STATUS_LABELS[nextStatus]}».`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة الملاحظة.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    setUpdatingId(noteId);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/dev-notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as {
        notes?: DevNote[];
        summary?: DevNotesSummary;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حذف ملاحظة التطوير.');
      }
      if (Array.isArray(data.notes)) setNotes(data.notes);
      if (data.summary) setSummary(data.summary);
      setConfirmDeleteId(null);
      setNotice('تم حذف الملاحظة بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف ملاحظة التطوير.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5 pb-16" dir="rtl">
      {/* Header + KPI Strip */}
      <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#121619] dark:text-slate-100 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-[#0E7C5B] dark:text-emerald-400" />
              <span>سجل ملاحظات التطوير ومقترحات التحسين</span>
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
              يستقبل الملاحظات المسجلة صوتياً عبر «كنز لايف» أو مباشرة من واجهات لوحة التحكم لمتابعة التنفيذ والأولويات.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchNotes()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث السجل</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
            <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">مفتوحة</div>
            <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-0.5">
              {summary.open}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
            <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">قيد التنفيذ</div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {summary.inProgress}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
            <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">مكتملة</div>
            <div className="text-2xl font-black text-[#121619] dark:text-slate-100 tabular-nums mt-0.5">
              {summary.done}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
            <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">عالية / حرجة مفتوحة</div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {summary.highOrCriticalOpen}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Quick Create Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100">
          تسجيل ملاحظة تطوير جديدة
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان مختصر (اختياري)"
            className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
          />
          <select
            aria-label="تصنيف الملاحظة"
            value={category}
            onChange={(e) => setCategory(e.target.value as DevNoteCategory)}
            className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
          >
            {(Object.keys(DEV_NOTE_CATEGORY_LABELS) as DevNoteCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {DEV_NOTE_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
          <select
            aria-label="أولوية الملاحظة"
            value={priority}
            onChange={(e) => setPriority(e.target.value as DevNotePriority)}
            className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
          >
            {(Object.keys(DEV_NOTE_PRIORITY_LABELS) as DevNotePriority[]).map((p) => (
              <option key={p} value={p}>
                أولوية: {DEV_NOTE_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={targetTab}
            onChange={(e) => setTargetTab(e.target.value)}
            placeholder="تبويب الإدارة (مثال: finance)"
            className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="اكتب تفاصيل الملاحظة أو التحسين المطلوب..."
            className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            data-testid="dev-note-submit-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 self-end sm:self-stretch"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>حفظ الملاحظة</span>
          </button>
        </div>
      </form>

      {/* Filters & List */}
      <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[190px]">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في ملاحظات التطوير..."
              className="w-full min-h-[40px] pr-8 pl-3 py-1.5 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
            />
          </div>
          <select
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DevNoteStatus | 'all')}
            className="min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
          >
            <option value="all">كل الحالات</option>
            {(Object.keys(DEV_NOTE_STATUS_LABELS) as DevNoteStatus[]).map((st) => (
              <option key={st} value={st}>
                {DEV_NOTE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <select
            aria-label="تصفية حسب التصنيف"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as DevNoteCategory | 'all')}
            className="min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
          >
            <option value="all">كل التصنيفات</option>
            {(Object.keys(DEV_NOTE_CATEGORY_LABELS) as DevNoteCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {DEV_NOTE_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
          <select
            aria-label="تصفية حسب الأولوية"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as DevNotePriority | 'all')}
            className="min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
          >
            <option value="all">كل الأولويات</option>
            {(Object.keys(DEV_NOTE_PRIORITY_LABELS) as DevNotePriority[]).map((p) => (
              <option key={p} value={p}>
                {DEV_NOTE_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </div>

        {loading && notes.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6B7280] dark:text-slate-400">
            جارٍ تحميل ملاحظات التطوير...
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-[#D1CEC5] dark:border-slate-700 rounded-xl">
            <ClipboardList className="w-7 h-7 text-[#6B7280] dark:text-slate-500 mx-auto" />
            <p className="text-xs font-bold text-[#121619] dark:text-slate-200">
              لا توجد ملاحظات مطابقة حالياً.
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
              سجّل ملاحظة هنا أو قل في «كنز لايف»: «سجل ملاحظة تطوير...».
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                className="p-4 bg-[#FAF9F6] dark:bg-slate-950 flex flex-col lg:flex-row lg:items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className={`px-2 py-0.5 rounded ${STATUS_BADGE_CLASS[note.status]}`}>
                      {DEV_NOTE_STATUS_LABELS[note.status]}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${PRIORITY_BADGE_CLASS[note.priority]}`}>
                      {DEV_NOTE_PRIORITY_LABELS[note.priority]}
                    </span>
                    <span className="text-[#4B5563] dark:text-slate-300">
                      {DEV_NOTE_CATEGORY_LABELS[note.category]}
                    </span>
                    <span className="text-[#6B7280] dark:text-slate-400">
                      · {DEV_NOTE_SOURCE_LABELS[note.source] || note.source}
                    </span>
                    <span className="text-[#6B7280] dark:text-slate-400 tabular-nums">
                      · {new Date(note.createdAt).toLocaleDateString('ar-YE')}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-[#121619] dark:text-slate-100">
                    {note.title}
                  </div>
                  <p className="text-xs text-[#374151] dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {note.content}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280] dark:text-slate-400">
                    <span>بواسطة: {note.authorName} ({note.authorRole})</span>
                    {note.adminTab && onNavigateAdminTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateAdminTab(note.adminTab!)}
                        className="inline-flex items-center gap-1 font-bold text-[#0E7C5B] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <ArrowUpLeft className="w-3 h-3" />
                        <span>فتح تبويب: {note.adminTab}</span>
                      </button>
                    )}
                    {!note.adminTab && note.section && note.section !== 'admin' && onNavigateSection && (
                      <button
                        type="button"
                        onClick={() => onNavigateSection(note.section!)}
                        className="inline-flex items-center gap-1 font-bold text-[#0E7C5B] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <ArrowUpLeft className="w-3 h-3" />
                        <span>فتح قسم: {note.section}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`تغيير حالة ${note.title}`}
                    disabled={updatingId === note.id}
                    value={note.status}
                    onChange={(e) => void handleStatusChange(note.id, e.target.value as DevNoteStatus)}
                    className="min-h-[36px] px-2.5 py-1 text-[11px] font-bold rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#121619] dark:text-slate-100"
                  >
                    {(Object.keys(DEV_NOTE_STATUS_LABELS) as DevNoteStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {DEV_NOTE_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  {confirmDeleteId === note.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={updatingId === note.id}
                        onClick={() => void handleDelete(note.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer whitespace-nowrap"
                      >
                        تأكيد
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#374151] dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(note.id)}
                      className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label={`حذف ملاحظة ${note.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

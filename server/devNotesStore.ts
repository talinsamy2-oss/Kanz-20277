import fs from 'node:fs';
import path from 'node:path';
import type { UserRole } from '../src/types/platform';
import {
  sanitizeDevNoteCreateInput,
  sanitizeDevNoteUpdateInput,
  summarizeDevNotes,
  type DevNote,
  type DevNoteCategory,
  type DevNotePriority,
  type DevNoteStatus,
  type DevNotesSummary,
} from '../src/lib/devNotesCore';

const MAX_DEV_NOTES = 300;
const DEFAULT_DEV_NOTES_FILE = path.join(process.cwd(), 'data', 'dev-notes.json');

let customDevNotesFilePath: string | null = null;

function resolveStorePath(): string {
  return customDevNotesFilePath || DEFAULT_DEV_NOTES_FILE;
}

export function setDevNotesStorePathForTests(filePath: string | null): void {
  customDevNotesFilePath = filePath;
}

function readAllNotes(): DevNote[] {
  const filePath = resolveStorePath();
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n): n is DevNote =>
        Boolean(n && typeof n === 'object' && typeof (n as DevNote).id === 'string' && typeof (n as DevNote).content === 'string')
    );
  } catch {
    return [];
  }
}

function writeAllNotes(notes: DevNote[]): void {
  const filePath = resolveStorePath();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const trimmed = notes.slice(0, MAX_DEV_NOTES);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(trimmed, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function listDevNotes(filters?: {
  authorId?: string;
  status?: DevNoteStatus;
  category?: DevNoteCategory;
  priority?: DevNotePriority;
  search?: string;
}): DevNote[] {
  let notes = readAllNotes();
  if (filters?.authorId) {
    notes = notes.filter((n) => n.authorId === filters.authorId);
  }
  if (filters?.status) {
    notes = notes.filter((n) => n.status === filters.status);
  }
  if (filters?.category) {
    notes = notes.filter((n) => n.category === filters.category);
  }
  if (filters?.priority) {
    notes = notes.filter((n) => n.priority === filters.priority);
  }
  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      notes = notes.filter((n) =>
        `${n.title} ${n.content} ${n.authorName} ${n.adminTab || ''} ${n.section || ''}`
          .toLowerCase()
          .includes(q)
      );
    }
  }
  return notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getDevNotesSummary(authorId?: string): DevNotesSummary {
  const notes = authorId ? listDevNotes({ authorId }) : readAllNotes();
  return summarizeDevNotes(notes);
}

export function createDevNote(params: {
  input: unknown;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
}): { ok: true; note: DevNote; notes: DevNote[]; summary: DevNotesSummary } | { ok: false; error: string } {
  const check = sanitizeDevNoteCreateInput(params.input);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }
  const nowIso = new Date().toISOString();
  const note: DevNote = {
    id: `dn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: check.data.title || check.data.content.slice(0, 56),
    content: check.data.content,
    category: check.data.category || 'general',
    priority: check.data.priority || 'medium',
    status: 'open',
    section: check.data.section,
    adminTab: check.data.adminTab,
    authorId: params.authorId,
    authorName: params.authorName || 'مستخدم',
    authorRole: params.authorRole,
    source: check.data.source || 'admin_panel',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const existing = readAllNotes();
  const next = [note, ...existing].slice(0, MAX_DEV_NOTES);
  writeAllNotes(next);
  return {
    ok: true,
    note,
    notes: next,
    summary: summarizeDevNotes(next),
  };
}

export function updateDevNote(
  id: string,
  rawPatch: unknown
): { ok: true; note: DevNote; notes: DevNote[]; summary: DevNotesSummary } | { ok: false; status: number; error: string } {
  const check = sanitizeDevNoteUpdateInput(rawPatch);
  if (!check.valid) {
    return { ok: false, status: 400, error: check.error };
  }
  const notes = readAllNotes();
  const idx = notes.findIndex((n) => n.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'ملاحظة التطوير غير موجودة.' };
  }
  const updated: DevNote = {
    ...notes[idx],
    ...check.patch,
    updatedAt: new Date().toISOString(),
  };
  notes[idx] = updated;
  writeAllNotes(notes);
  return {
    ok: true,
    note: updated,
    notes,
    summary: summarizeDevNotes(notes),
  };
}

export function deleteDevNote(
  id: string
): { ok: true; notes: DevNote[]; summary: DevNotesSummary } | { ok: false; status: number; error: string } {
  const notes = readAllNotes();
  const next = notes.filter((n) => n.id !== id);
  if (next.length === notes.length) {
    return { ok: false, status: 404, error: 'ملاحظة التطوير غير موجودة.' };
  }
  writeAllNotes(next);
  return {
    ok: true,
    notes: next,
    summary: summarizeDevNotes(next),
  };
}

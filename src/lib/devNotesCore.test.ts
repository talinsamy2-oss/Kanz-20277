import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  extractDevNoteFromVoiceCommand,
  inferDevNoteCategory,
  inferDevNotePriority,
  sanitizeDevNoteCreateInput,
  sanitizeDevNoteUpdateInput,
  summarizeDevNotes,
} from './devNotesCore';
import {
  createDevNote,
  deleteDevNote,
  listDevNotes,
  setDevNotesStorePathForTests,
  updateDevNote,
} from '../../server/devNotesStore';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import { executeLiveAction } from '../../server/liveAiBridge';

test('devNotesCore infers category/priority, extracts voice notes, and summarizes cleanly', () => {
  assert.equal(inferDevNoteCategory('هناك خلل في زر الحفظ لا يعمل'), 'bug');
  assert.equal(inferDevNoteCategory('تحسين ألوان واجهة الجوال RTL'), 'ui_ux');
  assert.equal(inferDevNoteCategory('بطء تحميل المنتجات في المتجر'), 'performance');
  assert.equal(inferDevNoteCategory('ثغرة في صلاحيات الموظفين'), 'security');
  assert.equal(inferDevNoteCategory('تطوير صوت كنز لايف باللهجة الصنعانية'), 'ai_live');

  assert.equal(inferDevNotePriority('مشكلة حرجة توقف كامل'), 'critical');
  assert.equal(inferDevNotePriority('مهمة عاجلة للدفع'), 'high');
  assert.equal(inferDevNotePriority('اقتراح بسيط لاحقا'), 'low');
  assert.equal(inferDevNotePriority('تحسين ترتيب البطاقات'), 'medium');

  const voice = extractDevNoteFromVoiceCommand(
    'سجل ملاحظة تطوير عاجلة: إضافة فلتر المحافظة في صفحة الوظائف'
  );
  assert.ok(voice);
  assert.equal(voice.priority, 'high');
  assert.equal(voice.source, 'live_voice');
  assert.ok(voice.content.includes('فلتر المحافظة'));

  const bad = sanitizeDevNoteCreateInput({ content: 'ab' });
  assert.equal(bad.valid, false);
  const okPatch = sanitizeDevNoteUpdateInput({ status: 'in_progress', priority: 'high' });
  assert.equal(okPatch.valid, true);
});

test('devNotesStore persists atomically and RBAC gates Kanz Live admin actions & /api/dev-notes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-devnotes-'));
  setDevNotesStorePathForTests(path.join(tmpDir, 'dev-notes.json'));

  const { app, db, sessionManager, saveDb } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminNote#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustNote#2026');
  customer.mustResetPassword = false;

  const deps = {
    app,
    db,
    sessionManager,
    withDbLock: async <T,>(fn: () => Promise<T> | T) => fn(),
    saveDb,
    requireActiveActor: () => admin,
    checkRateLimit: () => true,
    appendAudit: () => {},
    sanitizeOrderForActor: (o: (typeof db.orders)[number]) => o,
    dispatchNotification: () => ({ id: 'n-test', userId: admin.id, title: '', body: '', category: 'system', read: false, createdAt: new Date().toISOString() }),
    getOrCreateCustomerTrustScore: (customer: (typeof db.users)[number]) => ({
      customerId: customer.id,
      phone: customer.phone,
      completedOrdersCount: 0,
      rejectedCodCount: 0,
      isCodBlocked: false,
      trustScore: 80,
      updatedAt: new Date().toISOString(),
    }),
  };

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Store CRUD
    const c1 = createDevNote({
      input: { content: 'تحسين أداء شاشة المنتجات على الشبكات الضعيفة', adminTab: 'catalog' },
      authorId: admin.id,
      authorName: admin.name,
      authorRole: 'admin',
    });
    assert.equal(c1.ok, true);
    if (!c1.ok) return;
    assert.equal(listDevNotes().length, 1);
    const upd = updateDevNote(c1.note.id, { status: 'in_progress' });
    assert.equal(upd.ok, true);
    assert.equal(summarizeDevNotes(listDevNotes()).inProgress, 1);

    // 2. Kanz Live RBAC: customer CANNOT open admin tab or get admin live overview
    const custAdminNav = await executeLiveAction(deps, customer, 'navigate_platform_section', {
      section: 'admin',
      adminTab: 'finance',
    });
    assert.equal(custAdminNav.ok, false);
    assert.equal(custAdminNav.statusCode, 403);

    const custAdminOverview = await executeLiveAction(deps, customer, 'get_admin_live_overview', {});
    assert.equal(custAdminOverview.ok, false);
    assert.equal(custAdminOverview.statusCode, 403);

    const custUpdateNote = await executeLiveAction(deps, customer, 'update_dev_note_status', {
      noteId: c1.note.id,
      status: 'done',
    });
    assert.equal(custUpdateNote.ok, false);
    assert.equal(custUpdateNote.statusCode, 403);

    // 3. Kanz Live RBAC: admin CAN navigate to exact admin tab, inspect live overview, record & update dev notes
    const adminNav = await executeLiveAction(deps, admin, 'navigate_platform_section', {
      section: 'admin',
      adminTab: 'ai_libraries',
    });
    assert.equal(adminNav.ok, true);
    assert.equal(adminNav.navigationTarget?.section, 'admin');
    assert.equal(adminNav.navigationTarget?.adminTab, 'ai_libraries');

    const adminOverview = await executeLiveAction(deps, admin, 'get_admin_live_overview', {});
    assert.equal(adminOverview.ok, true);
    assert.ok((adminOverview.browseItems || []).length >= 5);
    assert.ok(adminOverview.browseItems?.some((i) => i.adminTab === 'dev_notes'));

    const voiceNote = await executeLiveAction(deps, admin, 'interpret_and_prepare', {
      command: 'سجل ملاحظة تطوير: إضافة تصدير PDF لملاحظات التطوير',
      activeScreen: 'admin',
      activeAdminTab: 'dev_notes',
    });
    assert.equal(voiceNote.ok, true);
    assert.equal(voiceNote.browseItems?.[0]?.kind, 'dev_note');

    // 4. HTTP RBAC for /api/dev-notes
    const login = async (id: string, pw: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      const j = (await r.json()) as { token: string };
      assert.equal(r.status, 200);
      return j.token;
    };
    const adminToken = await login(admin.phone, 'AdminNote#2026');
    const custToken = await login(customer.phone, 'CustNote#2026');

    // Customer submits own note
    const custPost = await fetch(`${baseUrl}/api/dev-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ content: 'اقتراح زر مقارنة بين المتاجر القريبة', source: 'app_widget' }),
    });
    assert.equal(custPost.status, 201);
    const custPostJson = (await custPost.json()) as { note: { id: string } };

    // Customer GET sees only own note; Admin GET sees all
    const custList = (await (
      await fetch(`${baseUrl}/api/dev-notes`, { headers: { Authorization: `Bearer ${custToken}` } })
    ).json()) as { notes: Array<{ id: string }>; canManageAll: boolean };
    assert.equal(custList.canManageAll, false);
    assert.equal(custList.notes.length, 1);

    const adminList = (await (
      await fetch(`${baseUrl}/api/dev-notes`, { headers: { Authorization: `Bearer ${adminToken}` } })
    ).json()) as { notes: Array<{ id: string }>; canManageAll: boolean };
    assert.equal(adminList.canManageAll, true);
    assert.ok(adminList.notes.length >= 3);

    // Customer cannot PATCH/DELETE
    assert.equal(
      (
        await fetch(`${baseUrl}/api/dev-notes/${custPostJson.note.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
          body: JSON.stringify({ status: 'done' }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/dev-notes/${custPostJson.note.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${custToken}` },
        })
      ).status,
      403
    );

    // Admin updates and deletes
    assert.equal(
      (
        await fetch(`${baseUrl}/api/dev-notes/${custPostJson.note.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ status: 'done' }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/dev-notes/${custPostJson.note.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).status,
      200
    );

    assert.equal(deleteDevNote(c1.note.id).ok, true);
  } finally {
    setDevNotesStorePathForTests(null);
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});

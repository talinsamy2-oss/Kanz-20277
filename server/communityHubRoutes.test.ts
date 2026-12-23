import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createPlatformApp } from './app';
import {
  getSeedHealthcareFacilities,
  resolveConsultationFeeYer,
} from '../src/utils/communityHubEngine';

test('healthcare appointments require platform wallet payment and refund once on cancellation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-healthcare-payment-'));
  const { app, db, sessionManager } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'platform-db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });
  const customer = db.users.find((user) => user.role === 'customer');
  const facility = getSeedHealthcareFacilities().find(
    (item) => item.active && item.consultationFeeYer > 0
  );
  assert.ok(customer);
  assert.ok(facility);
  customer.id = `healthcare-test-${Date.now()}`;

  const feeYer = resolveConsultationFeeYer({
    facility,
    serviceName: 'كشفية استشارية',
    consultationType: 'in_person',
  });
  assert.ok(feeYer > 0);
  const appointmentDate = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const { token } = sessionManager.createSession(customer.id, customer.tokenVersion ?? 1);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  const booking = {
    facilityId: facility.id,
    patientName: 'مريض اختبار الدفع',
    patientPhone: customer.phone,
    specialty: facility.specialties[0] || 'طب عام',
    serviceName: 'كشفية استشارية',
    consultationType: 'in_person',
    appointmentDate,
    timeSlot: 'morning',
  };

  try {
    customer.walletBalance = feeYer - 1;
    const insufficient = await fetch(`${baseUrl}/api/healthcare/appointments`, {
      method: 'POST',
      headers,
      body: JSON.stringify(booking),
    });
    assert.equal(insufficient.status, 402);
    assert.equal(customer.walletBalance, feeYer - 1);

    customer.walletBalance = feeYer;
    db.config.healthcareCommissionPercent = 10;
    const created = await fetch(`${baseUrl}/api/healthcare/appointments`, {
      method: 'POST',
      headers,
      body: JSON.stringify(booking),
    });
    assert.equal(created.status, 201);
    const createdBody = (await created.json()) as {
      appointment: {
        id: string;
        bookingCode: string;
        feeYer: number;
        paymentStatus: string;
        paymentMethod: string;
        platformFeeYer: number;
        facilityNetYer: number;
      };
      walletBalance: number;
    };
    assert.equal(createdBody.appointment.paymentStatus, 'paid_wallet');
    assert.equal(createdBody.appointment.paymentMethod, 'platform_wallet');
    assert.equal(createdBody.appointment.feeYer, feeYer);
    assert.equal(createdBody.appointment.platformFeeYer, Math.round(feeYer * 0.1));
    assert.equal(
      createdBody.appointment.facilityNetYer + createdBody.appointment.platformFeeYer,
      feeYer
    );
    assert.equal(createdBody.walletBalance, 0);
    assert.equal(customer.walletBalance, 0);

    const cancel = async () =>
      fetch(`${baseUrl}/api/healthcare/appointments/${encodeURIComponent(createdBody.appointment.id)}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: 'cancelled' }),
      });

    const cancelled = await cancel();
    assert.equal(cancelled.status, 200);
    const cancelledBody = (await cancelled.json()) as {
      appointment: { paymentStatus: string };
      walletBalance: number;
    };
    assert.equal(cancelledBody.appointment.paymentStatus, 'refunded');
    assert.equal(cancelledBody.walletBalance, feeYer);
    assert.equal(customer.walletBalance, feeYer);

    const repeatedCancel = await cancel();
    assert.equal(repeatedCancel.status, 200);
    assert.equal(customer.walletBalance, feeYer);
    const paymentTransaction = db.transactions.find(
      (tx) => tx.actorUserId === customer.id && tx.txType === 'customer_payment'
    );
    assert.ok(paymentTransaction);
    assert.equal(
      db.transactions.filter((tx) => tx.referenceCode === `REF-${paymentTransaction.referenceCode}`).length,
      1
    );
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
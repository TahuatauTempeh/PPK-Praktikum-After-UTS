import type { Firestore } from 'firebase-admin/firestore';

import {
  handleFineCreated,
  handlePaymentTransactionUpdated,
  notifyPaymentTransactionStatus,
} from '../notification-handlers';
import type { ExpoPushMessage, PushResult } from '../notification-helpers';
import {
  buildPaymentOrderId,
  computeMidtransSignature,
  createMidtransSnapTransaction,
  handleCreatePayment,
  handleMidtransWebhook,
  handleNotifyFineCreated,
  mapMidtransStatus,
  parseMidtransTransactionTime,
  verifyMidtransSignature,
} from './index';

type Data = Record<string, unknown>;

class FakeDb {
  readonly store = new Map<string, Map<string, Data>>();

  constructor(seed: Record<string, Record<string, Data>> = {}) {
    for (const [collection, docs] of Object.entries(seed)) {
      this.store.set(collection, new Map(Object.entries(docs)));
    }
  }

  collection(name: string) {
    return {
      doc: (id: string) => this.docRef(name, id),
    };
  }

  async runTransaction<T>(callback: (tx: any) => Promise<T>): Promise<T> {
    const tx = {
      get: async (ref: any) => ref.get(),
      set: (ref: any, data: Data, options?: { merge?: boolean }) => {
        void ref.set(data, options);
      },
      update: (ref: any, data: Data) => {
        void ref.update(data);
      },
    };
    return callback(tx);
  }

  private docRef(name: string, id: string) {
    return {
      id,
      get: async () => {
        const data = this.store.get(name)?.get(id);
        return {
          exists: data !== undefined,
          id,
          data: () => data,
        };
      },
      set: async (data: Data, options?: { merge?: boolean }) => {
        if (!this.store.has(name)) this.store.set(name, new Map());
        const map = this.store.get(name)!;
        const prev = options?.merge ? map.get(id) ?? {} : {};
        map.set(id, { ...prev, ...data });
      },
      update: async (data: Data) => {
        if (!this.store.has(name)) this.store.set(name, new Map());
        const map = this.store.get(name)!;
        const prev = map.get(id) ?? {};
        map.set(id, { ...prev, ...data });
      },
    };
  }
}

const TEST_SERVER_KEY = 'SB-Mid-server-test-secret-key';

describe('midtrans helpers', () => {
  it('verifies SHA-512 signature using raw gross_amount string (PRD R-02)', () => {
    const orderId = 'FINE-ABCD12345678-1732673700000';
    const statusCode = '200';
    const grossAmount = '10000.00';
    const sig = computeMidtransSignature(orderId, statusCode, grossAmount, TEST_SERVER_KEY);

    expect(
      verifyMidtransSignature(
        {
          order_id: orderId,
          status_code: statusCode,
          gross_amount: grossAmount,
          signature_key: sig,
        },
        TEST_SERVER_KEY
      )
    ).toBe(true);

    expect(
      verifyMidtransSignature(
        {
          order_id: orderId,
          status_code: statusCode,
          gross_amount: '10000',
          signature_key: sig,
        },
        TEST_SERVER_KEY
      )
    ).toBe(false);

    expect(
      verifyMidtransSignature(
        {
          order_id: orderId,
          status_code: statusCode,
          gross_amount: grossAmount,
          signature_key: 'invalid-signature',
        },
        TEST_SERVER_KEY
      )
    ).toBe(false);
  });

  it('maps Midtrans transaction statuses accurately', () => {
    expect(mapMidtransStatus('settlement')).toBe('success');
    expect(mapMidtransStatus('capture', 'accept')).toBe('success');
    expect(mapMidtransStatus('capture', 'challenge')).toBe('pending');
    expect(mapMidtransStatus('capture', 'deny')).toBe('failed');
    expect(mapMidtransStatus('pending')).toBe('pending');
    expect(mapMidtransStatus('deny')).toBe('failed');
    expect(mapMidtransStatus('cancel')).toBe('failed');
    expect(mapMidtransStatus('expire')).toBe('failed');
    expect(mapMidtransStatus('failure')).toBe('failed');
    expect(mapMidtransStatus('unknown')).toBeNull();
  });

  it('builds order IDs within Midtrans 50-char limit and parses WIB time', () => {
    const orderId = buildPaymentOrderId('session-long-id_user-long-id', 1732673700000);
    expect(orderId.length).toBeLessThanOrEqual(50);
    expect(orderId.startsWith('FINE-')).toBe(true);

    const date = parseMidtransTransactionTime('2026-11-27 09:15:00');
    expect(date?.toISOString()).toBe('2026-11-27T02:15:00.000Z');
  });

  it('calls Midtrans Sandbox Snap endpoint with Basic Auth', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => ({
        token: 'snap-token-123',
        redirect_url: 'https://app.sandbox.midtrans.com/snap/v4/redirection/snap-token-123',
      }),
    }));

    const result = await createMidtransSnapTransaction(
      {
        orderId: 'FINE-123-1',
        amount: 10000,
        sessionTitle: 'Basis Data Pertemuan 1',
        customerName: 'Budi',
        customerEmail: 'budi@test.local',
        serverKey: TEST_SERVER_KEY,
      },
      mockFetch
    );

    expect(result).toEqual({
      snapToken: 'snap-token-123',
      snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/snap-token-123',
    });
    expect(mockFetch).toHaveBeenCalledWith(
      'https://app.sandbox.midtrans.com/snap/v1/transactions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from(`${TEST_SERVER_KEY}:`).toString('base64')}`,
        }),
      })
    );
  });
});

describe('handleCreatePayment', () => {
  it('rejects unauthenticated requests', async () => {
    const db = new FakeDb();
    const res = await handleCreatePayment(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u1' }),
        serverKey: TEST_SERVER_KEY,
      },
      { body: { fineId: 'S1_u1' } }
    );

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('rejects when requester does not own the fine (403) or fine already paid (409)', async () => {
    const db = new FakeDb({
      fines: {
        S1_u2: { userId: 'u2', amount: 10000, status: 'unpaid', sessionTitle: 'Basis Data' },
        S2_u1: { userId: 'u1', amount: 10000, status: 'success', sessionTitle: 'Basis Data' },
      },
    });

    const forbidden = await handleCreatePayment(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u1' }),
        serverKey: TEST_SERVER_KEY,
      },
      { authorizationHeader: 'Bearer valid-token', body: { fineId: 'S1_u2' } }
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('NOT_FINE_OWNER');

    const conflict = await handleCreatePayment(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u1' }),
        serverKey: TEST_SERVER_KEY,
      },
      { authorizationHeader: 'Bearer valid-token', body: { fineId: 'S2_u1' } }
    );
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('FINE_ALREADY_PAID');
  });

  it('creates pending transaction and updates fine when valid (UAT-PAY-02)', async () => {
    const db = new FakeDb({
      fines: {
        S1_u1: {
          userId: 'u1',
          userName: 'Praktikan 1',
          sessionId: 'S1',
          sessionTitle: 'Basis Data',
          amount: 10000,
          status: 'unpaid',
          createdAt: '2026-11-27T01:00:00.000Z',
        },
      },
    });

    const res = await handleCreatePayment(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u1', email: 'p1@test.local' }),
        serverKey: TEST_SERVER_KEY,
        now: () => 1732673700000,
        createSnap: async () => ({
          snapToken: 'tok-abc',
          snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-abc',
        }),
      },
      { authorizationHeader: 'Bearer valid-token', body: { fineId: 'S1_u1' } }
    );

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.snapToken).toBe('tok-abc');

    const orderId = String(res.body.orderId);
    const savedTx = db.store.get('paymentTransactions')?.get(orderId);
    const savedFine = db.store.get('fines')?.get('S1_u1');
    expect(savedTx?.status).toBe('pending');
    expect(savedTx?.fineId).toBe('S1_u1');
    expect(savedFine?.status).toBe('pending');
    expect(savedFine?.latestOrderId).toBe(orderId);
  });
});

describe('handleMidtransWebhook', () => {
  it('rejects invalid signature with 403 and does not mutate Firestore (UAT-PAY-05)', async () => {
    const db = new FakeDb({
      fines: { S1_u1: { userId: 'u1', amount: 10000, status: 'pending', latestOrderId: 'ORD-1' } },
      paymentTransactions: {
        'ORD-1': { orderId: 'ORD-1', fineId: 'S1_u1', userId: 'u1', amount: 10000, status: 'pending' },
      },
    });

    const res = await handleMidtransWebhook(
      { db: db as unknown as Firestore, serverKey: TEST_SERVER_KEY },
      {
        order_id: 'ORD-1',
        status_code: '200',
        gross_amount: '10000.00',
        transaction_status: 'settlement',
        signature_key: 'fake-signature',
      }
    );

    expect(res.status).toBe(403);
    expect(db.store.get('fines')?.get('S1_u1')?.status).toBe('pending');
    expect(db.store.get('paymentTransactions')?.get('ORD-1')?.status).toBe('pending');
  });

  it('updates fine & transaction to success without changing attendanceStatus and stays idempotent (UAT-PAY-04, UAT-FINE-04, UAT-PNOT-04)', async () => {
    const db = new FakeDb({
      attendance: {
        S1_u1: { userId: 'u1', sessionId: 'S1', attendanceStatus: 'present_late' },
      },
      fines: {
        S1_u1: {
          userId: 'u1',
          sessionTitle: 'Basis Data',
          amount: 10000,
          status: 'pending',
          latestOrderId: 'ORD-1',
        },
      },
      paymentTransactions: {
        'ORD-1': {
          orderId: 'ORD-1',
          fineId: 'S1_u1',
          userId: 'u1',
          sessionTitle: 'Basis Data',
          amount: 10000,
          status: 'pending',
        },
      },
      users: {
        u1: { expoPushToken: 'ExponentPushToken[abc]' },
      },
    });

    const sent: ExpoPushMessage[] = [];
    const fakeSend = async (messages: ExpoPushMessage[]): Promise<PushResult> => {
      sent.push(...messages);
      return { successCount: messages.length, failureCount: 0, invalidTokens: [] };
    };

    const sig = computeMidtransSignature('ORD-1', '200', '10000.00', TEST_SERVER_KEY);
    const payload = {
      order_id: 'ORD-1',
      status_code: '200',
      gross_amount: '10000.00',
      transaction_status: 'settlement',
      payment_type: 'qris',
      transaction_id: 'mt-tx-1',
      transaction_time: '2026-11-27 09:15:00',
      signature_key: sig,
    };

    const res1 = await handleMidtransWebhook(
      {
        db: db as unknown as Firestore,
        serverKey: TEST_SERVER_KEY,
        notifyPaymentStatus: async (input) => {
          await notifyPaymentTransactionStatus(db as unknown as Firestore, input, fakeSend);
        },
      },
      payload
    );

    expect(res1.status).toBe(200);
    expect(db.store.get('fines')?.get('S1_u1')?.status).toBe('success');
    expect(db.store.get('paymentTransactions')?.get('ORD-1')?.status).toBe('success');
    // Status kehadiran wajib tetap present_late!
    expect(db.store.get('attendance')?.get('S1_u1')?.attendanceStatus).toBe('present_late');
    expect(sent).toHaveLength(1);
    expect(sent[0].data).toMatchObject({
      type: 'payment-success',
      fineId: 'S1_u1',
      orderId: 'ORD-1',
      url: '/praktikan/riwayat-pembayaran',
    });

    // Webhook duplikat tidak boleh menggandakan notifikasi atau mengubah status
    const res2 = await handleMidtransWebhook(
      {
        db: db as unknown as Firestore,
        serverKey: TEST_SERVER_KEY,
        notifyPaymentStatus: async (input) => {
          await notifyPaymentTransactionStatus(db as unknown as Firestore, input, fakeSend);
        },
      },
      payload
    );

    expect(res2.status).toBe(200);
    expect(res2.body.idempotent).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it('updates status to failed on expire and sends payment-failed push (UAT-PAY-08, UAT-PNOT-03)', async () => {
    const db = new FakeDb({
      fines: {
        S1_u1: {
          userId: 'u1',
          sessionTitle: 'Basis Data',
          amount: 10000,
          status: 'pending',
          latestOrderId: 'ORD-2',
        },
      },
      paymentTransactions: {
        'ORD-2': {
          orderId: 'ORD-2',
          fineId: 'S1_u1',
          userId: 'u1',
          sessionTitle: 'Basis Data',
          amount: 10000,
          status: 'pending',
        },
      },
      users: {
        u1: { expoPushToken: 'ExponentPushToken[abc]' },
      },
    });

    const sent: ExpoPushMessage[] = [];
    const fakeSend = async (messages: ExpoPushMessage[]): Promise<PushResult> => {
      sent.push(...messages);
      return { successCount: messages.length, failureCount: 0, invalidTokens: [] };
    };

    const sig = computeMidtransSignature('ORD-2', '202', '10000.00', TEST_SERVER_KEY);
    const res = await handleMidtransWebhook(
      {
        db: db as unknown as Firestore,
        serverKey: TEST_SERVER_KEY,
        notifyPaymentStatus: async (input) => {
          await notifyPaymentTransactionStatus(db as unknown as Firestore, input, fakeSend);
        },
      },
      {
        order_id: 'ORD-2',
        status_code: '202',
        gross_amount: '10000.00',
        transaction_status: 'expire',
        signature_key: sig,
      }
    );

    expect(res.status).toBe(200);
    expect(db.store.get('fines')?.get('S1_u1')?.status).toBe('failed');
    expect(db.store.get('paymentTransactions')?.get('ORD-2')?.status).toBe('failed');
    expect(sent).toHaveLength(1);
    expect(sent[0].data).toMatchObject({
      type: 'payment-failed',
      fineId: 'S1_u1',
      orderId: 'ORD-2',
      url: '/praktikan/tagihan/S1_u1',
    });
  });
});

describe('payment notification triggers', () => {
  it('sends fine-created push only to fine owner with dedupe (UAT-PNOT-01, UAT-PNOT-06)', async () => {
    const db = new FakeDb({
      users: {
        u1: { expoPushToken: 'ExponentPushToken[u1]' },
        u2: { expoPushToken: 'ExponentPushToken[u2]' },
      },
    });

    const sent: ExpoPushMessage[] = [];
    const fakeSend = async (messages: ExpoPushMessage[]): Promise<PushResult> => {
      sent.push(...messages);
      return { successCount: messages.length, failureCount: 0, invalidTokens: [] };
    };

    const event = {
      data: {
        data: () => ({
          userId: 'u2',
          sessionTitle: 'Basis Data',
          lateMinutes: 12,
          amount: 10000,
        }),
      },
      params: { fineId: 'S1_u2' },
    };

    await handleFineCreated(db as unknown as Firestore, event, fakeSend);
    await handleFineCreated(db as unknown as Firestore, event, fakeSend);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('ExponentPushToken[u2]');
    expect(sent[0].data).toMatchObject({
      type: 'fine-created',
      fineId: 'S1_u2',
      url: '/praktikan/tagihan/S1_u2',
    });
    expect(db.store.get('notificationLogs')?.has('fine-created:S1_u2')).toBe(true);
  });

  it('triggers payment-success push on paymentTransactions update with dedupe', async () => {
    const db = new FakeDb({
      users: { u2: { expoPushToken: 'ExponentPushToken[u2]' } },
    });

    const sent: ExpoPushMessage[] = [];
    const fakeSend = async (messages: ExpoPushMessage[]): Promise<PushResult> => {
      sent.push(...messages);
      return { successCount: messages.length, failureCount: 0, invalidTokens: [] };
    };

    await handlePaymentTransactionUpdated(
      db as unknown as Firestore,
      {
        data: {
          before: { data: () => ({ status: 'pending', userId: 'u2', fineId: 'S1_u2' }) },
          after: {
            data: () => ({
              status: 'success',
              userId: 'u2',
              fineId: 'S1_u2',
              sessionTitle: 'Basis Data',
              amount: 10000,
            }),
          },
        },
        params: { orderId: 'ORD-99' },
      },
      fakeSend
    );

    expect(sent).toHaveLength(1);
    expect(sent[0].data).toMatchObject({
      type: 'payment-success',
      orderId: 'ORD-99',
      url: '/praktikan/riwayat-pembayaran',
    });
  });

  it('triggers fine-created push via handleNotifyFineCreated for owner and rejects other praktikan', async () => {
    const db = new FakeDb({
      fines: {
        S1_u2: {
          userId: 'u2',
          sessionTitle: 'Basis Data',
          lateMinutes: 8,
          amount: 10000,
          status: 'unpaid',
        },
      },
      users: {
        u1: { role: 'praktikan', expoPushToken: 'ExponentPushToken[u1]' },
        u2: { role: 'praktikan', expoPushToken: 'ExponentPushToken[u2]' },
      },
    });

    const sent: ExpoPushMessage[] = [];
    const fakeSend = async (messages: ExpoPushMessage[]): Promise<PushResult> => {
      sent.push(...messages);
      return { successCount: messages.length, failureCount: 0, invalidTokens: [] };
    };

    const forbidden = await handleNotifyFineCreated(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u1' }),
        notifyFineCreated: async (fineId, fineData) => {
          await handleFineCreated(
            db as unknown as Firestore,
            { data: { data: () => fineData }, params: { fineId } },
            fakeSend
          );
        },
      },
      { authorizationHeader: 'Bearer tok', body: { fineId: 'S1_u2' } }
    );
    expect(forbidden.status).toBe(403);

    const allowed = await handleNotifyFineCreated(
      {
        db: db as unknown as Firestore,
        verifyIdToken: async () => ({ uid: 'u2' }),
        notifyFineCreated: async (fineId, fineData) => {
          await handleFineCreated(
            db as unknown as Firestore,
            { data: { data: () => fineData }, params: { fineId } },
            fakeSend
          );
        },
      },
      { authorizationHeader: 'Bearer tok', body: { fineId: 'S1_u2' } }
    );
    expect(allowed.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('ExponentPushToken[u2]');
  });
});

import {
  createFinePayment,
  formatPaymentMethod,
  formatRupiah,
  formatTimestampWIB,
  getFineStatusMeta,
  getPaymentStatusMeta,
  toFine,
  toPaymentTransaction,
} from './payment-service';

const mockGetIdToken = jest.fn();
let mockCurrentUser: { getIdToken: jest.Mock } | null = {
  getIdToken: mockGetIdToken,
};

jest.mock('@/lib/firebase/auth', () => ({
  getFirebaseAuth: () => ({
    get currentUser() {
      return mockCurrentUser;
    },
  }),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  COLLECTIONS: {
    fines: 'fines',
    paymentTransactions: 'paymentTransactions',
  },
  getDb: jest.fn(),
}));

describe('payment-service formatting & mappers', () => {
  it('formats Rupiah and WIB timestamps deterministically', () => {
    expect(formatRupiah(10000)).toBe('Rp10.000');
    expect(formatRupiah(150000)).toBe('Rp150.000');
    expect(formatRupiah(0)).toBe('Rp0');

    expect(formatTimestampWIB('2026-11-27T02:15:00.000Z')).toBe(
      '27 Nov 2026, 09.15 WIB'
    );
    expect(formatTimestampWIB(null)).toBe('—');
  });

  it('returns Indonesian text and symbol for every fine and payment status', () => {
    expect(getFineStatusMeta('unpaid').label).toBe('Belum Dibayar');
    expect(getFineStatusMeta('pending').label).toBe('Pending');
    expect(getFineStatusMeta('success').label).toBe('Berhasil');
    expect(getFineStatusMeta('failed').label).toBe('Gagal');
    expect(getPaymentStatusMeta('success').symbol).toBe('✓');
    expect(formatPaymentMethod('qris')).toBe('QRIS');
    expect(formatPaymentMethod('bank_transfer')).toBe(
      'Virtual Account / Transfer Bank'
    );
  });

  it('maps Firestore data safely into Fine and PaymentTransaction', () => {
    const fine = toFine('S1_u1', {
      userId: 'u1',
      sessionId: 'S1',
      sessionTitle: 'Basis Data',
      lateMinutes: 12,
      amount: 10000,
      status: 'unpaid',
    });
    expect(fine.id).toBe('S1_u1');
    expect(fine.attendanceId).toBe('S1_u1');
    expect(fine.amount).toBe(10000);

    const tx = toPaymentTransaction('ORD-1', {
      fineId: 'S1_u1',
      userId: 'u1',
      sessionTitle: 'Basis Data',
      amount: 10000,
      status: 'success',
      paymentType: 'qris',
    });
    expect(tx.orderId).toBe('ORD-1');
    expect(tx.status).toBe('success');
  });
});

describe('createFinePayment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentUser = { getIdToken: mockGetIdToken };
    mockGetIdToken.mockResolvedValue('firebase-id-token');
  });

  it('returns MIDTRANS_ERROR when EXPO_PUBLIC_API_BASE_URL is empty', async () => {
    const result = await createFinePayment('S1_u1', { apiBaseUrl: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('MIDTRANS_ERROR');
    }
  });

  it('returns UNAUTHENTICATED when no Firebase user is signed in', async () => {
    mockCurrentUser = null;
    const result = await createFinePayment('S1_u1', {
      apiBaseUrl: 'https://api.example.com',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('UNAUTHENTICATED');
    }
  });

  it('calls backend /api/payments/create with Bearer token and returns snapRedirectUrl', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        orderId: 'FINE-ABC-123',
        snapToken: 'tok-123',
        snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-123',
      }),
    });

    const result = await createFinePayment('S1_u1', {
      apiBaseUrl: 'https://api.example.com/',
      fetchFn: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.example.com/api/payments/create',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer firebase-id-token',
        }),
        body: JSON.stringify({ fineId: 'S1_u1' }),
      })
    );
    expect(result).toEqual({
      ok: true,
      orderId: 'FINE-ABC-123',
      snapToken: 'tok-123',
      snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-123',
    });
  });

  it('maps 409 FINE_ALREADY_PAID and network failures cleanly', async () => {
    const conflictFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        code: 'FINE_ALREADY_PAID',
        message: 'Tagihan ini sudah lunas.',
      }),
    });

    const conflict = await createFinePayment('S1_u1', {
      apiBaseUrl: 'https://api.example.com',
      fetchFn: conflictFetch,
    });
    expect(conflict).toEqual({
      ok: false,
      code: 'FINE_ALREADY_PAID',
      message: 'Tagihan ini sudah lunas.',
    });

    const failingFetch = jest.fn().mockRejectedValue(new Error('offline'));
    const offline = await createFinePayment('S1_u1', {
      apiBaseUrl: 'https://api.example.com',
      fetchFn: failingFetch,
    });
    expect(offline.ok).toBe(false);
    if (!offline.ok) {
      expect(offline.code).toBe('NETWORK');
    }
  });
});

import { act, renderHook } from '@testing-library/react-native';
import React from 'react';

import { AuthProvider, useAuth } from './auth-context';

type Snapshot = { exists(): boolean; metadata: { fromCache: boolean }; id: string; data(): unknown };
let mockEmitProfile: ((snapshot: Snapshot) => void) | undefined;

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, onUser: (user: { uid: string }) => void) => {
    onUser({ uid: 'u1' });
    return () => {};
  },
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  onSnapshot: (_ref: unknown, onNext: (snapshot: Snapshot) => void) => {
    mockEmitProfile = onNext;
    return () => {};
  },
}));
jest.mock('@/lib/firebase/auth', () => ({ getFirebaseAuth: () => ({}) }));
jest.mock('@/lib/firebase/firestore', () => ({ COLLECTIONS: { users: 'users' }, getDb: jest.fn() }));
jest.mock('@/lib/firebase/audit', () => ({ setAuditActor: jest.fn() }));
jest.mock('@/lib/firebase/converters', () => ({
  toUserProfile: (snapshot: Snapshot) => ({ id: snapshot.id, role: 'praktikan' }),
}));
jest.mock('@/lib/notification-service', () => ({}));
jest.mock('@/lib/push-token-storage', () => ({}));

const snapshot = (exists: boolean, fromCache: boolean): Snapshot => ({
  exists: () => exists,
  metadata: { fromCache },
  id: 'u1',
  data: () => ({}),
});

async function renderAuth() {
  return renderHook(() => useAuth(), {
    wrapper: ({ children }: { children: React.ReactNode }) => <AuthProvider>{children}</AuthProvider>,
  });
}

it('cache kosong saat offline menjadi error koneksi, bukan profil hilang, lalu pulih dari server', async () => {
  const { result } = await renderAuth();

  await act(async () => mockEmitProfile?.(snapshot(false, true)));
  expect(result.current.status).toBe('error');
  expect(result.current.profileError?.code).toBe('unavailable');

  await act(async () => mockEmitProfile?.(snapshot(true, false)));
  expect(result.current.status).toBe('authenticated');
  expect(result.current.profileError).toBeNull();
});

it('dokumen yang dikonfirmasi server tidak ada tetap profile-missing', async () => {
  const { result } = await renderAuth();

  await act(async () => mockEmitProfile?.(snapshot(false, false)));
  expect(result.current.status).toBe('profile-missing');
});

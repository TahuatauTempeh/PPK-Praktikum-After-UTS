/**
 * Pengaturan bersama test.
 *
 * Komponen diuji tanpa ThemePreferenceProvider supaya tidak bergantung pada
 * AsyncStorage dan animasi fade. Skema warna dikunci ke terang agar assertion
 * warna/teks deterministik.
 */
jest.mock('@/hooks/use-color-scheme', () => ({
  useColorScheme: () => 'light' as const,
}));

// Mock firebase/auth untuk menghindari inisialisasi Auth di test
jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(() => ({ currentUser: null })),
  connectAuthEmulator: jest.fn(),
  onAuthStateChanged: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(),
  User: jest.fn(),
}));

// Mock @react-native-async-storage/async-storage
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
  getItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(undefined),
  clear: jest.fn().mockResolvedValue(undefined),
}));

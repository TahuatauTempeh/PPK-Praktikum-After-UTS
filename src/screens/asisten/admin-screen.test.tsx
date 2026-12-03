import { fireEvent, render, screen } from '@testing-library/react-native';
import { onSnapshot, writeBatch } from 'firebase/firestore';
import React from 'react';

import { listenAllClasses } from '@/lib/class-service';
import {
  createCourse,
  listenCourses,
  setCourseActive,
  updateCourse,
} from '@/lib/course-service';
import { logActionInBatch } from '@/lib/firebase/audit';
import type { Course, PracticumClass } from '@/types';

import { AdminScreen } from './admin-screen';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  writeBatch: jest.fn(),
}));

jest.mock('@/lib/class-service', () => ({
  listenAllClasses: jest.fn(),
}));

jest.mock('@/lib/course-service', () => ({
  listenCourses: jest.fn(),
  createCourse: jest.fn(),
  updateCourse: jest.fn(),
  setCourseActive: jest.fn(),
}));

jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({ profile: { id: 'adm-1', name: 'Admin', role: 'asprak', isAdmin: true } }),
}));
jest.mock('@/context/tab-bar-inset', () => ({ useTabBarInset: () => 0 }));
jest.mock('@/screens/shared/components/hero-card', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { HeroCard: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('./components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AssistantSurface: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('./components/assistant-sheet', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantSheet: ({ children }: { children: (close: (fn?: () => void) => void) => React.ReactNode }) => (
      <View>{children(fn => fn?.())}</View>
    ),
  };
});
jest.mock('./components/schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});
jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { users: 'users', courses: 'courses' },
}));
jest.mock('@/lib/firebase/audit', () => ({ logActionInBatch: jest.fn() }));

const onSnapshotMock = jest.mocked(onSnapshot);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);
const listenAllClassesMock = jest.mocked(listenAllClasses);
const listenCoursesMock = jest.mocked(listenCourses);
const createCourseMock = jest.mocked(createCourse);
const updateCourseMock = jest.mocked(updateCourse);
const setCourseActiveMock = jest.mocked(setCourseActive);

const SAMPLE_CLASSES: PracticumClass[] = [
  {
    id: 'cls-1',
    name: 'Basis Data A',
    description: '',
    assistantId: 'u-ap',
    courseId: 'c-if201',
    createdAt: '',
  },
];

const batch = { update: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };

function userDoc(id: string, name: string, nim: string, email: string, role: string, isAdmin = false) {
  return {
    id,
    data: () => ({ name, nim, email, role, isAdmin }),
  };
}

const SAMPLE_COURSES: Course[] = [
  {
    id: 'c-if201',
    code: 'IF201',
    name: 'Basis Data',
    semester: '2026/2027-Ganjil',
    aslabIds: ['u-al'],
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c-if202',
    code: 'IF202',
    name: 'Jaringan Komputer',
    semester: '2026/2027-Ganjil',
    aslabIds: [],
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
];

describe('AdminScreen (Sprint 4 aslab/asprak & mata kuliah)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeBatchMock.mockReturnValue(batch as never);
    onSnapshotMock.mockImplementation((_q, onNext: any) => {
      onNext({
        docs: [
          userDoc('u-p', 'Budi', '001', 'budi@test.local', 'praktikan'),
          userDoc('u-ap', 'Siti', 'A01', 'siti@test.local', 'asprak'),
          userDoc('u-al', 'Rina', 'L01', 'rina@test.local', 'aslab'),
          userDoc('u-al2', 'Dina', 'L02', 'dina@test.local', 'aslab'),
        ],
      });
      return () => {};
    });
    listenAllClassesMock.mockImplementation((onData) => {
      onData(SAMPLE_CLASSES);
      return () => {};
    });
    listenCoursesMock.mockImplementation((onData) => {
      onData(SAMPLE_COURSES);
      return () => {};
    });
    createCourseMock.mockResolvedValue({
      id: 'c-new',
      code: 'IF301',
      name: 'Sistem Operasi',
      semester: '2026/2027-Ganjil',
      aslabIds: ['u-al2'],
      isActive: true,
      createdAt: '',
      updatedAt: '',
    });
    updateCourseMock.mockResolvedValue({
      ...SAMPLE_COURSES[1],
      aslabIds: ['u-al2'],
    });
    setCourseActiveMock.mockResolvedValue(undefined);
  });

  it('menampilkan metrik Aslab, ringkasan mata kuliah ampuannya, dan dapat menetapkan Asprak menjadi Aslab', async () => {
    await render(<AdminScreen />);

    expect(screen.getByLabelText('Aslab, 2 akun')).toBeTruthy();
    expect(screen.getByText('Mengampu: IF201')).toBeTruthy();
    expect(screen.getByText('Belum mengampu mata kuliah — atur di tab Mata Kuliah')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Jadikan Siti sebagai Aslab'));

    expect(screen.getByText('A01 · siti@test.local')).toBeTruthy();
    expect(screen.getByText('Asisten → Aslab')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Jadikan Siti sebagai Aslab', { exact: true }));

    expect(batch.update).toHaveBeenCalledWith(
      { col: 'users', id: 'u-ap' },
      expect.objectContaining({ role: 'aslab', roleUpdatedBy: 'adm-1' })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'promote',
      'users',
      'u-ap',
      { role: 'asprak' },
      { role: 'aslab' }
    );
  });

  it('dapat mencabut peran Aslab kembali menjadi Asprak dengan gaya konfirmasi demote', async () => {
    await render(<AdminScreen />);

    await fireEvent.press(screen.getByLabelText('Jadikan Rina sebagai Asprak'));
    expect(screen.getByText('L01 · rina@test.local')).toBeTruthy();
    expect(screen.getByText('Aslab → Asisten')).toBeTruthy();

    await fireEvent.press(screen.getByText('Ya, jadikan Asisten'));

    expect(batch.update).toHaveBeenCalledWith(
      { col: 'users', id: 'u-al' },
      expect.objectContaining({ role: 'asprak', roleUpdatedBy: 'adm-1' })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'demote',
      'users',
      'u-al',
      { role: 'aslab' },
      { role: 'asprak' }
    );
  });

  it('dapat membuka tab Mata Kuliah, menambah mata kuliah baru, dan menetapkan Aslab pengampu', async () => {
    await render(<AdminScreen />);

    await fireEvent.press(screen.getByTestId('admin-tab-courses'));

    expect(screen.getByText('Basis Data')).toBeTruthy();
    expect(screen.getByText('Rina')).toBeTruthy();
    expect(screen.getByText('Kelas terkait (1)')).toBeTruthy();
    expect(screen.getByText('Basis Data A')).toBeTruthy();
    expect(screen.getByText('Belum ada Aslab pengampu')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('admin-tambah-course'));

    await fireEvent.changeText(screen.getByTestId('course-kode'), 'IF301');
    await fireEvent.changeText(screen.getByTestId('course-nama'), 'Sistem Operasi');
    await fireEvent.changeText(screen.getByTestId('course-semester'), '2026/2027-Ganjil');
    await fireEvent.press(screen.getByLabelText('Aslab Dina'));
    await fireEvent.press(screen.getByTestId('course-simpan'));

    expect(createCourseMock).toHaveBeenCalledWith({
      code: 'IF301',
      name: 'Sistem Operasi',
      semester: '2026/2027-Ganjil',
      aslabIds: ['u-al2'],
    });
    expect(screen.getByText('Mata kuliah "IF301 · Sistem Operasi" ditambahkan.')).toBeTruthy();
  });

  it('dapat menugaskan Aslab pada mata kuliah yang sudah ada dan menonaktifkan mata kuliah', async () => {
    await render(<AdminScreen />);

    await fireEvent.press(screen.getByTestId('admin-tab-courses'));
    await fireEvent.press(screen.getByLabelText('Atur Aslab untuk Jaringan Komputer'));
    await fireEvent.press(screen.getByLabelText('Aslab Dina'));
    await fireEvent.press(screen.getByTestId('course-simpan'));

    expect(updateCourseMock).toHaveBeenCalledWith('c-if202', {
      code: 'IF202',
      name: 'Jaringan Komputer',
      semester: '2026/2027-Ganjil',
      aslabIds: ['u-al2'],
      isActive: true,
    });

    await fireEvent.press(screen.getByLabelText('Nonaktifkan Basis Data'));
    expect(setCourseActiveMock).toHaveBeenCalledWith('c-if201', false);
  });
});

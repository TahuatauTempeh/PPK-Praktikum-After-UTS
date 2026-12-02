import { render, screen } from '@testing-library/react-native';
import React from 'react';

import type { Course, Laboratory } from '@/types';

import LabListScreen from './lab-list-screen';

let mockProfile = { id: 'aslab-1', name: 'Rina', role: 'aslab' as const, isAdmin: false };

jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));
jest.mock('../components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantScreen: ({ header, children }: { header?: React.ReactNode; children: React.ReactNode }) => (
      <View>
        {header}
        {children}
      </View>
    ),
  };
});
jest.mock('../components/assistant-top-bar', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AssistantTopBar: () => <View /> };
});
jest.mock('../components/schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});
jest.mock('@/components/ConfirmModal', () => ({ ConfirmModal: () => null }));

const LABS: Laboratory[] = [
  {
    id: 'lab-own',
    name: 'Lab Basis Data',
    code: 'LAB-BD',
    building: 'Gedung A',
    floor: '2',
    room: 'A201',
    latitude: -7.05,
    longitude: 110.43,
    radiusMeters: 100,
    description: '',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    updatedBy: 'aslab-1',
    courseId: 'c1',
    aslabIds: ['aslab-1'],
    gracePeriodMinutes: 10,
    lateFineAmount: 15000,
  },
  {
    id: 'lab-other',
    name: 'Lab Jaringan Lain',
    code: 'LAB-JR',
    building: 'Gedung B',
    floor: '1',
    room: 'B101',
    latitude: -7.05,
    longitude: 110.43,
    radiusMeters: 80,
    description: '',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    updatedBy: 'aslab-2',
    courseId: 'c2',
    aslabIds: ['aslab-2'],
    gracePeriodMinutes: 15,
    lateFineAmount: 10000,
  },
];

const COURSES: Course[] = [
  {
    id: 'c1',
    code: 'IF201',
    name: 'Basis Data',
    semester: '2026/2027-Ganjil',
    aslabIds: ['aslab-1'],
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
];

jest.mock('@/lib/laboratory-service', () => ({
  listenLaboratories: (onData: (items: Laboratory[]) => void) => {
    onData(LABS);
    return () => {};
  },
  setLaboratoryActive: jest.fn(),
}));
jest.mock('@/lib/course-service', () => ({
  listenCourses: (onData: (items: Course[]) => void) => {
    onData(COURSES);
    return () => {};
  },
}));

describe('LabListScreen', () => {
  beforeEach(() => {
    mockProfile = { id: 'aslab-1', name: 'Rina', role: 'aslab', isAdmin: false };
  });

  it('hanya menampilkan laboratorium pada tanggung jawab Aslab beserta mata kuliah dan kebijakan telat', async () => {
    await render(<LabListScreen onBack={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} />);

    expect(screen.getByText('Lab Basis Data')).toBeTruthy();
    expect(screen.getByText('LAB-BD · IF201 Basis Data')).toBeTruthy();
    expect(screen.getByText('Toleransi 10 menit · Denda Rp15.000')).toBeTruthy();
    expect(screen.queryByText('Lab Jaringan Lain')).toBeNull();
    expect(screen.getByText('1 laboratorium terdaftar')).toBeTruthy();
  });

  it('menampilkan semua laboratorium untuk Admin', async () => {
    mockProfile = { id: 'adm-1', name: 'Admin', role: 'aslab', isAdmin: true };
    await render(<LabListScreen onBack={jest.fn()} onAdd={jest.fn()} onEdit={jest.fn()} />);

    expect(screen.getByText('Lab Basis Data')).toBeTruthy();
    expect(screen.getByText('Lab Jaringan Lain')).toBeTruthy();
    expect(screen.getByText('2 laboratorium terdaftar')).toBeTruthy();
  });
});

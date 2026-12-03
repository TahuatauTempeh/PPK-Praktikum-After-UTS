import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import type { Course } from '@/types';

import { ClassFormSheet } from './class-form-sheet';

jest.mock('../components/assistant-sheet', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantSheet: ({ children }: { children: (close: (fn?: () => void) => void) => React.ReactNode }) => (
      <View>{children(fn => fn?.())}</View>
    ),
  };
});

jest.mock('../components/schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});

const COURSES: Course[] = [
  {
    id: 'c-if101',
    code: 'IF101',
    name: 'Dasar Pemrograman',
    semester: '2026/2027-Ganjil',
    aslabIds: ['u-al'],
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c-inactive',
    code: 'IF999',
    name: 'Mata Kuliah Lama',
    semester: '2025/2026-Genap',
    aslabIds: [],
    isActive: false,
    createdAt: '',
    updatedAt: '',
  },
];

describe('ClassFormSheet (tautan mata kuliah opsional)', () => {
  it('mengirim courseId saat mata kuliah dipilih dan menyembunyikan mata kuliah nonaktif', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onCancel = jest.fn();

    await render(
      <ClassFormSheet initialClass={null} courses={COURSES} onCancel={onCancel} onSubmit={onSubmit} />
    );

    expect(screen.getByTestId('kelas-mk-c-if101')).toBeTruthy();
    expect(screen.queryByTestId('kelas-mk-c-inactive')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('kelas-nama'), 'Dasar Pemrograman A');
    await fireEvent.press(screen.getByTestId('kelas-mk-c-if101'));
    await fireEvent.press(screen.getByTestId('kelas-simpan'));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Dasar Pemrograman A',
      description: '',
      courseId: 'c-if101',
    });
  });

  it('tetap bisa menyimpan kelas tanpa memilih mata kuliah', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onCancel = jest.fn();

    await render(
      <ClassFormSheet initialClass={null} courses={COURSES} onCancel={onCancel} onSubmit={onSubmit} />
    );

    await fireEvent.changeText(screen.getByTestId('kelas-nama'), 'Kelas Umum');
    await fireEvent.press(screen.getByTestId('kelas-simpan'));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Kelas Umum',
      description: '',
      courseId: '',
    });
  });
});

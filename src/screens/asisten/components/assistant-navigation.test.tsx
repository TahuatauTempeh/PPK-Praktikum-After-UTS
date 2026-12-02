import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { AssistantNavigation } from './assistant-navigation';

jest.mock('expo-blur', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { BlurView: ({ children }: { children?: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/context/blur-target', () => ({ useBlurTarget: () => null }));
jest.mock('@/context/tab-bar-inset', () => ({ useReportTabBarInset: () => jest.fn() }));
jest.mock('./schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});

describe('AssistantNavigation', () => {
  it('merender tab Aslab kustom (Dashboard, Lab, Peta, Profil) dan memanggil onNavigate', async () => {
    const onNavigate = jest.fn();
    await render(
      <AssistantNavigation
        active="lab"
        tabs={['dashboard', 'lab', 'peta', 'profile']}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByRole('tab', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Lab' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('tab', { name: 'Peta' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Profil' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Peta' }));
    expect(onNavigate).toHaveBeenCalledWith('peta');
  });

  it('merender tab Admin hanya saat showAdmin aktif', async () => {
    const onNavigate = jest.fn();
    await render(<AssistantNavigation active="asisten" showAdmin onNavigate={onNavigate} />);

    expect(screen.getByRole('tab', { name: 'Admin' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Admin' }));
    expect(onNavigate).toHaveBeenCalledWith('admin');
  });
});

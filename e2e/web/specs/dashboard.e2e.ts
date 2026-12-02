import { expect, test } from '@playwright/test';

import { loginAs, waitForAsistenHome } from '../helpers';

// UAT-DASH Sprint 4 (belum masuk matriks check-coverage Sprint 3, jadi ditandai [extra]). Admin seed boleh mengelola semua lab (BR-01).
test('[extra] dashboard Aslab menampilkan lab, jadwal, riwayat, dan filter periode', { tag: '@uat' }, async ({ page }) => {
  await loginAs(page, 'admin@test.local');
  await waitForAsistenHome(page);

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard Lab' })).toBeVisible();
  await expect(page.getByLabel(/^Jumlah Lab: [1-9]/)).toBeVisible();

  // Seed: sesi open dan closed hari ini di Lab E2E (Gedung A, lantai 1, A201).
  await expect(page.getByText('Lab E2E', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Gedung A · Lantai 1 · A201')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Riwayat Kegiatan Laboratorium' })).toBeVisible();
  await expect(page.getByText('Belum ada sesi selesai pada periode ini.')).toHaveCount(0);

  const hari = page.getByRole('tab', { name: 'Hari' });
  await expect(hari).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Bulan' }).click();
  await expect(page.getByRole('tab', { name: 'Bulan' })).toHaveAttribute('aria-selected', 'true');

  // Bulan sebelumnya tidak punya sesi seed.
  await page.getByRole('button', { name: 'Periode sebelumnya' }).click();
  await expect(page.getByText('Belum ada sesi selesai pada periode ini.')).toBeVisible();
});

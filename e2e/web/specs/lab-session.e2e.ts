import { expect, test } from '@playwright/test';

import {
  getLabByName,
  getSessionByTitle,
  loginAs,
  waitForAsistenHome,
} from '../helpers';

test('asisten menyiapkan lab dan siklus sesi', { tag: '@critical' }, async ({ page }) => {
  // Tambah lab hanya boleh Aslab/Admin (BR-01), jadi alur ini memakai akun admin.
  await loginAs(page, 'admin@test.local');
  await waitForAsistenHome(page);

  await page.goto('/asisten/lab/baru');
  await page.getByTestId('lab-nama').fill('Lab Critical');
  await page.getByTestId('lab-kode').fill('CRT');
  await page.getByTestId('lab-gedung').fill('Gedung Critical');
  await page.getByTestId('lab-ruang').fill('C101');
  await page.getByTestId('lab-latitude').fill('-7.0519');
  await page.getByTestId('lab-longitude').fill('110.4383');
  await page.getByTestId('lab-radius').fill('100');
  await page.getByTestId(/^lab-mk-/).first().click();
  await page.getByTestId('lab-simpan').click();
  await expect.poll(() => getLabByName('Lab Critical')).not.toBeNull();

  await page.goto('/aslab/lab');
  await expect(page.getByText('Lab Critical')).toBeVisible();

  // Sesi dibuat oleh asisten pemilik kelas (admin tidak punya kelas, tombol tambah nonaktif).
  // Helper logout hanya untuk /profil praktikan; profil staf ada di /asisten/profil.
  await page.goto('/asisten/profil');
  await page.getByRole('button', { name: 'Keluar dari akun' }).click();
  await page.getByText('Ya', { exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await loginAs(page, 'asisten@test.local');
  await waitForAsistenHome(page);

  await page.goto('/asisten/atur-sesi');
  await page.getByTestId('sesi-tambah').click();
  await page.getByTestId('sesi-judul').fill('Praktikum Critical');
  await page.getByTestId('sesi-tanggal').fill('2026-11-24');
  await page.getByTestId('sesi-mulai').fill('08:00');
  await page.getByTestId('sesi-selesai').fill('10:00');
  await page.getByRole('button', { name: /Laboratorium Lab Critical/ }).click();
  await page.getByTestId('sesi-ruangan').fill('A201');
  await page.getByTestId('sesi-simpan').click();
  await expect(page.getByText('Praktikum Critical', { exact: true })).toBeVisible();

  const session = await getSessionByTitle('Praktikum Critical');
  expect(session).toBeTruthy();
  await page.goto(`/asisten/sesi/${session?.id ?? ''}`);

  await page.getByTestId('sesi-buka').click();
  await page.getByRole('button', { name: 'Ya, buka sesi' }).click();
  await expect(page.getByText(/Sesi berhasil dibuka\./)).toBeVisible();
  expect((await getSessionByTitle('Praktikum Critical'))?.status).toBe('open');

  await page.getByTestId('sesi-tutup').click();
  await page.getByRole('button', { name: 'Ya, tutup sesi' }).click();
  await expect(page.getByText(/Sesi berhasil ditutup\./)).toBeVisible();
  expect((await getSessionByTitle('Praktikum Critical'))?.status).toBe('closed');
});
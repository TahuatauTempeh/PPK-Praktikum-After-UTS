# PRD — Sprint 4: Manajemen Laboratorium Aslab, Dashboard Operasional, Denda Keterlambatan, dan Pembayaran Midtrans

| Properti | Nilai |
|---|---|
| Produk | Presensi Praktikum (Expo SDK 58 + Firebase) |
| Sprint | 4 |
| Status | Rencana, belum diimplementasikan |
| Pemilik produk | Tim PPK |
| Jumlah developer | 4 |
| Durasi | 2 minggu / 10 hari kerja |
| Isi dokumen | PRD; SRS (Lampiran A); UAT (Lampiran B); pembagian tugas (Lampiran C) |

> Dokumen ini adalah satu-satunya dokumen Sprint 4. Bagian 1–20 adalah PRD; Lampiran A–C memuat SRS, UAT, dan pembagian tugas secara lengkap.

---

## Daftar isi

1. [Ringkasan](#1-ringkasan)
2. [Latar belakang dan masalah](#2-latar-belakang-dan-masalah)
3. [Tujuan dan metrik keberhasilan](#3-tujuan-dan-metrik-keberhasilan)
4. [Pengguna dan peran](#4-pengguna-dan-peran)
5. [Lingkup dan keputusan](#5-lingkup-dan-keputusan)
6. [Alur utama](#6-alur-utama)
7. [Kebutuhan produk](#7-kebutuhan-produk)
8. [Pengalaman pengguna per layar](#8-pengalaman-pengguna-per-layar)
9. [Arsitektur dan integrasi](#9-arsitektur-dan-integrasi)
10. [Model data dan kontrak](#10-model-data-dan-kontrak)
11. [Aturan bisnis](#11-aturan-bisnis)
12. [Kebutuhan non-fungsional ringkas](#12-kebutuhan-non-fungsional-ringkas)
13. [Dependensi dan prasyarat](#13-dependensi-dan-prasyarat)
14. [Risiko dan mitigasi](#14-risiko-dan-mitigasi)
15. [Rencana rilis dan demo](#15-rencana-rilis-dan-demo)
16. [Pembagian tugas ringkas](#16-pembagian-tugas-ringkas)
17. [UAT ringkas](#17-uat-ringkas)
18. [Definition of Done](#18-definition-of-done)
19. [Keputusan terbuka dan asumsi](#19-keputusan-terbuka-dan-asumsi)
20. [Referensi](#20-referensi)

### Lampiran

- [Lampiran A: SRS](#lampiran-a-srs)
- [Lampiran B: UAT](#lampiran-b-uat)
- [Lampiran C: Pembagian Tugas](#lampiran-c-pembagian-tugas)

---

## 1. Ringkasan

Sprint 3 telah menyelesaikan presensi berbasis lokasi, peta laboratorium realtime, serta notifikasi push untuk pembukaan sesi, perubahan jadwal, dan keputusan izin. Namun pengelolaan laboratorium masih digabung dengan peran asisten pengajar, input data massal belum tersedia, belum ada pemantauan keberlangsungan laboratorium dan keuangan denda, keterlambatan presensi belum dikenakan sanksi otomatis, serta pembayaran denda belum terintegrasi dengan payment gateway.

Sprint 4 menyempurnakan aplikasi dengan enam pilar fungsional dan finalisasi antarmuka:

1. **Manajemen laboratorium oleh Aslab (Role baru).** Pemisahan peran Asisten Laboratorium (Aslab) yang mengelola laboratorium sesuai mata kuliah tanggung jawabnya, mengatur cakupan lokasi presensi dan batas keterlambatan, memindahkan praktikan dan Aslab antar-lab (tanpa memindahkan jadwal), serta menyediakan tiga fitur *single/bulk insert* yang terpisah (lab per mata kuliah, praktikan ke lab, Asprak ke lab) lengkap dengan template unduhan dan pratinjau *ScrollView* interaktif (*accept/deny*, ubah, dan isi data kosong).
2. **Dashboard keberlangsungan laboratorium.** Pemantauan terpusat bagi Aslab atas jumlah laboratorium dan praktikan, status kegiatan per lab, lokasi dan waktu pelaksanaan, jadwal sedang berlangsung maupun mendatang, riwayat kegiatan lab, serta riwayat keuangan denda praktikum dengan filter harian, mingguan, dan bulanan.
3. **Pengelolaan sesi oleh Asprak.** Asisten Praktikum (Asprak) difokuskan pada operasional kelas dan laboratorium tanggung jawabnya: melihat daftar kelas/jadwal/sesi, membuka dan menutup sesi secara realtime, serta memantau presensi dan izin tanpa akses ke distribusi peserta atau konfigurasi seluruh laboratorium.
4. **Perhitungan keterlambatan dan pengelolaan denda.** Evaluasi keterlambatan menggunakan *grace period* terkonfigurasi, pembuatan tepat satu tagihan nominal tetap per kejadian terlambat yang terhubung ke praktikan, sesi, dan catatan presensi, menjaga status kehadiran tetap independen dari pelunasan denda, serta mencatat izin disetujui sebagai *excused absence* bebas denda.
5. **Integrasi Payment Gateway Midtrans Sandbox.** Alur pembayaran *client–server–payment gateway* tanpa menyimpan *secret key* di aplikasi React Native, dengan verifikasi status pembayaran (`pending`, `success`, `failed`) secara *server-authoritative* melalui callback/webhook yang valid.
6. **Notifikasi, riwayat pembayaran, dan finalisasi UI.** Integrasi notifikasi push untuk tagihan baru, pembayaran berhasil, dan pembayaran gagal/butuh penyelesaian, halaman riwayat pembayaran yang persisten meskipun aplikasi ditutup-buka kembali, serta finalisasi tampilan modern, konsisten, dan mudah digunakan oleh seluruh peran.

Hasil akhir adalah empat alur demo terintegrasi di Android: manajemen lab dan *bulk insert* oleh Aslab, dashboard operasional dan keuangan Aslab, sesi Asprak beserta perhitungan denda/izin, serta pembayaran Midtrans Sandbox dengan notifikasi dan riwayat persisten.

---

## 2. Latar belakang dan masalah

### 2.1 Kondisi saat ini

- Peran asisten belum dibedakan antara pengelola laboratorium (Aslab) dan pengajar sesi praktikum (Asprak), sehingga kewenangan konfigurasi lab dan distribusi praktikan masih menyatu.
- Penambahan laboratorium, praktikan, dan Asprak hanya dapat dilakukan satu per satu tanpa dukungan *bulk insert*, template berkas unduhan, maupun layar review interaktif.
- Belum ada fitur pemindahan praktikan maupun Aslab antar-laboratorium.
- Belum ada dashboard pemantauan kegiatan praktikum dan pemasukan denda per hari, minggu, atau bulan.
- Pencatatan presensi di `src/lib/attendance-service.ts` hanya memvalidasi lokasi dan duplikasi, belum menghitung keterlambatan berbasis *grace period* atau membentuk tagihan denda.
- Keputusan izin di `permissionRequests` belum secara eksplisit menghasilkan status *excused absence* yang dibebaskan dari denda.
- Belum ada integrasi Midtrans Sandbox, layanan backend transaksi/webhook, koleksi tagihan dan pembayaran, serta notifikasi pembayaran.
- Antarmuka lintas peran masih berkembang secara bertahap dari Sprint 2–3 dan perlu diselaraskan agar modern dan konsisten.

### 2.2 Masalah yang harus diselesaikan

| Masalah | Dampak | Kebutuhan Sprint 4 |
|---|---|---|
| Wewenang Aslab dan Asprak tidak terpisah | Asprak dapat mengubah konfigurasi lab atau distribusi peserta di luar tugasnya | Role baru `aslab` dan pembatasan hak akses `asprak` di UI serta Firestore Rules |
| Input lab, praktikan, dan Asprak manual satu per satu | Penyiapan kelas setiap semester lambat dan rentan kesalahan | Tiga alur *single/bulk insert* terpisah, template CSV unduhan, dan review *ScrollView* interaktif |
| Tidak ada fitur pemindahan peserta dan Aslab antar-lab | Redistribusi memerlukan hapus-tambah manual | Fitur pindah praktikan dan Aslab antar-lab tanpa memindahkan jadwal praktikum |
| Tidak ada dashboard keberlangsungan lab dan keuangan denda | Aslab sulit memantau status lab, jadwal, riwayat, dan pemasukan denda | Dashboard Aslab realtime dengan filter hari, minggu, dan bulan |
| Tidak ada evaluasi keterlambatan dan denda | Kedisiplinan waktu tidak tercatat dan tidak ada tagihan otomatis | Perhitungan *grace period* terkonfigurasi, 1 tagihan nominal tetap per kejadian, dan aturan *excused absence* |
| Pembayaran denda belum terdigitalisasi | Verifikasi pembayaran manual dan rawan manipulasi status di klien | Integrasi Midtrans Sandbox (*client–server–gateway*) + verifikasi webhook backend |
| Tidak ada notifikasi dan riwayat pembayaran persisten | Praktikan tidak mengetahui tagihan baru atau status pembayaran setelah aplikasi ditutup | Push notification 3 event pembayaran + halaman riwayat pembayaran persisten |
| Tampilan antarmuka antarperan kurang seragam | Pengalaman pengguna belum matang untuk rilis akhir | Finalisasi antarmuka modern, konsisten, dan mudah digunakan semua peran |

---

## 3. Tujuan dan metrik keberhasilan

### 3.1 Tujuan

| Kode | Tujuan |
|---|---|
| G-01 | Aslab dapat mengelola data laboratorium (lokasi, koordinat, radius, batas keterlambatan), melakukan tiga jenis *single/bulk insert* terpisah dengan template dan review *ScrollView* interaktif, serta memindahkan praktikan dan Aslab antar-lab. |
| G-02 | Aslab dapat memantau jumlah lab dan praktikan, status praktikum, lokasi/waktu, jadwal berlangsung/mendatang, riwayat kegiatan, dan riwayat keuangan denda dengan filter hari, minggu, dan bulan. |
| G-03 | Asprak hanya mengelola sesi, presensi, dan izin pada kelas/lab tanggung jawabnya dengan sinkronisasi status sesi realtime ke Praktikan. |
| G-04 | Sistem menghitung keterlambatan berdasarkan *grace period*, membuat maksimal satu tagihan nominal tetap per kejadian terlambat, mempertahankan status kehadiran terpisah dari pelunasan denda, dan membebaskan denda bagi *excused absence*. |
| G-05 | Praktikan dapat membayar denda melalui Midtrans Sandbox lewat alur *client–server–payment gateway* yang terverifikasi webhook tanpa menyimpan *secret key* di aplikasi React Native. |
| G-06 | Praktikan menerima notifikasi push atas tagihan baru, pembayaran sukses, dan pembayaran gagal/butuh penyelesaian, serta dapat melihat riwayat pembayaran persisten. |
| G-07 | Seluruh peran memiliki antarmuka modern, konsisten, dan mudah digunakan. |

### 3.2 Metrik keberhasilan sprint

| Metrik | Target | Cara ukur |
|---|---|---|
| Alur demo utama | 4 dari 4 lulus | UAT dan demo |
| Pemisahan 3 fitur *bulk insert* | 3 layar/alur terpisah dan 3 template unduhan terpisah | UAT-ASLAB-03 sampai UAT-ASLAB-08 |
| Pembatasan akses Asprak | 0 celah akses manajemen lab atau distribusi peserta | UAT-ASPRAK-04 |
| Tagihan ganda per kejadian terlambat | 0 tagihan ganda | UAT-FINE-03 |
| Perubahan status kehadiran akibat bayar denda atau izin | 0 pelanggaran status kehadiran | UAT-FINE-04, UAT-FINE-05 |
| Kebocoran *secret key* Midtrans di aplikasi klien | 0 secret di kode/env publik klien | Audit kode dan UAT-PAY-07 |
| Perubahan status bayar tanpa webhook valid | 0 pembaruan status dari sisi klien | UAT-PAY-05, UAT-PAY-06 |
| Waktu terima notifikasi pembayaran | $\le 5$ detik setelah event terverifikasi | UAT-PNOT-01 sampai UAT-PNOT-03 |
| Persistensi riwayat pembayaran setelah tutup-buka aplikasi | 100% data tampil kembali | UAT-PNOT-05 |
| Kesalahan TypeScript dan lint | 0 error | `npx tsc --noEmit`, `npx expo lint` |
| Crash saat demo | 0 | Demo |

### 3.3 Non-goals

- Pemindahan jadwal praktikum tidak termasuk lingkup; fitur perpindahan hanya memindahkan praktikan dan Aslab antar-laboratorium.
- Pembayaran menggunakan uang asli (Midtrans Production) tidak diaktifkan; seluruh transaksi memakai Midtrans Sandbox.
- Penggabungan tiga entitas (*laboratorium*, *praktikan*, *Asprak*) ke dalam satu berkas *bulk insert* tunggal secara eksplisit tidak diizinkan.
- Pembayaran cicilan, pembayaran sebagian (*partial payment*), dan *refund* otomatis tidak didukung; satu tagihan dibayar penuh sesuai nominal tetap.
- Pengajuan izin oleh Praktikan tetap memakai alur Sprint 2–3 tanpa mengubah formulir pengajuan, hanya menyempurnakan dampak persetujuannya sebagai *excused absence* bebas denda.

---

## 4. Pengguna dan peran

| Peran | Kebutuhan utama | Hak akses Sprint 4 |
|---|---|---|
| **Aslab** *(Role baru)* | Mengelola laboratorium, konfigurasi lokasi/radius/keterlambatan, distribusi praktikan/Asprak, perpindahan, dan memantau dashboard operasional serta keuangan denda sesuai mata kuliah yang diampu | CRUD lab pada mata kuliah tanggung jawabnya, 3 jenis *single/bulk insert* terpisah + unduh template, transfer praktikan dan Aslab antar-lab, baca dashboard operasional & keuangan denda, baca seluruh sesi/presensi/tagihan lab kelolaannya |
| **Asprak** *(Penyempurnaan dari Asisten)* | Mengelola pelaksanaan sesi praktikum, presensi, dan izin pada kelas/lab yang ditugaskan | Baca kelas/jadwal/sesi yang ditugaskan (`asprakIds`), buka/tutup sesi realtime, pantau/kelola presensi, tinjau izin (*excused absence*). **Dilarang** mengelola distribusi praktikan atau konfigurasi seluruh lab |
| **Praktikan** | Melakukan presensi, memantau keterlambatan dan tagihan denda, membayar denda via Midtrans Sandbox, menerima notifikasi, dan melihat riwayat pembayaran | Presensi berbasis lokasi, baca tagihan & riwayat pembayaran sendiri, inisiasi pembayaran via backend API, kelola token push sendiri |
| **Admin** | Mengatur peran akun pengguna dan pengawasan sistem | Menetapkan peran `praktikan`, `asprak`, `aslab`, `admin`; mewarisi pengawasan sistem |

Kompatibilitas migrasi: akun lama dengan peran `asisten` dari Sprint 2–3 dipetakan aman sebagai `asprak` di lapisan aplikasi bila belum dimigrasikan di Firestore, sedangkan akun Aslab baru diberi peran eksplisit `aslab`.

---

## 5. Lingkup dan keputusan

### 5.1 Masuk lingkup

Prioritas: **P0** wajib demo, **P1** wajib sebelum rilis, **P2** opsional.

| Kebutuhan spesifikasi | Wujud Sprint 4 | Prioritas |
|---|---|---|
| Role baru Aslab & pembatasan Asprak | Pembaruan `UserRole`, guard rute, navigasi, dan `firestore.rules` | P0 |
| Manajemen lab (lokasi, koordinat, radius, batas keterlambatan) | CRUD lab oleh Aslab + konfigurasi `gracePeriodMinutes` dan `lateFineAmount` | P0 |
| 3 alur *single/bulk insert* terpisah (Lab per matkul, Praktikan ke lab, Asprak ke lab) | 3 layar terpisah + parser CSV + review *ScrollView* (accept/deny/edit/isi kosong) | P0 |
| Downloadable file template untuk 3 *bulk insert* | 3 tombol unduh template CSV (`template_laboratorium.csv`, `template_praktikan.csv`, `template_asprak.csv`) | P0 |
| Perpindahan praktikan dan Aslab antar-lab (tanpa pindah jadwal) | Layar transfer praktikan & Aslab antar-lab | P0 |
| Dashboard keberlangsungan lab & keuangan denda | Dashboard Aslab realtime dengan metrik, status lab, jadwal, riwayat kegiatan, keuangan denda, dan filter Hari/Minggu/Bulan | P0 |
| Pengelolaan sesi Asprak realtime | Layar kelas/jadwal/sesi terbatas tanggung jawab Asprak, buka/tutup sesi realtime, kelola presensi & izin | P0 |
| Perhitungan keterlambatan (*grace period*) & denda tetap | Evaluasi keterlambatan saat presensi, 1 tagihan per kejadian, `excused absence` bebas denda, bayar tidak ubah status hadir | P0 |
| Integrasi Payment Gateway Midtrans Sandbox | Backend API buat transaksi Snap + webhook verifikasi SHA-512 + UI bayar & status (`pending`/`success`/`failed`) | P0 |
| Notifikasi pembayaran & riwayat persisten | Push notification 3 event pembayaran + halaman riwayat pembayaran persisten di Firestore | P0 |
| Finalisasi antarmuka modern dan konsisten | Penyelarasan design token, komponen bersama, tab/menu, dan state UI lintas peran | P1 |

### 5.2 Keputusan penting

| Kode | Keputusan | Alasan | Konsekuensi |
|---|---|---|---|
| D-01 | Memisahkan peran secara eksplisit menjadi `aslab` dan `asprak` (dengan kompatibilitas baca untuk data lama `asisten`) | Memenuhi pemisahan wewenang manajemen lab vs pelaksanaan sesi praktikum | Guard rute, navigasi, dan `firestore.rules` harus memvalidasi peran spesifik |
| D-02 | Ketiga *bulk insert* (lab per matkul, praktikan ke lab, Asprak ke lab) dipisah sepenuhnya beserta 3 template unduhan | Mematuhi spesifikasi agar bukan satu unggahan gabungan dan menghindari skema rancu | Dibutuhkan 3 rute/layar, 3 template CSV, dan 3 fungsi simpan terpisah |
| D-03 | Format berkas *bulk insert* menggunakan CSV (`.csv`) yang kompatibel dengan Excel dan Google Sheets | Ringan diparsing di React Native tanpa dependensi berat dan mudah dibagikan sebagai template | Membutuhkan `expo-document-picker`, `expo-file-system`, dan `expo-sharing` |
| D-04 | Setiap baris hasil parsing *bulk insert* masuk ke *staging review* berbentuk *ScrollView* interaktif sebelum disimpan | Memungkinkan Aslab melakukan *accept/deny*, menyunting, dan melengkapi field kosong secara fleksibel per baris | Data belum ditulis ke Firestore sampai Aslab menekan simpan untuk baris berstatus `accepted` |
| D-05 | Perpindahan hanya memindahkan keanggotaan praktikan dan penugasan Aslab antar-lab tanpa memindahkan jadwal | Mematuhi batasan spesifikasi agar jadwal sesi tetap melekat pada lab asalnya | Riwayat sesi/presensi lama tetap utuh; keanggotaan aktif berpindah ke lab tujuan |
| D-06 | Konfigurasi `gracePeriodMinutes` dan `lateFineAmount` disimpan pada laboratorium dan di-*snapshot* ke dokumen sesi saat sesi dibuat/dibuka | Perubahan kebijakan di masa depan tidak merusak perhitungan sesi yang sudah berjalan | Sesi memiliki acuan keterlambatan dan nominal denda yang deterministik |
| D-07 | Dokumen tagihan memakai ID deterministik `fines/{sessionId}_{uid}` | Menjamin invarian tepat satu tagihan untuk setiap kejadian keterlambatan | Duplikasi tagihan dicegah secara struktural meskipun ada retry |
| D-08 | Pembuatan transaksi Midtrans dan penerima webhook dijalankan di Backend Server (Node.js/Express pada Heroku atau Cloud Functions) | Memenuhi pola *client–server–payment gateway*, menjaga *Server Key* tetap rahasia, dan tetap berjalan meskipun Firebase masih di paket Spark | Membutuhkan server HTTPS publik yang aktif agar webhook Midtrans dapat masuk |
| D-09 | Status tagihan hanya boleh diperbarui menjadi `success` atau `failed` oleh backend setelah verifikasi `signature_key` SHA-512 dari webhook Midtrans | Mencegah manipulasi status pembayaran dari sisi klien | Klien hanya menampilkan `pending` / *Menunggu verifikasi* hingga Firestore diperbarui oleh backend |
| D-10 | Antarmuka pembayaran menggunakan Midtrans Snap Sandbox di dalam `react-native-webview` (sudah tersedia sejak Sprint 3) | Mendukung seluruh metode pembayaran Sandbox (VA, QRIS, e-wallet) tanpa SDK native tambahan yang rentan konflik build | Perlu penanganan navigasi selesai/tutup WebView tanpa menganggap redirect sebagai bukti lunas |
| D-11 | Notifikasi pembayaran memperluas pipeline Expo Push Service Sprint 3 (worker Heroku / Cloud Functions) | Konsisten dengan infrastruktur push yang sudah teruji | Menambah 3 tipe event baru (`fine-created`, `payment-success`, `payment-failed`) dan kunci dedupe |

---

## 6. Alur utama

### 6.1 Alur A — Manajemen lab, tiga bulk insert terpisah, dan perpindahan oleh Aslab

1. Aslab masuk ke aplikasi dan membuka menu **Manajemen Lab**.
2. Aslab memilih satu mata kuliah lalu melakukan *single insert* atau **Bulk Insert Lab**: mengunduh `template_laboratorium.csv`, mengisi beberapa lab sekaligus, lalu mengunggah file CSV.
3. Setiap baris CSV muncul di dalam *ScrollView* interaktif. Aslab melengkapi kolom kosong (misalnya radius atau *grace period*), menyunting data, memilih **Accept** pada baris valid dan **Deny** pada baris yang ditolak, lalu menekan **Simpan Terpilih**.
4. Secara terpisah, Aslab membuka **Bulk Insert Praktikan** dan **Bulk Insert Asprak**, memilih laboratorium tujuan, mengunduh masing-masing template CSV, mengunggah berkas, meninjau setiap baris di *ScrollView*, dan menyimpan data yang diterima.
5. Aslab mengatur cakupan lokasi presensi (koordinat dan radius) serta batasan keterlambatan waktu (*grace period* dan nominal denda).
6. Aslab membuka menu **Pindah Lab** untuk memindahkan praktikan atau Aslab dari satu lab ke lab lainnya tanpa memindahkan jadwal praktikum.

### 6.2 Alur B — Dashboard keberlangsungan laboratorium dan keuangan denda

1. Aslab membuka tab **Dashboard**.
2. Dashboard membaca data jadwal, sesi, keanggotaan lab, presensi, dan tagihan denda secara realtime dari Firestore.
3. Dashboard menampilkan jumlah laboratorium dan praktikan, status kegiatan praktikum pada setiap lab, informasi lokasi dan waktu pelaksanaan, jadwal sedang berlangsung dan mendatang, riwayat kegiatan laboratorium, serta riwayat keuangan denda praktikum.
4. Aslab mengganti filter periode antara **Hari**, **Minggu**, dan **Bulan** untuk melihat ringkasan dan daftar terstruktur sesuai rentang waktu terpilih.

### 6.3 Alur C — Pengelolaan sesi Asprak, perhitungan keterlambatan, dan izin bebas denda

1. Asprak masuk dan melihat hanya daftar kelas, jadwal, dan sesi yang menjadi tanggung jawabnya.
2. Asprak membuka sesi praktikum; status sesi berubah `scheduled -> open` secara realtime di aplikasi Praktikan.
3. **Praktikan A** melakukan presensi di dalam radius sebelum atau tepat pada akhir *grace period* ($t_{\text{presensi}} \le t_{\text{mulai}} + \text{gracePeriod}$) -> dicatat `present_on_time`, tanpa tagihan denda.
4. **Praktikan B** melakukan presensi melewati akhir *grace period* ($t_{\text{presensi}} > t_{\text{mulai}} + \text{gracePeriod}$) -> dicatat `present_late`, sistem menerbitkan tepat satu tagihan denda nominal tetap (`fines/{sessionId}_{uid}`) terhubung ke praktikan, sesi, dan catatan presensi, serta mengirim push notification tagihan baru.
5. **Praktikan C** mengajukan izin dan disetujui Asprak -> dicatat sebagai `excused` (tidak hadir dengan izin), tidak diubah menjadi hadir, dan dibebaskan dari denda keterlambatan.
6. Asprak menutup sesi (`open -> closed`) setelah kegiatan selesai; status langsung tersinkronisasi ke aplikasi Praktikan.

### 6.4 Alur D — Pembayaran denda Midtrans Sandbox, webhook, notifikasi, dan riwayat persisten

```mermaid
sequenceDiagram
    participant P as Praktikan (RN App)
    participant BE as Backend Server
    participant MT as Midtrans Sandbox
    participant FS as Cloud Firestore
    participant PS as Expo Push

    P->>FS: Listener daftar tagihan (unpaid)
    P->>BE: POST /api/payments/create (fineId, Firebase ID Token)
    BE->>FS: Verifikasi pemilik tagihan & status belum lunas
    BE->>MT: POST Snap API (Server Key, order_id, gross_amount)
    MT-->>BE: snap_token + redirect_url
    BE->>FS: Tulis paymentTransactions (pending) & update fine (pending)
    BE-->>P: Kembalikan redirect_url & orderId
    P->>MT: Buka Snap WebView & bayar di Sandbox
    MT->>BE: POST /api/payments/midtrans-webhook (payload + signature_key)
    BE->>BE: Verifikasi SHA-512 signature_key
    BE->>FS: Transaksi update paymentTransactions & fines (success/failed)
    Note over FS: attendance.attendanceStatus TIDAK berubah
    BE->>PS: Kirim push notification (payment-success / payment-failed)
    PS-->>P: Notifikasi status pembayaran
    FS-->>P: Realtime update status tagihan & riwayat persisten
```

---

## 7. Kebutuhan produk

### 7.1 Manajemen laboratorium oleh Aslab (Role baru)

Aslab memiliki kewenangan mengelola laboratorium dan distribusi peserta sesuai mata kuliah yang menjadi tanggung jawabnya:

- **Kelola data laboratorium:** tambah, ubah, dan nonaktifkan laboratorium meliputi nama, kode, mata kuliah (`courseId`), gedung, lantai, ruang, lokasi/koordinat (`latitude`, `longitude`), cakupan lokasi presensi (`radiusMeters`, rentang 10–500 m), batasan keterlambatan waktu (`gracePeriodMinutes`, rentang 0–120 menit), dan nominal denda tetap (`lateFineAmount`, rentang Rp1.000–Rp500.000).
- **Tiga fitur *single/bulk insert* yang dipisah:**
  1. **Insert Laboratorium berdasarkan satu mata kuliah:** Aslab memilih 1 mata kuliah terlebih dahulu, lalu memilih *Single Insert* atau *Bulk Insert* untuk membuat beberapa lab sekaligus pada mata kuliah tersebut.
  2. **Insert Praktikan ke laboratorium tertentu:** Aslab memilih 1 laboratorium tujuan, lalu memilih *Single Insert* atau *Bulk Insert* untuk memasukkan praktikan.
  3. **Insert Asprak ke laboratorium tertentu:** Aslab memilih 1 laboratorium tujuan, lalu memilih *Single Insert* atau *Bulk Insert* untuk menugaskan Asprak.
  - Ketiga alur *bulk insert* dipisahkan penuh; tidak ada satu unggahan gabungan yang mencakup ketiganya.
- **Downloadable file template untuk masing-masing *bulk insert*:**
  - `template_laboratorium.csv`: `code,name,building,floor,room,latitude,longitude,radiusMeters,gracePeriodMinutes,lateFineAmount`
  - `template_praktikan.csv`: `nim,name,email`
  - `template_asprak.csv`: `nim,name,email`
- **Daftar pratinjau *ScrollView* interaktif untuk *bulk insert*:**
  - Setiap baris CSV dikonversi menjadi item kartu dalam *ScrollView*.
  - Setiap item menampilkan status kelengkapan (valid / ada field kosong / error format).
  - Aslab dapat menekan **Accept** (ikut disimpan), **Deny** (dilewati), atau **Edit** (mengubah data dan mengisi kolom yang masih kosong langsung di baris tersebut).
  - Baris yang masih memiliki kolom wajib kosong tidak dapat di-**Accept** sebelum dilengkapi.
  - Tombol **Simpan Data Diterima** hanya menulis baris berstatus `accepted` dan menampilkan ringkasan jumlah berhasil dan gagal.
- **Perpindahan praktikan dan Aslab antar-laboratorium:**
  - Memindahkan satu atau beberapa praktikan dari Lab asal ke Lab tujuan.
  - Memindahkan penugasan Aslab dari Lab asal ke Lab tujuan.
  - Tidak ada fitur perpindahan jadwal praktikum; sesi yang sudah dijadwalkan tetap berada di laboratorium asalnya.

### 7.2 Dashboard keberlangsungan laboratorium

Dashboard Aslab bersumber realtime dari koleksi `laboratories`, `labMemberships`, `sessions`, `attendance`, `fines`, dan `paymentTransactions` di Firestore:

- **Filter periode:** pilihan **Hari**, **Minggu**, dan **Bulan** dengan navigasi rentang waktu dalam zona WIB (`Asia/Jakarta`).
- **Ringkasan utama (KPI):**
  - Jumlah laboratorium aktif yang dikelola Aslab.
  - Jumlah praktikan terdistribusi pada laboratorium kelolaan.
  - Jumlah sesi berlangsung, terjadwal, dan selesai pada periode filter.
  - Total nominal keuangan denda lunas (`success`) dan total tagihan belum lunas (`unpaid`/`pending`) pada periode filter.
- **Status kegiatan per laboratorium:** setiap kartu lab menampilkan nama lab, status realtime (**Sedang Berlangsung**, **Akan Datang**, **Tidak Ada Sesi**), lokasi (gedung/ruang), dan waktu pelaksanaan.
- **Jadwal praktikum:** daftar terpisah atau terlabel untuk jadwal yang **Sedang Berlangsung** dan **Akan Datang** sesuai filter periode.
- **Riwayat kegiatan laboratorium:** daftar sesi berstatus `closed` dalam periode filter beserta ringkasan hadir tepat waktu, terlambat, dan izin (*excused*).
- **Riwayat keuangan denda praktikum:** daftar denda/pembayaran dalam periode filter (nama praktikan, NIM, sesi, tanggal tagihan, nominal, waktu bayar, status) beserta subtotal pemasukan terverifikasi.

### 7.3 Pengelolaan sesi oleh Asprak

- **Daftar kelas, jadwal, dan sesi tanggung jawab:** Asprak hanya melihat data yang terhubung ke penugasannya (`asprakIds` memuat UID Asprak).
- **Buka dan tutup sesi realtime:** Asprak membuka sesi saat praktikum dimulai (`scheduled -> open`) dan menutup sesi setelah selesai (`open -> closed`). Perubahan status langsung tercermin di aplikasi Praktikan melalui listener Firestore.
- **Pantau dan kelola presensi:** melihat daftar kehadiran realtime dengan pembeda status **Hadir Tepat Waktu**, **Hadir Terlambat**, **Izin (Bebas Denda)**, dan **Belum Hadir**, serta meninjau permohonan izin.
- **Pembatasan kewenangan:** Asprak tidak dapat mengakses manajemen konfigurasi seluruh laboratorium, *bulk insert*, transfer praktikan/Aslab, maupun dashboard keuangan laboratorium. Pembatasan ditegakkan pada navigasi UI dan `firestore.rules`.

### 7.4 Perhitungan keterlambatan dan pengelolaan denda

Aturan evaluasi keterlambatan menggunakan zona waktu `Asia/Jakarta` (WIB):

$$t_{\text{batas}} = t_{\text{mulai}} + \text{gracePeriodMinutes}$$

- Jika $t_{\text{presensi}} \le t_{\text{batas}}$ -> status kehadiran **`present_on_time`** (Tepat Waktu), tanpa denda.
- Jika $t_{\text{presensi}} > t_{\text{batas}}$ -> status kehadiran **`present_late`** (Terlambat), selisih keterlambatan dihitung dalam menit ($\lceil (t_{\text{presensi}} - t_{\text{batas}}) / 60 \text{ detik} \rceil$) dan sistem menerbitkan satu tagihan denda.

Ketentuan wajib:

- Durasi toleransi (`gracePeriodMinutes`) dan nominal denda tetap (`lateFineAmount`) dapat dikonfigurasi Aslab sesuai kebijakan praktikum.
- Denda menggunakan **nominal tetap** per kejadian keterlambatan, bukan kelipatan menit.
- Setiap kejadian keterlambatan hanya boleh menghasilkan **satu tagihan** dengan ID dokumen deterministik `fines/{sessionId}_{uid}`.
- Tagihan wajib terhubung dengan `userId` (identitas praktikan), `sessionId` (sesi), dan `attendanceId` (catatan presensi).
- **Pembayaran denda tidak mengubah status kehadiran:** ketika `fines.status` menjadi `success`, `attendance.attendanceStatus` harus tetap `present_late`.
- **Izin disetujui (*excused absence*):** ketika Asprak menyetujui permohonan izin (`permissionRequests.status = 'approved'`), sistem mencatat dokumen presensi/rekap dengan `attendanceStatus = 'excused'` dan `fineId = null`. Keputusan izin **tidak boleh** mengubah status menjadi hadir dan **membebaskan** praktikan dari denda keterlambatan.

### 7.5 Integrasi Payment Gateway (Midtrans Sandbox)

Seluruh transaksi pembayaran mengikuti arsitektur **Client -> Backend Server -> Midtrans Sandbox -> Webhook Backend -> Firestore -> Client**:

- **Daftar tagihan dan rincian denda:** Praktikan melihat semua tagihan denda beserta sesi, tanggal, keterlambatan, nominal, dan status (`unpaid`, `pending`, `success`, `failed`).
- **Pembuatan transaksi melalui backend:**
  - Aplikasi mengirim permintaan `POST /api/payments/create` dengan header `Authorization: Bearer <Firebase_ID_Token>` dan body `{ fineId }`.
  - Backend memverifikasi token Firebase, memastikan `fine.userId === uid`, memastikan `fine.status !== 'success'`, lalu memanggil Midtrans Snap Sandbox API menggunakan `MIDTRANS_SERVER_KEY`.
  - Backend menyimpan `paymentTransactions/{orderId}` berstatus `pending`, memperbarui `fines/{fineId}` menjadi `pending` + `latestOrderId`, lalu mengembalikan `snapRedirectUrl` dan `orderId`.
- **Pengarahan ke halaman pembayaran:** aplikasi membuka `snapRedirectUrl` pada layar WebView Midtrans Snap Sandbox sehingga Praktikan dapat memilih metode pembayaran (Virtual Account, QRIS, GoPay/ShopeePay Sandbox, dsb.) dan mensimulasikan pembayaran di Midtrans Sandbox Simulator.
- **Penanganan respons dan verifikasi callback/webhook:**
  - Midtrans mengirim HTTP POST ke endpoint backend `POST /api/payments/midtrans-webhook`.
  - Backend wajib memverifikasi integritas payload menggunakan rumus Midtrans:
    $$\text{expectedSignature} = \text{SHA512}(\text{order\_id} + \text{status\_code} + \text{gross\_amount} + \text{MIDTRANS\_SERVER\_KEY})$$
  - Jika `signature_key` tidak cocok, backend menolak dengan `403 Forbidden` dan tidak mengubah database.
  - Pemetaan status Midtrans ke status sistem:
    - `settlement` atau `capture` (dengan `fraud_status == 'accept'`) -> **`success`**
    - `pending` -> **`pending`**
    - `deny`, `cancel`, `expire`, `failure` -> **`failed`**
  - Backend memperbarui `paymentTransactions/{orderId}` dan `fines/{fineId}` secara atomik dalam transaksi Firestore.
  - Respons redirect WebView di sisi klien **tidak boleh** dipakai untuk menetapkan status `success`; klien hanya menampilkan status *Menunggu verifikasi pembayaran* sampai listener Firestore menerima perubahan dari backend.
- **Keamanan rahasia:** `MIDTRANS_SERVER_KEY` tidak boleh ada di kode React Native, `app.json`, maupun variabel `EXPO_PUBLIC_*`.

### 7.6 Notifikasi dan riwayat pembayaran

#### Peristiwa notifikasi pembayaran

Memanfaatkan layanan notifikasi Sprint 3 (`expo-notifications`, `NotificationProvider`, token `users/{uid}.expoPushToken`, channel Android `praktikum`, dan log `notificationLogs`):

| Peristiwa | Pemicu | Penerima | Isi | Deep link `url` |
|---|---|---|---|---|
| Tagihan denda baru dibuat | Dokumen `fines/{fineId}` dibuat | `fines.userId` | Judul sesi, menit terlambat, nominal denda, ajakan bayar | `/praktikan/tagihan/{fineId}` |
| Pembayaran berhasil | Webhook memverifikasi status menjadi `success` | `fines.userId` | Konfirmasi lunas, nama sesi, nominal, waktu transaksi | `/praktikan/riwayat-pembayaran` |
| Pembayaran gagal / butuh penyelesaian | Webhook memverifikasi status `failed` atau transaksi `pending` butuh penyelesaian | `fines.userId` | Nama sesi, status (`Gagal`/`Menunggu Penyelesaian`), ajakan bayar ulang | `/praktikan/tagihan/{fineId}` |

Kontrak payload mengikuti Sprint 3:

```json
{
  "title": "Pembayaran denda berhasil",
  "body": "Denda Basis Data sebesar Rp10.000 telah terverifikasi pada 27 Nov 2026 pukul 09.15 WIB.",
  "data": {
    "type": "payment-success",
    "fineId": "S1_uid123",
    "orderId": "FINE-S1-1732673700",
    "url": "/praktikan/riwayat-pembayaran"
  }
}
```

`type` baru yang ditambahkan: `fine-created`, `payment-success`, `payment-failed`.

#### Halaman riwayat pembayaran

- Menampilkan daftar seluruh transaksi pembayaran milik Praktikan terurut terbaru.
- Field wajib per kartu riwayat:
  1. Informasi sesi (judul praktikum & kelas/tanggal sesi)
  2. Tanggal tagihan (`fineCreatedAt`)
  3. Nominal denda (`amount`, format `Rp10.000`)
  4. Waktu transaksi (`transactionTime` / `createdAt`, format WIB)
  5. Status pembayaran (`Pending`, `Berhasil`, `Gagal`) dengan badge teks dan ikon
- Data diambil dari Firestore sehingga **tetap tersedia secara persisten** setelah aplikasi ditutup total dan dibuka kembali.

### 7.7 Finalisasi antarmuka (UI/UX)

- Standarisasi komponen kartu, tombol, input, badge status, dan tab navigasi di `src/theme/**` dan `src/components/**`.
- Konsistensi tata letak lintas peran (Aslab, Asprak, Praktikan) pada tema terang dan gelap.
- Setiap status selalu menyertakan teks (tidak hanya warna) dan seluruh target sentuh minimal 44 px.
- Setiap layar menyediakan state *loading*, *empty*, dan *error* yang konsisten dan dapat ditindaklanjuti.

---

## 8. Pengalaman pengguna per layar

### 8.1 Rute baru dan perubahan

| Rute | Status | Peran | Isi | Pemilik |
|---|---|---|---|---|
| `/(aslab)/dashboard` | Baru | Aslab | Dashboard keberlangsungan lab & keuangan denda (filter Hari/Minggu/Bulan) | Dev 3 |
| `/(aslab)/lab` | Baru | Aslab | Daftar lab kelolaan, akses tambah tunggal, 3 bulk insert terpisah, dan transfer | Dev 1 |
| `/aslab/lab/baru`, `/aslab/lab/[id]` | Baru | Aslab | Form kelola lab (lokasi, koordinat, radius, *grace period*, nominal denda) | Dev 1 |
| `/aslab/bulk/lab` | Baru | Aslab | Bulk insert lab berdasarkan 1 mata kuliah + unduh template + review *ScrollView* | Dev 1 |
| `/aslab/bulk/praktikan` | Baru | Aslab | Bulk insert praktikan ke lab tertentu + unduh template + review *ScrollView* | Dev 1 |
| `/aslab/bulk/asprak` | Baru | Aslab | Bulk insert Asprak ke lab tertentu + unduh template + review *ScrollView* | Dev 1 |
| `/aslab/transfer` | Baru | Aslab | Pindah praktikan dan Aslab antar-lab (tanpa pindah jadwal) | Dev 1 |
| `/(asprak)/sesi`, `/asprak/sesi/[id]` | Ubah | Asprak | Daftar kelas/jadwal/sesi tanggung jawab, buka/tutup sesi realtime, kelola presensi & izin | Dev 2 |
| `/praktikan/presensi/[id]` | Ubah | Praktikan | Indikator *grace period*, status tepat waktu/terlambat, dan informasi tagihan denda | Dev 2 |
| `/(praktikan)/tagihan` | Baru | Praktikan | Tab/layar daftar tagihan denda dan navigasi ke riwayat pembayaran | Dev 4 |
| `/praktikan/tagihan/[id]` | Baru | Praktikan | Rincian tagihan denda + tombol **Bayar Sekarang** | Dev 4 |
| `/praktikan/pembayaran/snap` | Baru | Praktikan | WebView Midtrans Snap Sandbox + status verifikasi webhook | Dev 4 |
| `/praktikan/riwayat-pembayaran` | Baru | Praktikan | Riwayat pembayaran persisten | Dev 4 |
| `src/screens/shared/**`, `src/theme/**` | Ubah | Semua | Finalisasi antarmuka modern & konsisten | Dev 3 |

### 8.2 Layar Bulk Insert & Review ScrollView (Aslab)

1. Pemilih target: **Mata Kuliah** (untuk Bulk Lab) atau **Laboratorium** (untuk Bulk Praktikan dan Bulk Asprak).
2. Bar aksi berkas: tombol **Unduh Template CSV** dan tombol **Pilih File CSV**.
3. Ringkasan staging: total baris, jumlah *Accepted*, jumlah *Perlu Dilengkapi*, dan jumlah *Denied*.
4. Daftar data dalam **`ScrollView`**: setiap baris ditampilkan sebagai kartu yang dapat di-**Edit** inline (termasuk mengisi kolom kosong), di-**Accept**, atau di-**Deny**.
5. Footer aksi: tombol **Simpan Data Diterima** yang hanya memproses baris `accepted`.

### 8.3 Dashboard Aslab

1. Header + kontrol filter **Hari | Minggu | Bulan** dan rentang tanggal WIB.
2. Grid KPI 2x2: **Jumlah Lab**, **Jumlah Praktikan**, **Sesi Periode Ini**, dan **Keuangan Denda Terverifikasi (Rp)**.
3. Daftar **Status Laboratorium** (lokasi, status realtime, waktu pelaksanaan).
4. Daftar **Jadwal Sedang Berlangsung & Akan Datang**.
5. Daftar **Riwayat Kegiatan Laboratorium** dan **Riwayat Keuangan Denda**.

### 8.4 Layar Asprak

- Navigasi terbatas hanya pada **Sesi Saya**, **Jadwal**, **Peta**, **Izin**, dan **Profil** (tanpa menu Manajemen Lab, Bulk Insert, Transfer, maupun Dashboard Keuangan).
- Detail sesi menampilkan tombol **Buka Sesi** / **Tutup Sesi**, statistik tepat waktu/terlambat/izin, dan daftar presensi realtime.
- Peninjauan izin menegaskan bahwa izin disetujui dicatat sebagai **Izin — Tidak Hadir (Bebas Denda)**.

### 8.5 Layar Tagihan, Pembayaran Midtrans, dan Riwayat (Praktikan)

- **Daftar Tagihan:** menampilkan judul sesi, tanggal, durasi terlambat, nominal, dan badge status (`Belum Dibayar`, `Pending`, `Berhasil`, `Gagal`).
- **Detail Tagihan:** rincian waktu presensi, batas toleransi, nominal tetap, keterangan bahwa pembayaran tidak mengubah status kehadiran, serta tombol **Bayar Sekarang**.
- **Midtrans Snap WebView:** memuat `snapRedirectUrl`; saat selesai/ditutup menampilkan status *Menunggu verifikasi dari server* dan otomatis memperbarui tampilan saat listener Firestore menerima pembaruan webhook.
- **Riwayat Pembayaran:** menampilkan sesi, tanggal tagihan, nominal, waktu transaksi WIB, metode pembayaran, dan status (`Pending`, `Berhasil`, `Gagal`).

---

## 9. Arsitektur dan integrasi

### 9.1 Gambaran arsitektur

```mermaid
flowchart LR
    subgraph Client["Aplikasi Expo (React Native)"]
        UI["Layar Expo Router\n(Aslab / Asprak / Praktikan)"]
        Hook["Hooks & Services"]
        CSV["CSV Parser & File Sharing"]
        WV["WebView (Peta & Midtrans Snap)"]
        Notif["expo-notifications"]
    end

    subgraph Firebase["Firebase"]
        Auth["Authentication"]
        FS[("Cloud Firestore")]
    end

    subgraph Backend["Backend Server (Node.js / Express\nHeroku atau Cloud Functions)"]
        PayAPI["Payment API\nPOST /api/payments/create"]
        WH["Webhook Handler\nPOST /api/payments/midtrans-webhook"]
        Worker["Notification Worker / Trigger"]
    end

    MT["Midtrans Sandbox API\n(Snap + Webhook)"]
    Push["Expo Push Service"]

    UI --> Hook
    UI --> CSV
    UI --> WV
    Hook --> Auth
    Hook --> FS
    Hook -->|Firebase ID Token| PayAPI
    PayAPI -->|MIDTRANS_SERVER_KEY| MT
    PayAPI --> FS
    WV <--> MT
    MT -->|Signed Webhook| WH
    WH --> FS
    WH --> Worker
    FS --> Worker
    Worker --> Push
    Push --> Notif
```

### 9.2 Lapisan aplikasi

| Lapisan | Tanggung jawab | Contoh |
|---|---|---|
| Layar | Tampilan, navigasi, state UI | `dashboard-screen.tsx`, `bulk-lab-screen.tsx`, `tagihan-screen.tsx` |
| Hook | Listener realtime, filter periode, state staging bulk, state bayar | `useAslabDashboard`, `useBulkStaging`, `useMyFines` |
| Service | Akses Firestore, panggil Backend Payment API, buat template CSV | `bulk-insert-service.ts`, `transfer-service.ts`, `fine-service.ts`, `payment-service.ts` |
| Fungsi murni | Perhitungan keterlambatan, parser/validator CSV, agregator dashboard | `lateness.ts`, `csv-bulk.ts`, `dashboard-aggregator.ts` |
| Backend Server | Pembuatan transaksi Midtrans, verifikasi SHA-512 webhook, pengiriman push | `payments.ts`, `midtrans-webhook.ts`, `worker.ts` |

Aturan: layar tidak mengimpor `firebase/firestore` secara langsung dan tidak memanggil Midtrans API secara langsung.

### 9.3 Mengapa Backend Server wajib untuk Midtrans

- **Kerahasiaan kredensial:** `MIDTRANS_SERVER_KEY` hanya disimpan di environment backend, tidak pernah masuk ke bundle React Native.
- **Verifikasi status yang sah:** status pembayaran tidak ditentukan oleh redirect WebView di klien, melainkan hanya oleh callback/webhook Midtrans yang lolos verifikasi `signature_key` SHA-512 di backend.
- **Kompatibilitas paket Firebase:** backend Express/Node.js (sejalan dengan worker Heroku dari Sprint 3) dapat dideploy pada Heroku/Render/Railway meskipun Firebase tetap berada di paket Spark, atau langsung menggunakan Cloud Functions v2 bila paket Blaze aktif.

### 9.4 Realtime

| Data | Listener | Konsumen |
|---|---|---|
| Laboratorium & keanggotaan | `listenLaboratories`, `listenLabMemberships` | Manajemen Lab, Transfer, Dashboard Aslab |
| Sesi Asprak / Praktikan | `listenSessionsByAsprak`, `listenSession` | Layar Sesi Asprak, Halaman Presensi |
| Presensi sesi | `listenSessionAttendance` | Detail Sesi Asprak, Dashboard Aslab |
| Tagihan denda praktikan | `listenMyFines(uid)` | Daftar Tagihan, Detail Tagihan |
| Riwayat transaksi praktikan | `listenMyPaymentTransactions(uid)` | Riwayat Pembayaran |
| Tagihan & transaksi lab | `listenDashboardFines` | Dashboard Keuangan Aslab |

Semua listener wajib dibersihkan saat layar unmount/blur.

### 9.5 Platform

| Platform | Manajemen Lab & Bulk | Dashboard | Presensi & Denda | Midtrans Snap | Push |
|---|---|---|---|---|---|
| Android *(target utama)* | Ya | Ya | Ya | Ya (WebView) | Ya (FCM V1) |
| iOS *(best-effort)* | Ya | Ya | Ya | Ya (WebView) | Ya bila APNs aktif |
| Web *(fallback)* | Ya (input/unduh browser) | Ya | Ya | Ya (buka tab/iframe) | Tidak didukung |

### 9.6 Dependensi baru

| Paket | Lokasi | Fungsi |
|---|---|---|
| `expo-document-picker` | Aplikasi Expo | Memilih file CSV untuk 3 fitur *bulk insert* |
| `expo-file-system` | Aplikasi Expo | Menulis file template CSV dan membaca berkas unggahan |
| `expo-sharing` | Aplikasi Expo | Mengunduh/membagikan file template CSV |
| `express`, `cors` | Backend (`functions/` atau `server/`) | HTTP API buat transaksi Midtrans dan endpoint webhook |

`react-native-webview`, `expo-location`, `expo-notifications`, dan `firebase-admin` sudah terpasang sejak Sprint 3. Pemanggilan Midtrans Snap Sandbox API di backend memakai `fetch` HTTPS resmi dengan autentikasi Basic (`Server Key`) atau `midtrans-client`.

---

## 10. Model data dan kontrak

Hubungan utama antarkoleksi:

```mermaid
erDiagram
    courses ||--o{ laboratories : "courseId"
    laboratories ||--o{ labMemberships : "laboratoryId"
    users ||--o{ labMemberships : "userId"
    laboratories ||--o{ sessions : "laboratoryId"
    classes ||--o{ sessions : "classId"
    sessions ||--o{ attendance : "sessionId"
    users ||--o{ attendance : "userId"
    attendance ||--o| fines : "attendanceId"
    sessions ||--o{ fines : "sessionId"
    users ||--o{ fines : "userId"
    fines ||--o{ paymentTransactions : "fineId"
    sessions ||--o{ permissionRequests : "sessionId"
    users ||--o{ permissionRequests : "userId"
```

### 10.1 Koleksi baru

#### `courses/{courseId}`

```ts
interface Course {
  id: string;
  code: string;        // mis. IF201
  name: string;        // mis. Basis Data
  semester: string;    // mis. 2026/2027-Ganjil
  aslabIds: string[];  // UID Aslab penanggung jawab mata kuliah
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

#### `labMemberships/{laboratoryId}_{userId}`

```ts
interface LabMembership {
  id: string;          // "{laboratoryId}_{userId}"
  laboratoryId: string;
  courseId: string;
  userId: string;
  userName: string;
  userNim: string;
  userEmail: string;
  memberRole: 'praktikan' | 'asprak' | 'aslab';
  isActive: boolean;
  assignedBy: string;  // UID Aslab
  assignedAt: Timestamp;
  updatedAt: Timestamp;
}
```

#### `fines/{sessionId}_{userId}`

```ts
type FinePaymentStatus = 'unpaid' | 'pending' | 'success' | 'failed';

interface Fine {
  id: string;          // "{sessionId}_{userId}"
  userId: string;
  userName: string;
  userNim: string;
  sessionId: string;
  sessionTitle: string;
  sessionDate: string; // YYYY-MM-DD
  classId: string;
  laboratoryId: string;
  attendanceId: string; // "{sessionId}_{userId}"
  lateMinutes: number;
  amount: number;      // nominal tetap (IDR)
  status: FinePaymentStatus;
  latestOrderId: string | null;
  paidAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

#### `paymentTransactions/{orderId}`

```ts
type PaymentStatus = 'pending' | 'success' | 'failed';

interface PaymentTransaction {
  orderId: string;     // mis. "FINE-{hash}-{timestamp}"
  fineId: string;
  userId: string;
  sessionId: string;
  sessionTitle: string;
  fineCreatedAt: Timestamp;
  amount: number;
  status: PaymentStatus;
  paymentType: string | null;
  midtransTransactionId: string | null;
  midtransTransactionStatus: string | null;
  snapToken: string;
  snapRedirectUrl: string;
  transactionTime: Timestamp | null;
  webhookVerifiedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### 10.2 Perubahan koleksi lama

| Koleksi | Field baru / perubahan | Aturan |
|---|---|---|
| `users` | `role: 'praktikan' \| 'asprak' \| 'aslab' \| 'admin'` | Peran baru `aslab` dan `asprak`; data lama `asisten` dipetakan kompatibel ke `asprak` |
| `laboratories` | `courseId`, `aslabIds`, `gracePeriodMinutes`, `lateFineAmount` | Dikelola Aslab; `gracePeriodMinutes` 0–120 (default 15), `lateFineAmount` 1.000–500.000 |
| `sessions` | `asprakIds`, `gracePeriodMinutes`, `lateFineAmount`, `openedAt` | Snapshot kebijakan keterlambatan saat sesi dibuat/dibuka; `asprakIds` menentukan akses Asprak |
| `attendance` | `attendanceStatus: 'present_on_time' \| 'present_late' \| 'excused'`, `lateMinutes`, `gracePeriodMinutes`, `fineId` | Bayar denda tidak mengubah `attendanceStatus`; izin disetujui menulis `excused` dengan `fineId: null` |
| `notificationLogs` | Tambahan `eventType`: `'fine-created' \| 'payment-success' \| 'payment-failed'` | Dedupe dan audit notifikasi pembayaran |

### 10.3 Kontrak API Backend dan Webhook

#### 1. Buat transaksi pembayaran — `POST /api/payments/create`

Header wajib: `Authorization: Bearer <Firebase_ID_Token>`

```ts
type CreatePaymentRequest = {
  fineId: string;
};

type CreatePaymentResponse = {
  orderId: string;
  fineId: string;
  amount: number;
  status: 'pending';
  snapToken: string;
  snapRedirectUrl: string;
};
```

Kode error: `401` (`UNAUTHENTICATED`), `403` (`NOT_FINE_OWNER`), `404` (`FINE_NOT_FOUND`), `409` (`FINE_ALREADY_PAID`), `502` (`MIDTRANS_ERROR`).

#### 2. Webhook Midtrans — `POST /api/payments/midtrans-webhook`

Menerima payload standar Midtrans (`order_id`, `status_code`, `gross_amount`, `signature_key`, `transaction_status`, `fraud_status`, `payment_type`, `transaction_id`, `transaction_time`).

- Verifikasi wajib: `SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY) === signature_key`.
- Jika signature tidak valid -> `403 Forbidden`.
- Jika valid -> transaksi atomik Firestore memperbarui `paymentTransactions/{orderId}` dan `fines/{fineId}`, lalu memicu pengiriman notifikasi `payment-success` atau `payment-failed`, dan mengembalikan `200 OK`.

### 10.4 Kontrak tipe klien

```ts
export type UserRole = 'praktikan' | 'asprak' | 'aslab' | 'admin';

export type BulkInsertKind = 'laboratories' | 'praktikan' | 'asprak';

export type BulkRowDecision = 'pending' | 'accepted' | 'denied';

export interface BulkStagingRow<T> {
  rowIndex: number;
  data: T;
  missingFields: string[];
  validationErrors: string[];
  decision: BulkRowDecision;
}

export type DashboardPeriodFilter = 'day' | 'week' | 'month';

export type AttendanceStatus = 'present_on_time' | 'present_late' | 'excused';

export type PaymentCreateResult =
  | { ok: true; orderId: string; snapRedirectUrl: string; snapToken: string }
  | {
      ok: false;
      code:
        | 'UNAUTHENTICATED'
        | 'FINE_NOT_FOUND'
        | 'NOT_FINE_OWNER'
        | 'FINE_ALREADY_PAID'
        | 'NETWORK'
        | 'MIDTRANS_ERROR'
        | 'UNKNOWN';
      message: string;
    };
```

### 10.5 Invarian data

- ID dokumen tagihan selalu `fines/{sessionId}_{uid}`; tidak boleh ada lebih dari satu tagihan untuk kejadian keterlambatan yang sama.
- `fines.attendanceId` selalu merujuk `attendance/{sessionId}_{uid}` dan `fines.userId` cocok dengan pemilik presensi.
- `fines.status` dan `paymentTransactions.status` hanya boleh ditulis/diubah menjadi `success` atau `failed` oleh Admin SDK di backend.
- `attendance.attendanceStatus` tidak boleh berubah akibat pelunasan denda (`present_late` tetap `present_late`).
- Persetujuan izin (`permissionRequests.status == 'approved'`) menulis `attendanceStatus = 'excused'` dan tidak pernah membuat dokumen `fines`.
- Perpindahan praktikan atau Aslab hanya memperbarui `labMemberships` (dan `enrollments` terkait bila diperlukan), tidak mengubah `sessions.laboratoryId` atau jadwal sesi.

---

## 11. Aturan bisnis

| Kode | Aturan | Ditegakkan di |
|---|---|---|
| BR-01 | Hanya peran `aslab` (atau `admin`) yang boleh mengelola data lab, melakukan 3 bulk insert, dan memindahkan praktikan/Aslab | UI Guard + Firestore Rules |
| BR-02 | Ketiga fitur bulk insert (lab per matkul, praktikan ke lab, Asprak ke lab) wajib terpisah beserta template masing-masing | Layar + Service |
| BR-03 | Baris bulk insert dengan field wajib kosong tidak boleh di-`accept` atau disimpan sebelum dilengkapi Aslab | Validator Staging UI + Service |
| BR-04 | Perpindahan hanya berlaku untuk praktikan dan Aslab antar-lab; jadwal praktikum tidak dipindahkan | Transfer Service |
| BR-05 | Dashboard Aslab wajib mendukung filter `day`, `week`, dan `month` berdasarkan data Firestore dalam zona WIB | Agregator Dashboard |
| BR-06 | Asprak hanya melihat dan membuka/menutup sesi pada kelas/lab yang ditugaskan kepadanya (`asprakIds`) | Service + Firestore Rules |
| BR-07 | Presensi pada $t_{\text{presensi}} \le t_{\text{mulai}} + \text{gracePeriod}$ adalah tepat waktu (`present_on_time`), tanpa denda | Kalkulator Keterlambatan + Service/Backend |
| BR-08 | Presensi pada $t_{\text{presensi}} > t_{\text{mulai}} + \text{gracePeriod}$ adalah terlambat (`present_late`) dan menghasilkan 1 tagihan nominal tetap | Transaksi Presensi + ID Deterministik `fines` |
| BR-09 | Setiap kejadian keterlambatan menghasilkan maksimal 1 tagihan terhubung ke `userId`, `sessionId`, dan `attendanceId` | ID `fines/{sessionId}_{uid}` |
| BR-10 | Pelunasan denda tidak mengubah `attendance.attendanceStatus` | Webhook Handler + Firestore Rules |
| BR-11 | Izin yang disetujui Asprak dicatat sebagai `excused` (tidak hadir dengan izin), tidak menjadi hadir, dan bebas denda | Review Izin Service |
| BR-12 | Transaksi Midtrans wajib dibuat lewat backend; `MIDTRANS_SERVER_KEY` dilarang berada di klien | Backend API + Audit Repo |
| BR-13 | Status pembayaran hanya berubah ke `success`/`failed` melalui webhook Midtrans yang lolos verifikasi SHA-512 | Webhook Backend + Firestore Rules (`fines`/`paymentTransactions` client write `false`) |
| BR-14 | Notifikasi dikirim ke pemilik tagihan saat tagihan baru dibuat, pembayaran berhasil, atau pembayaran gagal/butuh penyelesaian dengan dedupe | Worker / Trigger + `notificationLogs` |
| BR-15 | Riwayat pembayaran dibaca dari Firestore agar persisten walau aplikasi ditutup dan dibuka kembali | Service + Listener |

### 11.1 State tagihan dan pembayaran

```mermaid
stateDiagram-v2
    [*] --> unpaid: Presensi terlambat (> grace period)
    unpaid --> pending: Backend buat transaksi Midtrans Snap
    pending --> success: Webhook valid (settlement / capture accept)
    pending --> failed: Webhook valid (deny / cancel / expire / failure)
    failed --> pending: Praktikan buat transaksi ulang via backend
    success --> [*]
```

Tidak ada transisi mundur dari `success` ke status lain.

### 11.2 Matriks keputusan kehadiran dan denda

| Kondisi Praktikan | Waktu Presensi | Keputusan Izin | `attendanceStatus` | Tagihan Denda | Setelah Bayar Lunas |
|---|---|---|---|---|---|
| Presensi dalam radius | $t \le t_{\text{mulai}} + \text{grace}$ | — | `present_on_time` | Tidak ada | — |
| Presensi dalam radius | $t > t_{\text{mulai}} + \text{grace}$ | — | `present_late` | 1 tagihan nominal tetap | Status tetap `present_late`, denda `success` |
| Mengajukan izin | Tidak presensi | Disetujui Asprak | `excused` | Dibebaskan (tidak ada) | — |
| Mengajukan izin | Tidak presensi | Ditolak Asprak | Tidak hadir | Tidak ada denda keterlambatan | — |

---

## 12. Kebutuhan non-fungsional ringkas

| Kode | Kebutuhan | Target |
|---|---|---|
| NFR-PERF-01 | Parsing dan render *ScrollView* bulk insert 100 baris | $\le 2$ detik di Android mid-range |
| NFR-PERF-02 | Pembaruan status sesi Asprak terlihat di Praktikan | $\le 2$ detik |
| NFR-PERF-03 | Pembuatan transaksi Midtrans via backend | $\le 5$ detik p95 |
| NFR-PERF-04 | Pembaruan UI setelah webhook Midtrans diterima backend | $\le 3$ detik |
| NFR-SEC-01 | `MIDTRANS_SERVER_KEY` hanya tersimpan di backend | 0 kebocoran di repo/bundle klien |
| NFR-SEC-02 | Semua webhook Midtrans diverifikasi `signature_key` SHA-512 | 100% permintaan tidak sah ditolak `403` |
| NFR-SEC-03 | Klien tidak boleh mengubah status `fines` atau `paymentTransactions` menjadi `success`/`failed` | Firestore Rules `write: false` untuk klien |
| NFR-SEC-04 | Pemisahan hak akses `aslab`, `asprak`, `praktikan` ditegakkan di server/rules | Firestore Rules + verifikasi Firebase ID Token |
| NFR-REL-01 | Webhook Midtrans dan trigger notifikasi bersifat idempoten | Dedupe key & transaksi atomik |
| NFR-REL-02 | Riwayat pembayaran persisten lintas restart aplikasi | Sumber data Firestore |
| NFR-A11Y-01 | Status selalu menggunakan teks dan ikon, bukan warna saja | Semua badge |
| NFR-A11Y-02 | Target sentuh minimal 44 px | Semua tombol & kontrol bulk/bayar |
| NFR-MAINT-01 | Layar tidak mengimpor Firestore langsung maupun memanggil Midtrans langsung | Code review |
| NFR-OBS-01 | Seluruh mutasi lab, bulk insert, transfer, dan pembayaran tercatat log | `auditLogs` & `notificationLogs` |

Detail lengkap tersedia di [Lampiran A: SRS](#lampiran-a-srs).

---

## 13. Dependensi dan prasyarat

### 13.1 Prasyarat teknis

| Prasyarat | Dipakai untuk | Pemilik |
|---|---|---|
| Akun Midtrans Sandbox (`MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, Merchant ID) | Pembuatan Snap Sandbox dan pengujian Simulator Pembayaran | Dev 4 |
| Backend Server publik HTTPS (Heroku / Render / Cloud Functions) | Endpoint `/api/payments/create`, `/api/payments/midtrans-webhook`, dan notification worker | Dev 4 / Dev 1 |
| Konfigurasi Payment Notification URL di Dashboard Midtrans Sandbox | Mengarahkan webhook ke `https://<BACKEND_URL>/api/payments/midtrans-webhook` | Dev 4 |
| Service Account Firebase Admin SDK di environment backend | Verifikasi ID Token dan pembaruan atomik `fines` & `paymentTransactions` | Dev 1 / Dev 4 |
| Variabel `EXPO_PUBLIC_API_BASE_URL` di aplikasi Expo | Alamat endpoint backend (hanya URL publik, bukan secret) | Dev 1 |
| Akun uji lengkap (`aslab`, `asprak`, `praktikan1`, `praktikan2`) | Pengujian pemisahan peran dan UAT | QA / Dev 1 |

### 13.2 Konfigurasi yang berubah

- `package.json` dan `package-lock.json`: penambahan `expo-document-picker`, `expo-file-system`, `expo-sharing` (hanya Dev 1).
- `.env.example`: tambah `EXPO_PUBLIC_API_BASE_URL` untuk klien; dan pada `functions/.env.example` tambah `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=false`.
- `firestore.rules`: aturan peran `aslab` vs `asprak`, koleksi `courses`, `labMemberships`, `fines`, dan `paymentTransactions`.
- `src/app/_layout.tsx` dan layout tab: pendaftaran grup rute `/(aslab)`, `/(asprak)`, dan tab tagihan `/(praktikan)`.

### 13.3 Perintah pemasangan dan deployment

```bash
npx expo install expo-document-picker expo-file-system expo-sharing
npm --prefix functions install
npm --prefix functions run build
npx firebase-tools deploy --only firestore:rules --project <PROJECT_ID>
# Deploy backend Express/Worker (Heroku/Render) atau Firebase Functions sesuai infrastruktur aktif
npx expo run:android
npx expo start --dev-client
```

---

## 14. Risiko dan mitigasi

| Kode | Risiko | Dampak | Mitigasi | Pemilik |
|---|---|---|---|---|
| R-01 | Webhook Midtrans gagal menjangkau backend lokal saat pengembangan | Status pembayaran tetap `pending` | Deploy backend ke URL HTTPS publik (Heroku/Render) atau gunakan tunnel HTTPS saat dev; uji dengan Midtrans Sandbox Simulator | Dev 4 |
| R-02 | Ketidakcocokan format `gross_amount` saat hitung SHA-512 Midtrans (mis. `"10000.00"` vs `"10000"`) | Webhook sah ditolak `403` | Gunakan nilai string mentah `req.body.gross_amount` langsung dari payload webhook saat menghitung hash SHA-512 | Dev 4 |
| R-03 | Pengiriman webhook duplikat dari Midtrans | Notifikasi pembayaran terkirim ganda | Cek state transisi sebelum update transaksi dan gunakan kunci dedupe di `notificationLogs` | Dev 4 |
| R-04 | Format CSV unggahan berbeda delimiter (`;` vs `,`) karena Excel regional Indonesia | Parsing kolom gagal saat bulk insert | Deteksi otomatis delimiter koma (`,`) dan titik koma (`;`), serta tampilkan pesan jelas pada kartu staging | Dev 1 |
| R-05 | Migrasi peran `asisten` lama memutus akses akun uji Sprint 3 | Login lama gagal masuk rute | Sediakan normalisasi peran di `auth-context` (`asisten -> asprak`) dan skrip/layar Admin untuk menetapkan `aslab` | Dev 1 |
| R-06 | Jam perangkat Praktikan tidak sinkron saat hitung keterlambatan | Status terlambat tidak akurat | Gunakan waktu server (`serverTimestamp()` / waktu backend) sebagai acuan utama pencatatan presensi dan keterlambatan | Dev 2 |
| R-07 | Data dashboard Aslab lambat saat banyak dokumen sesi dan transaksi | Layar dashboard lag saat ganti filter | Filter rentang tanggal di agregator memoized (`useMemo`) dan batasi listener pada lab yang dikelola Aslab | Dev 3 |
| R-08 | Konflik file bersama antar-4 developer saat finalisasi UI | Merge lambat di akhir sprint | Patuhi matriks kepemilikan file; perubahan `src/theme` dan `src/components` dikelola terpusat oleh Dev 3 setelah fondasi Dev 1 | Dev 1 / Dev 3 |

---

## 15. Rencana rilis dan demo

### 15.1 Ringkasan 10 hari

| Hari | Fokus | Keluaran |
|---|---|---|
| 0 | Kickoff kontrak Sprint 4, kredensial Midtrans Sandbox, URL backend, akun uji peran baru | Kontrak beku |
| 1–2 | Fondasi Dev 1: dependensi CSV, tipe kontrak, koleksi baru, rules awal, pemisahan peran `aslab`/`asprak`, placeholder rute & endpoint | PR fondasi (CP0) |
| 3–5 | Dev 1: Lab CRUD + 3 bulk insert + template + transfer; Dev 2: Sesi Asprak + kalkulasi *grace period* + denda + izin `excused`; Dev 3: Dashboard Aslab + filter periode; Dev 4: Backend Midtrans API + webhook + UI tagihan | CP1 |
| 5–7 | Review *ScrollView* interaktif, integrasi WebView Midtrans Snap, notifikasi 3 event pembayaran, riwayat pembayaran persisten, finalisasi UI | CP2 |
| 7–8 | Edge case (webhook invalid, duplikat tagihan, pembatasan Asprak, restart persistensi), penyelarasan UI lintas peran | CP3 |
| 8 | Integrasi penuh, rules final, review silang, deploy backend & rules | Kandidat rilis |
| 9 | UAT penuh seluruh kasus P0/P1, perbaikan defect, pengumpulan bukti | CP4 |
| 10 | Demo rehearsal 2x dan finalisasi dokumentasi | Siap demo (CP5) |

### 15.2 Urutan merge

1. `sprint4/dev1-aslab-foundation`
2. `sprint4/dev2-asprak-fines`
3. `sprint4/dev3-dashboard-ui`
4. `sprint4/dev4-midtrans-notifications`
5. `sprint4/integration` (Dev 1)

### 15.3 Skenario demo

#### Demo 1 — Manajemen lab, 3 bulk insert terpisah, dan transfer oleh Aslab

1. Aslab login dan membuka **Manajemen Lab**.
2. Aslab memilih mata kuliah Basis Data -> **Bulk Insert Lab**, mengunduh `template_laboratorium.csv`, mengunggah berkas berisi 3 lab (1 baris sengaja memiliki field radius kosong dan 1 baris duplikat).
3. Di layar *ScrollView* staging, Aslab melengkapi kolom kosong pada baris tersebut lalu menekan **Accept**, menekan **Deny** pada baris yang ditolak, dan menekan **Simpan Data Diterima**.
4. Secara terpisah, Aslab mendemonstrasikan **Bulk Insert Praktikan** dan **Bulk Insert Asprak** ke laboratorium tertentu menggunakan template masing-masing.
5. Aslab mengatur radius presensi dan *grace period* (misal 10 menit, denda Rp10.000) pada lab.
6. Aslab memindahkan 1 praktikan dan 1 Aslab dari Lab A ke Lab B melalui menu **Pindah Lab** tanpa memindahkan jadwal praktikum.

#### Demo 2 — Dashboard keberlangsungan laboratorium Aslab

1. Aslab membuka tab **Dashboard**.
2. Terlihat jumlah lab, jumlah praktikan, status setiap lab, lokasi dan waktu pelaksanaan, jadwal sedang berlangsung/mendatang, riwayat kegiatan, dan riwayat keuangan denda.
3. Aslab mengganti filter **Hari -> Minggu -> Bulan** dan menunjukkan perubahan data kegiatan serta total keuangan denda secara terstruktur.

#### Demo 3 — Pengelolaan sesi Asprak, keterlambatan, dan izin bebas denda

1. Asprak login: terlihat hanya kelas/jadwal/sesi tanggung jawabnya, tanpa menu manajemen lab atau distribusi peserta.
2. Asprak membuka sesi; layar Praktikan langsung menampilkan status **Dibuka** secara realtime.
3. **Praktikan 1** presensi dalam *grace period* -> tercatat **Hadir Tepat Waktu**, tidak ada tagihan.
4. **Praktikan 2** presensi melewati *grace period* -> tercatat **Hadir Terlambat**, otomatis muncul 1 tagihan denda Rp10.000 dan push notification tagihan baru diterima.
5. Asprak menyetujui izin **Praktikan 3** -> tercatat **Izin (Tidak Hadir)**, tidak berubah menjadi hadir, dan bebas denda.
6. Asprak menutup sesi; status langsung berubah **Ditutup** di aplikasi Praktikan.

#### Demo 4 — Pembayaran Midtrans Sandbox, webhook, notifikasi, dan riwayat persisten

1. **Praktikan 2** mengetuk notifikasi tagihan baru -> masuk ke rincian tagihan Rp10.000.
2. Praktikan menekan **Bayar Sekarang** -> backend membuat transaksi Midtrans Snap Sandbox dan WebView terbuka.
3. Praktikan memilih Virtual Account / QRIS Sandbox lalu menyelesaikan simulasi bayar di Midtrans Simulator.
4. Webhook Midtrans masuk ke backend, diverifikasi SHA-512, memperbarui status menjadi **Berhasil (`success`)**, dan mengirim push notification **Pembayaran Berhasil**.
5. Verifikasi di layar presensi/rekap: status kehadiran **Praktikan 2** tetap **Hadir Terlambat** (tidak berubah menjadi tepat waktu).
6. Praktikan menutup total aplikasi lalu membukanya kembali -> masuk ke **Riwayat Pembayaran**, data sesi, tanggal tagihan, nominal, waktu transaksi, dan status **Berhasil** tetap tampil.
7. Demonstrasi tambahan: simulasi transaksi `expire`/`cancel` -> status menjadi **Gagal (`failed`)** dan notifikasi pembayaran gagal diterima.

---

## 16. Pembagian tugas ringkas

| Developer | Tema | Kepemilikan utama | Dependensi |
|---|---|---|---|
| **Dev 1** | Fondasi peran & manajemen lab Aslab | Dependensi CSV, tipe kontrak, koleksi, `firestore.rules`, navigasi peran, Lab CRUD (radius & *grace period*), 3 alur *single/bulk insert* terpisah + template + *ScrollView* staging, transfer praktikan & Aslab | Tidak ada |
| **Dev 2** | Sesi Asprak, keterlambatan, denda & izin | Pembatasan tampilan sesi Asprak, buka/tutup sesi realtime, kalkulator *grace period*, pencatatan `present_on_time`/`present_late`, pembuatan 1 tagihan denda deterministik, persetujuan izin `excused` bebas denda | Dev 1: tipe, koleksi, lab policy fields, rules |
| **Dev 3** | Dashboard Aslab & finalisasi antarmuka | Dashboard keberlangsungan lab & keuangan denda, filter Hari/Minggu/Bulan, agregator Firestore, audit dan finalisasi UI/UX modern & konsisten lintas peran | Dev 1: tipe, lab/membership service; Dev 2/4: skema `fines` & `paymentTransactions` |
| **Dev 4** | Payment Gateway Midtrans & notifikasi pembayaran | Backend `/api/payments/create` & `/api/payments/midtrans-webhook` (SHA-512), UI Tagihan, Midtrans Snap WebView, Riwayat Pembayaran persisten, push notification 3 event pembayaran | Dev 1: tipe, rules, placeholder route; Midtrans Sandbox account |

Detail lengkap ada di [Lampiran C: Pembagian Tugas](#lampiran-c-pembagian-tugas).

---

## 17. UAT ringkas

| Grup | Jumlah kasus | Fokus |
|---|---|---|
| UAT-ASLAB | 10 | Role Aslab, konfigurasi lokasi/radius/*grace period*, 3 bulk insert terpisah, template unduhan, *ScrollView* staging, transfer tanpa pindah jadwal |
| UAT-DASH | 6 | Metrik jumlah lab/praktikan, status lab, jadwal, riwayat kegiatan, keuangan denda, filter Hari/Minggu/Bulan |
| UAT-ASPRAK | 6 | Ruang lingkup sesi tanggung jawab, buka/tutup realtime, kelola presensi, pembatasan wewenang Asprak |
| UAT-FINE | 8 | Tepat waktu dalam *grace period*, terlambat melewati *grace period*, 1 tagihan per kejadian, bayar tidak ubah hadir, izin `excused` bebas denda |
| UAT-PAY | 9 | Daftar tagihan, buat transaksi via backend, Snap Sandbox, webhook valid `pending`/`success`/`failed`, tolak webhook invalid, tolak direct write klien, tidak ada secret di klien |
| UAT-PNOT | 6 | Push tagihan baru, bayar sukses, bayar gagal, deep link, riwayat persisten setelah tutup-buka aplikasi |
| UAT-UI | 4 | Konsistensi tema, label status, responsivitas lintas peran, regresi Sprint 3 |
| **Total** | **49** | |

Kriteria keluar:

- Semua kasus P0 lulus.
- Tidak ada defect kritis atau tinggi terbuka.
- `npx tsc --noEmit` dan `npx expo lint` lulus.
- Backend Midtrans, webhook HTTPS, dan `firestore.rules` ter-deploy di lingkungan uji.

Detail lengkap ada di [Lampiran B: UAT](#lampiran-b-uat).

---

## 18. Definition of Done

### 18.1 Per fitur

- Perilaku sesuai seluruh FR dan BR terkait.
- State *loading*, *empty*, dan *error* tertangani konsisten.
- Tidak ada warna sebagai satu-satunya penanda status.
- Tidak ada akses Firestore langsung maupun pemanggilan Midtrans langsung dari layar.
- TypeScript strict dan lint lulus.
- UAT terkait lulus dengan bukti screenshot/rekaman.

### 18.2 Sprint

- Empat alur demo berjalan mulus di Android.
- Peran `aslab` dan `asprak` terpisah di UI dan `firestore.rules`.
- Tiga fitur *bulk insert* terpisah dengan 3 template CSV unduhan dan review *ScrollView* interaktif berfungsi penuh.
- Dashboard Aslab menampilkan metrik, jadwal, riwayat kegiatan, dan keuangan denda dengan filter Hari/Minggu/Bulan.
- Perhitungan *grace period*, pembuatan tepat 1 tagihan denda, *excused absence* bebas denda, dan independensi status hadir terverifikasi.
- Transaksi Midtrans Sandbox berjalan melalui backend dan status hanya berubah dari webhook terverifikasi SHA-512; 0 *secret key* di aplikasi React Native.
- Notifikasi 3 event pembayaran terkirim tepat sasaran dan riwayat pembayaran persisten pasca-restart.
- Antarmuka modern dan konsisten di semua peran.
- `npx tsc --noEmit`, `npx expo lint`, dan `npx expo-doctor` lulus.

---

## 19. Keputusan terbuka dan asumsi

| Kode | Asumsi/Keputusan | Perlu konfirmasi |
|---|---|---|
| A-01 | Payment gateway utama yang dipakai adalah Midtrans Sandbox (Snap + Webhook) | Disetujui |
| A-02 | Backend Express/Node.js dideploy pada Heroku/Render HTTPS (atau Cloud Functions bila Blaze aktif) | Hari 0 |
| A-03 | Format template *bulk insert* memakai CSV (`.csv`) agar dapat dibuka di Excel/Sheets dan ringan di React Native | Disetujui |
| A-04 | Nominal denda default Rp10.000 dan *grace period* default 15 menit (keduanya dapat diubah Aslab per lab) | Hari 0 |
| A-05 | Perpindahan praktikan/Aslab tidak memindahkan riwayat presensi atau jadwal sesi yang sudah tercatat | Disetujui |
| A-06 | Praktikan pada *bulk insert* yang belum memiliki akun Firebase Auth dicocokkan berdasarkan email/NIM atau ditandai sebagai *pending account* saat staging | Hari 1 |

---

## 20. Referensi

- [Lampiran A: SRS](#lampiran-a-srs)
- [Lampiran B: UAT](#lampiran-b-uat)
- [Lampiran C: Pembagian Tugas](#lampiran-c-pembagian-tugas)
- [PRD Sprint 3](PRD.md)
- [DESIGN.md](DESIGN.md)
- Midtrans Snap API Docs: <https://docs.midtrans.com/docs/snap-snap-integration-guide>
- Midtrans Webhook / HTTP Notification Verification: <https://docs.midtrans.com/docs/https-notification-webhooks>
- Midtrans Sandbox Payment Simulator: <https://simulator.sandbox.midtrans.com/>
- Expo Document Picker: <https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/>
- Expo FileSystem & Sharing: <https://docs.expo.dev/versions/v58.0.0/sdk/sharing/>

---

# Lampiran A: SRS

> Spesifikasi kebutuhan perangkat lunak formal Sprint 4. Rujukan ke PRD mengarah ke bagian utama dokumen ini.

## 1. Pendahuluan

### 1.1 Tujuan

Dokumen ini menetapkan kebutuhan perangkat lunak Sprint 4 secara terukur: kebutuhan fungsional, non-fungsional, model data, aturan keamanan, state machine, penanganan galat, dan ketertelusuran pengujian.

### 1.2 Ruang lingkup

Sprint 4 memperluas aplikasi Expo/React Native + Firebase dari Sprint 3 dengan:

- Peran baru Aslab dengan manajemen lab, 3 fitur *single/bulk insert* terpisah (dengan template unduhan dan *ScrollView* staging), konfigurasi lokasi dan *grace period*, serta perpindahan praktikan dan Aslab.
- Dashboard keberlangsungan laboratorium dan keuangan denda dengan filter hari, minggu, dan bulan.
- Fokus peran Asprak pada pengelolaan sesi dan presensi realtime tanpa akses manajemen lab/distribusi.
- Perhitungan keterlambatan berbasis *grace period*, penerbitan denda tetap 1x per kejadian, dan aturan *excused absence*.
- Integrasi Midtrans Sandbox melalui arsitektur *client–server–payment gateway* dengan verifikasi webhook.
- Notifikasi pembayaran, halaman riwayat pembayaran persisten, dan finalisasi antarmuka.

### 1.3 Definisi dan singkatan

| Istilah | Makna |
|---|---|
| Aslab | Asisten Laboratorium (`role = 'aslab'`) yang mengelola lab, distribusi, dan dashboard |
| Asprak | Asisten Praktikum (`role = 'asprak'`) yang mengelola sesi praktikum dan presensi di kelas/lab tanggung jawabnya |
| Praktikan | Peserta praktikum (`role = 'praktikan'`) |
| *Grace period* | Durasi toleransi keterlambatan dalam menit sejak waktu mulai sesi |
| *Excused absence* | Ketidakhadiran dengan izin yang disetujui Asprak (`attendanceStatus = 'excused'`), bebas denda |
| Snap | Antarmuka halaman pembayaran terkelola dari Midtrans |
| Webhook | Permintaan HTTP POST dari server Midtrans ke backend untuk melaporkan status transaksi resmi |
| WIB | Waktu Indonesia Barat, `Asia/Jakarta` |

### 1.4 Referensi

- [PRD Sprint 4](#1-ringkasan)
- [UAT Sprint 4](#lampiran-b-uat)
- [PRD Sprint 3](PRD.md)
- Midtrans Snap & Webhook Specification
- Cloud Firestore Security Rules & Firebase Admin SDK

---

## 2. Deskripsi umum

### 2.1 Perspektif produk

Aplikasi memperluas fondasi Sprint 3 dengan menambahkan lapisan Backend HTTP Server (Node.js/Express pada Heroku atau Cloud Functions) untuk integrasi Midtrans Sandbox dan pemrosesan webhook, sementara data operasional tetap tersimpan secara realtime di Cloud Firestore.

```text
Expo App (React Native)
├── Aslab Module (Manajemen Lab, 3 Bulk Insert + CSV Staging, Transfer, Dashboard)
├── Asprak Module (Sesi Tanggung Jawab, Buka/Tutup Realtime, Presensi & Izin)
├── Praktikan Module (Presensi + Grace Period, Tagihan, Snap WebView, Riwayat Pembayaran)
└── Shared Module (Theme Final, Auth Role Guard, Notification Provider)

Firebase
├── Authentication (ID Token untuk verifikasi backend)
└── Cloud Firestore (courses, laboratories, labMemberships, sessions, attendance, fines, paymentTransactions, notificationLogs)

Backend Server (Node.js / Express)
├── POST /api/payments/create (Verifikasi Auth -> Midtrans Snap -> Firestore)
├── POST /api/payments/midtrans-webhook (Verifikasi SHA-512 -> Firestore -> Push)
└── Notification Worker (Event fine-created, payment-success, payment-failed)
```

### 2.2 Fungsi utama

| Kode | Fungsi |
|---|---|
| F-01 | Mengelola data laboratorium, cakupan lokasi, *grace period*, dan nominal denda oleh Aslab |
| F-02 | Mengunduh template CSV dan menjalankan 3 *single/bulk insert* terpisah dengan staging *ScrollView* interaktif |
| F-03 | Memindahkan praktikan dan Aslab antar-laboratorium tanpa memindahkan jadwal |
| F-04 | Menampilkan dashboard keberlangsungan lab dan keuangan denda dengan filter Hari/Minggu/Bulan |
| F-05 | Mengelola sesi dan presensi realtime oleh Asprak terbatas pada tanggung jawabnya |
| F-06 | Menghitung keterlambatan berbasis *grace period*, menerbitkan 1 tagihan denda tetap, dan menerapkan *excused absence* |
| F-07 | Membuat transaksi pembayaran Midtrans Sandbox melalui backend dan menampilkan Snap WebView |
| F-08 | Memverifikasi webhook Midtrans di backend dan memperbarui status tagihan serta transaksi |
| F-09 | Mengirim notifikasi push pembayaran dan menampilkan riwayat pembayaran persisten |
| F-10 | Menyajikan antarmuka modern, konsisten, dan mudah digunakan di seluruh peran |

### 2.3 Lingkungan operasi

| Aspek | Ketentuan |
|---|---|
| Framework | Expo SDK 58, React Native, TypeScript strict, Expo Router |
| Database & Auth | Firebase Authentication, Cloud Firestore |
| Backend Pembayaran | Node.js 20 + Express (Heroku/Render HTTPS atau Cloud Functions v2 `asia-southeast2`) |
| Payment Gateway | Midtrans Sandbox (`https://app.sandbox.midtrans.com/snap/v1/transactions`) |
| Notifikasi | `expo-notifications` + Expo Push Service (FCM V1 Android) |
| Zona waktu | WIB (`Asia/Jakarta`) |

---

## 3. Kebutuhan antarmuka eksternal

### 3.1 Antarmuka pengguna

- **Aslab:** Dashboard (filter Hari/Minggu/Bulan, KPI, status lab, jadwal, riwayat kegiatan, keuangan denda), Manajemen Lab, Form Lab, 3 layar Bulk Insert terpisah dengan tombol unduh template dan *ScrollView* staging (*accept/deny/edit*), Layar Transfer Praktikan & Aslab.
- **Asprak:** Daftar Kelas/Jadwal/Sesi tanggung jawab, Detail Sesi (buka/tutup realtime, presensi tepat waktu/terlambat/izin), Peninjauan Izin.
- **Praktikan:** Halaman Presensi (indikator *grace period* & status terlambat), Daftar Tagihan Denda, Detail Tagihan, WebView Midtrans Snap, Riwayat Pembayaran persisten.

### 3.2 Antarmuka perangkat lunak

| Layanan | Protokol | Autentikasi |
|---|---|---|
| Firebase Auth & Firestore | HTTPS / WebChannel | Firebase SDK |
| Backend Payment API | HTTPS REST JSON | `Authorization: Bearer <Firebase_ID_Token>` |
| Midtrans Snap Sandbox API | HTTPS REST JSON (Server-to-Server) | HTTP Basic (`MIDTRANS_SERVER_KEY:`) |
| Midtrans Webhook | HTTPS POST JSON (Midtrans-to-Server) | SHA-512 `signature_key` |
| Expo Push Service | HTTPS REST JSON | Expo Push API |

---

## 4. Kebutuhan fungsional

Prioritas: **P0** wajib demo, **P1** wajib sebelum rilis.

### 4.1 Manajemen laboratorium dan bulk insert (Aslab)

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-ASLAB-01 | Sistem menyediakan peran baru `aslab` yang terpisah dari `asprak` dan `praktikan`. | P0 | Login `aslab` diarahkan ke grup rute `/(aslab)`; akses `aslab` ditolak bagi `asprak`/`praktikan`. | Dev 1 |
| FR-ASLAB-02 | Aslab dapat menambah, mengubah, dan menonaktifkan data laboratorium termasuk nama, lokasi, koordinat, radius validasi presensi, *grace period*, dan nominal denda. | P0 | Data tersimpan di `laboratories`; perubahan langsung dipakai presensi dan peta. | Dev 1 |
| FR-ASLAB-03 | Sistem menyediakan fitur *single/bulk insert* laboratorium berdasarkan **satu mata kuliah** yang terpisah dari bulk insert lain. | P0 | Aslab memilih 1 mata kuliah lalu membuat 1 atau beberapa lab sekaligus. | Dev 1 |
| FR-ASLAB-04 | Sistem menyediakan fitur *single/bulk insert* praktikan ke **laboratorium tertentu** yang terpisah. | P0 | Praktikan masuk ke `labMemberships` lab tujuan. | Dev 1 |
| FR-ASLAB-05 | Sistem menyediakan fitur *single/bulk insert* Asprak ke **laboratorium tertentu** yang terpisah. | P0 | Asprak masuk ke `labMemberships` lab tujuan dengan `memberRole = 'asprak'`. | Dev 1 |
| FR-ASLAB-06 | Setiap fitur *bulk insert* menyediakan berkas template CSV yang dapat diunduh terpisah. | P0 | Tiga berkas template terpisah dapat diunduh/dibagikan dengan header yang benar. | Dev 1 |
| FR-ASLAB-07 | Pada setiap *bulk insert*, tiap baris data ditampilkan dalam daftar *ScrollView* yang dapat diatur Aslab: *accept*, *deny*, *update*, dan mengisi kolom kosong sebelum disimpan. | P0 | Baris kosong tidak bisa di-`accept` sebelum dilengkapi; hanya baris `accepted` yang disimpan. | Dev 1 |
| FR-ASLAB-08 | Aslab dapat memindahkan praktikan dan Aslab dari satu laboratorium ke laboratorium lainnya. | P0 | Keanggotaan di lab lama dinonaktifkan/dipindah ke lab baru; audit log tercatat. | Dev 1 |
| FR-ASLAB-09 | Sistem tidak memindahkan jadwal praktikum saat perpindahan praktikan atau Aslab dilakukan. | P0 | Dokumen `sessions` tetap melekat pada `laboratoryId` semula. | Dev 1 |
| FR-ASLAB-10 | Aslab dapat mengatur cakupan lokasi presensi (`latitude`, `longitude`, `radiusMeters`) dan batasan keterlambatan (`gracePeriodMinutes`). | P0 | Nilai tervalidasi (radius 10–500 m, *grace period* 0–120 menit) dan tersimpan. | Dev 1 |

### 4.2 Dashboard keberlangsungan laboratorium

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-DASH-01 | Dashboard Aslab menampilkan jumlah laboratorium kelolaan dan jumlah praktikan. | P0 | Angka sesuai data aktif di Firestore. | Dev 3 |
| FR-DASH-02 | Dashboard menampilkan status kegiatan praktikum pada setiap laboratorium beserta informasi lokasi dan waktu pelaksanaan. | P0 | Status realtime (**Sedang Berlangsung**, **Akan Datang**, **Tidak Ada Sesi**), lokasi, dan waktu tampil benar. | Dev 3 |
| FR-DASH-03 | Dashboard menampilkan jadwal praktikum yang sedang berlangsung maupun yang akan datang. | P0 | Jadwal bersumber dari koleksi `sessions` di Firebase. | Dev 3 |
| FR-DASH-04 | Dashboard menampilkan riwayat kegiatan laboratorium yang telah selesai. | P0 | Sesi `closed` tampil beserta ringkasan kehadiran. | Dev 3 |
| FR-DASH-05 | Dashboard menampilkan riwayat keuangan hasil dari denda praktikum. | P0 | Daftar denda dan total pemasukan terverifikasi (`success`) sesuai koleksi `fines`/`paymentTransactions`. | Dev 3 |
| FR-DASH-06 | Dashboard menyediakan filter berdasarkan **Hari**, **Minggu**, dan **Bulan**. | P0 | Perubahan filter memfilter jadwal, riwayat kegiatan, dan keuangan denda dalam zona WIB. | Dev 3 |

### 4.3 Pengelolaan sesi oleh Asprak

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-ASPRAK-01 | Asprak hanya melihat daftar kelas, jadwal, dan sesi praktikum yang menjadi tanggung jawabnya. | P0 | Sesi di luar `asprakIds` tidak muncul pada daftar Asprak. | Dev 2 |
| FR-ASPRAK-02 | Asprak dapat membuka sesi ketika praktikum dimulai dan menutup sesi setelah praktikum selesai. | P0 | Transisi `scheduled -> open -> closed` berjalan valid. | Dev 2 |
| FR-ASPRAK-03 | Perubahan status sesi tersinkronisasi secara realtime ke aplikasi Praktikan. | P0 | Status berubah $\le 2$ detik di perangkat Praktikan tanpa reload. | Dev 2 |
| FR-ASPRAK-04 | Asprak dapat memantau dan mengelola presensi praktikan serta meninjau permohonan izin pada sesinya. | P0 | Daftar tepat waktu, terlambat, dan izin tampil realtime. | Dev 2 |
| FR-ASPRAK-05 | Asprak tidak memiliki kewenangan mengelola distribusi praktikan maupun konfigurasi seluruh laboratorium. | P0 | Menu disembunyikan di UI dan mutasi ditolak `firestore.rules`. | Dev 1/2 |

### 4.4 Perhitungan keterlambatan dan pengelolaan denda

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-FINE-01 | Sistem menghitung keterlambatan dari waktu presensi terhadap waktu mulai sesi ditambah *grace period*. | P0 | $t_{\text{presensi}} \le t_{\text{batas}}$ -> `present_on_time`; $t_{\text{presensi}} > t_{\text{batas}}$ -> `present_late`. | Dev 2 |
| FR-FINE-02 | Durasi *grace period* dan nominal denda tetap dapat dikonfigurasi sesuai kebijakan praktikum. | P0 | Perubahan konfigurasi di lab memengaruhi sesi baru. | Dev 1/2 |
| FR-FINE-03 | Setiap kejadian keterlambatan menghasilkan tepat satu tagihan dengan nominal tetap. | P0 | ID `fines/{sessionId}_{uid}` mencegah tagihan ganda; nominal sama untuk keterlambatan 1 menit maupun 20 menit. | Dev 2 |
| FR-FINE-04 | Setiap tagihan terhubung dengan identitas praktikan, sesi, dan catatan presensi terkait. | P0 | Field `userId`, `sessionId`, `attendanceId` terisi valid. | Dev 2 |
| FR-FINE-05 | Pembayaran denda tidak mengubah status kehadiran praktikan. | P0 | Setelah `fines.status = 'success'`, `attendance.attendanceStatus` tetap `present_late`. | Dev 2/4 |
| FR-FINE-06 | Praktikan yang memperoleh persetujuan izin dari Asprak dicatat sebagai tidak hadir dengan izin (`excused`), tidak diubah menjadi hadir, dan dibebaskan dari denda. | P0 | `attendanceStatus = 'excused'`, tidak ada dokumen `fines`. | Dev 2 |

### 4.5 Integrasi Payment Gateway (Midtrans Sandbox)

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-PAY-01 | Aplikasi menampilkan daftar tagihan dan rincian nominal denda milik Praktikan. | P0 | Semua tagihan milik `uid` tampil dengan rincian lengkap. | Dev 4 |
| FR-PAY-02 | Transaksi pembayaran dibuat melalui endpoint backend menggunakan Midtrans Sandbox. | P0 | Klien memanggil `POST /api/payments/create` dengan Firebase ID Token; backend memanggil Midtrans Snap. | Dev 4 |
| FR-PAY-03 | Aplikasi mengarahkan Praktikan ke halaman pembayaran Midtrans Snap Sandbox. | P0 | WebView menampilkan metode pembayaran Sandbox dari `snapRedirectUrl`. | Dev 4 |
| FR-PAY-04 | Backend menangani callback/webhook Midtrans dan memverifikasi `signature_key` SHA-512. | P0 | Signature valid memperbarui status; signature palsu ditolak `403`. | Dev 4 |
| FR-PAY-05 | Sistem menampilkan status pembayaran berupa `pending`, `success`, atau `failed`. | P0 | Pemetaan status Midtrans ke 3 status sistem akurat. | Dev 4 |
| FR-PAY-06 | Pembaruan status tagihan hanya dilakukan berdasarkan verifikasi backend, bukan respons sisi klien. | P0 | Menutup WebView atau memodifikasi klien tidak dapat melunasi tagihan; rules menolak write klien ke `fines`. | Dev 1/4 |
| FR-PAY-07 | Tidak ada *secret key* Midtrans di aplikasi React Native. | P0 | Audit kode klien dan `app.json` bebas dari `MIDTRANS_SERVER_KEY`. | Dev 4 |
| FR-PAY-08 | Sistem menyediakan riwayat transaksi dan pembayaran bagi Praktikan. | P0 | Semua percobaan transaksi tercatat pada `paymentTransactions`. | Dev 4 |

### 4.6 Notifikasi, riwayat pembayaran, dan finalisasi antarmuka

| ID | Kebutuhan | Prioritas | Kriteria penerimaan | Pemilik |
|---|---|---|---|---|
| FR-PNOT-01 | Praktikan menerima push notification ketika tagihan denda baru dibuat. | P0 | Event `fine-created` terkirim ke pemilik tagihan dengan dedupe. | Dev 4 |
| FR-PNOT-02 | Praktikan menerima push notification ketika pembayaran berhasil. | P0 | Event `payment-success` terkirim setelah webhook terverifikasi. | Dev 4 |
| FR-PNOT-03 | Praktikan menerima push notification ketika pembayaran gagal atau butuh penyelesaian lebih lanjut. | P0 | Event `payment-failed` terkirim sesuai status transaksi. | Dev 4 |
| FR-PNOT-04 | Halaman riwayat pembayaran menampilkan informasi sesi, tanggal tagihan, nominal, waktu transaksi, dan status pembayaran. | P0 | Kelima informasi wajib tampil pada setiap item riwayat. | Dev 4 |
| FR-PNOT-05 | Riwayat pembayaran tetap tersedia meskipun aplikasi ditutup total dan dibuka kembali. | P0 | Data dimuat kembali dari Firestore pasca *cold start*. | Dev 4 |
| FR-UI-01 | Antarmuka lintas peran tampil modern, konsisten, responsif, dan mudah digunakan pada mode terang maupun gelap. | P1 | Audit visual lulus di Aslab, Asprak, dan Praktikan; tidak ada overlap atau kontras buruk. | Dev 3 |

---

## 5. Kebutuhan non-fungsional

| ID | Kategori | Kebutuhan | Verifikasi |
|---|---|---|---|
| NFR-PERF-01 | Performa | Staging *ScrollView* 100 baris CSV dirender $\le 2$ detik | UAT-ASLAB-04 |
| NFR-PERF-02 | Performa | Sinkronisasi status sesi Asprak -> Praktikan $\le 2$ detik | UAT-ASPRAK-02 |
| NFR-PERF-03 | Performa | Pembuatan transaksi Snap via backend $\le 5$ detik p95 | UAT-PAY-02 |
| NFR-SEC-01 | Keamanan | `MIDTRANS_SERVER_KEY` hanya ada di server environment | Audit repo & UAT-PAY-07 |
| NFR-SEC-02 | Keamanan | Verifikasi SHA-512 pada semua payload webhook Midtrans | UAT-PAY-05 |
| NFR-SEC-03 | Keamanan | Klien dilarang menulis langsung ke `fines` (status bayar) dan `paymentTransactions` | Rules review & UAT-PAY-06 |
| NFR-SEC-04 | Keamanan | Asprak ditolak oleh rules jika mencoba menulis `laboratories` atau `labMemberships` | UAT-ASPRAK-04 |
| NFR-REL-01 | Keandalan | Webhook duplikat tidak menggandakan update maupun notifikasi | UAT-PNOT-04 |
| NFR-REL-02 | Keandalan | Pembuatan denda idempoten dengan ID `fines/{sessionId}_{uid}` | UAT-FINE-03 |
| NFR-REL-03 | Keandalan | Riwayat pembayaran persisten di cloud database | UAT-PNOT-05 |
| NFR-A11Y-01 | Aksesibilitas | Semua badge status memakai teks + ikon, bukan warna saja | UAT-UI-01 |
| NFR-A11Y-02 | Aksesibilitas | Target sentuh minimal 44 px | Code review |
| NFR-MAINT-01 | Maintainability | Layar tidak memanggil Firestore atau Midtrans langsung | Code review |
| NFR-OBS-01 | Observability | Mutasi lab/bulk/transfer dicatat di `auditLogs`; push dicatat di `notificationLogs` | Console review |

---

## 6. Kebutuhan data dan migrasi

- Skema lengkap `courses`, `labMemberships`, `fines`, `paymentTransactions`, serta perubahan `users`, `laboratories`, `sessions`, `attendance`, dan `notificationLogs` mengikuti PRD Bagian 10.
- **Migrasi kompatibel:**
  - Pengguna dengan `role: 'asisten'` dibaca aplikasi sebagai `asprak` hingga diperbarui Admin.
  - Laboratorium lama tanpa `gracePeriodMinutes` atau `lateFineAmount` memakai fallback default (`15` menit dan `Rp10.000`) sampai diperbarui Aslab.
  - Presensi lama tanpa `attendanceStatus` dibaca sebagai `present_on_time` (presensi Sprint 3).
  - Tidak ada penghapusan data Sprint 2–3.

---

## 7. Aturan dan state

- **State Bulk Staging Row:** `pending -> accepted` (hanya bila `missingFields.length === 0 && validationErrors.length === 0`) atau `pending -> denied`; baris dapat disunting kapan saja untuk memperbarui validasi sebelum disimpan.
- **State Fine & Payment:** mengikuti diagram PRD 11.1 (`unpaid -> pending -> success | failed`, `failed -> pending`).
- **Event Notifikasi Pembayaran:**

| Event | Kondisi | Penerima | Dedupe key |
|---|---|---|---|
| `fine-created` | Dokumen `fines/{fineId}` baru dibuat | `fine.userId` | `fine-created:{fineId}` |
| `payment-success` | `paymentTransactions/{orderId}` berubah ke `success` | `tx.userId` | `payment-success:{orderId}` |
| `payment-failed` | `paymentTransactions/{orderId}` berubah ke `failed` | `tx.userId` | `payment-failed:{orderId}` |

---

## 8. Keamanan dan matriks Firestore Rules

| Koleksi | Baca | Tulis |
|---|---|---|
| `courses` | semua login | `aslab` / `admin` |
| `laboratories` | semua login | `aslab` / `admin` *(Asprak ditolak)* |
| `labMemberships` | pemilik atau `aslab` / `asprak` terkait | `aslab` / `admin` *(Asprak ditolak)* |
| `sessions` | semua login | `aslab` atau `asprak` yang terdaftar di `asprakIds` |
| `attendance` | pemilik, `asprak` sesi, atau `aslab` | Jalur presensi sah; `asprak` untuk mencatat `excused` saat review izin; **tidak boleh** mengubah `present_late` lewat pembayaran |
| `fines` | pemilik (`userId`), `aslab`, `admin` | Create saat presensi terlambat (server/transaksi sah) dengan status awal `unpaid`; **update/delete status `success`/`failed` hanya Admin SDK (backend)** |
| `paymentTransactions` | pemilik (`userId`), `aslab`, `admin` | `false` untuk semua klien (hanya Admin SDK backend) |
| `notificationLogs` | `aslab`, `asprak`, `admin` | `false` untuk semua klien (hanya Admin SDK) |

---

## 9. Penanganan galat

| Kode / Situasi | Penyebab | Pesan pengguna | Tindakan |
|---|---|---|---|
| `CSV_EMPTY_OR_INVALID` | Header CSV tidak sesuai template | Format berkas tidak sesuai template. Unduh template resmi lalu coba lagi. | Tombol Unduh Template |
| `ROW_INCOMPLETE` | Kolom wajib pada baris staging masih kosong | Lengkapi kolom yang ditandai sebelum menerima baris ini. | Edit inline di *ScrollView* |
| `TRANSFER_SAME_LAB` | Lab asal dan tujuan sama | Pilih laboratorium tujuan yang berbeda. | Pilih ulang lab |
| `FORBIDDEN_ROLE` | Asprak mencoba mengakses fitur Aslab | Kamu tidak memiliki kewenangan untuk mengelola laboratorium. | Kembali ke Beranda |
| `FINE_ALREADY_PAID` | Praktikan mencoba membayar tagihan lunas | Tagihan ini sudah lunas. | Lihat Riwayat Pembayaran |
| `MIDTRANS_ERROR` | Midtrans Sandbox gagal merespons | Gagal menghubungkan ke layanan pembayaran. Coba beberapa saat lagi. | Tombol Coba Lagi |
| `WEBHOOK_INVALID_SIGNATURE` | Signature SHA-512 tidak cocok | *(Server log `403`, tidak mengubah status)* | Investigasi log server |
| `NETWORK_ERROR` | Koneksi terputus saat muat/bayar | Koneksi bermasalah. Periksa jaringan lalu coba lagi. | Tombol Coba Lagi |

---

## 10. Ketertelusuran

| Kebutuhan spesifikasi | FR | Layar | UAT | Pemilik |
|---|---|---|---|---|
| 1. Manajemen lab Aslab & 3 bulk insert | FR-ASLAB-01..10 | Lab, 3 Bulk Insert, Transfer | UAT-ASLAB-01..10 | Dev 1 |
| 2. Dashboard keberlangsungan lab | FR-DASH-01..06 | Dashboard Aslab | UAT-DASH-01..06 | Dev 3 |
| 3. Pengelolaan sesi Asprak | FR-ASPRAK-01..05 | Sesi Asprak | UAT-ASPRAK-01..06 | Dev 2 |
| 4. Perhitungan keterlambatan & denda | FR-FINE-01..06 | Presensi, Rekap, Izin | UAT-FINE-01..08 | Dev 2 |
| 5. Integrasi Payment Gateway Midtrans | FR-PAY-01..08 | Tagihan, Snap WebView, Backend | UAT-PAY-01..09 | Dev 4 |
| 6. Notifikasi & riwayat pembayaran | FR-PNOT-01..05 | Riwayat Pembayaran, Push | UAT-PNOT-01..06 | Dev 4 |
| 7. Finalisasi antarmuka | FR-UI-01 | Seluruh layar | UAT-UI-01..04 | Dev 3 |

---

## 11. Asumsi, dependensi, dan batasan

- Midtrans berjalan pada lingkungan **Sandbox** (tanpa uang asli).
- Backend pembayaran harus dapat diakses lewat HTTPS publik agar Midtrans Sandbox dapat mengirimkan webhook.
- Target utama pengujian dan demo adalah perangkat/emulator Android (development build EAS).
- Pengujian dilakukan secara manual berbasis UAT dengan bukti screenshot/rekaman dan log server.

---

## 12. Definisi selesai SRS

- Seluruh FR P0 dan P1 terimplementasi.
- Seluruh NFR keamanan (no secret in client, SHA-512 webhook, role separation rules) terverifikasi.
- Seluruh kasus UAT P0 lulus.
- `npx tsc --noEmit`, `npx expo lint`, dan `npx expo-doctor` lulus tanpa error.

---

# Lampiran B: UAT

> Skenario penerimaan dan bukti kelulusan Sprint 4.

## 1. Tujuan

Memastikan empat alur utama Sprint 4 berjalan akurat pada build yang akan didemokan:

1. Aslab mengelola lab, menjalankan 3 *bulk insert* terpisah dengan template & *ScrollView* staging, serta memindahkan praktikan/Aslab tanpa memindahkan jadwal.
2. Dashboard Aslab menampilkan metrik operasional dan keuangan denda dengan filter Hari, Minggu, dan Bulan.
3. Asprak mengelola sesi tanggung jawabnya secara realtime; sistem menghitung *grace period*, menerbitkan tepat 1 tagihan denda, menjaga status hadir independen dari pembayaran, dan membebaskan denda bagi *excused absence*.
4. Pembayaran Midtrans Sandbox berjalan melalui backend + verifikasi webhook SHA-512, mengirim 3 notifikasi pembayaran, dan menyimpan riwayat pembayaran persisten.

---

## 2. Lingkungan pengujian dan akun uji

### 2.1 Perangkat & Build

- Perangkat Android fisik / emulator dengan Google Play Services (development build EAS).
- Backend Express/Functions ter-deploy pada URL HTTPS publik dan terdaftar pada **Payment Notification URL** di Dashboard Midtrans Sandbox.
- Midtrans Sandbox Payment Simulator (`https://simulator.sandbox.midtrans.com/`).

### 2.2 Akun uji

| Akun | Peran | Penugasan uji |
|---|---|---|
| `aslab@test.local` | `aslab` | Mengampu mata kuliah Basis Data (`IF201`) |
| `asprak1@test.local` | `asprak` | Ditugaskan di Lab A201 (Kelas IF-3A) |
| `asprak2@test.local` | `asprak` | Ditugaskan di Lab B102 (Kelas IF-3B) |
| `praktikan1@test.local` | `praktikan` | Anggota Lab A201 / IF-3A (uji tepat waktu) |
| `praktikan2@test.local` | `praktikan` | Anggota Lab A201 / IF-3A (uji terlambat & bayar Midtrans) |
| `praktikan3@test.local` | `praktikan` | Anggota Lab A201 / IF-3A (uji izin `excused`) |

---

## 3. Data uji

- **Mata kuliah:** `IF201 — Basis Data`.
- **Laboratorium:** Lab A201 (`radiusMeters: 100`, `gracePeriodMinutes: 10`, `lateFineAmount: 10000`) dan Lab B102 (`radiusMeters: 80`, `gracePeriodMinutes: 15`, `lateFineAmount: 15000`).
- **3 Berkas CSV uji:** `uji_lab.csv` (3 baris, 1 baris field radius kosong), `uji_praktikan.csv` (3 praktikan), `uji_asprak.csv` (2 Asprak).
- **Sesi:** Sesi S1 di Lab A201 (Asprak 1, hari ini), Sesi S2 di Lab B102 (Asprak 2, besok), Sesi S3 selesai (`closed`, kemarin).

---

## 4. Urutan persiapan

1. Deploy `firestore.rules` dan backend pembayaran HTTPS.
2. Pastikan URL webhook Midtrans Sandbox mengarah ke `/api/payments/midtrans-webhook`.
3. Siapkan akun uji sesuai tabel dan pastikan token push `praktikan2` aktif.
4. Urutan eksekusi UAT: **ASLAB -> DASH -> ASPRAK -> FINE -> PAY -> PNOT -> UI**.

---

## 5. Kasus uji

### 5.1 Manajemen laboratorium Aslab & Bulk Insert (UAT-ASLAB)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-ASLAB-01 | Login `aslab` | Buka **Manajemen Lab** -> tambah lab tunggal dengan lokasi, koordinat, radius 100 m, *grace period* 10 menit, denda Rp10.000 | Lab tersimpan di Firestore dan tampil di daftar | FR-ASLAB-01, 02, 10 | P0 |
| UAT-ASLAB-02 | Lab A201 ada | Ubah radius menjadi 120 m dan *grace period* menjadi 15 menit; simpan | Nilai baru tersimpan dan langsung dipakai acuan sesi baru | FR-ASLAB-02, 10 | P0 |
| UAT-ASLAB-03 | Di layar **Bulk Insert Lab** | Tekan **Unduh Template CSV** | File `template_laboratorium.csv` terunduh dengan header yang benar | FR-ASLAB-03, 06 | P0 |
| UAT-ASLAB-04 | Pilih matkul `IF201` | Unggah `uji_lab.csv` (1 baris kolom kosong, 1 baris valid, 1 baris ditolak) | Seluruh baris tampil dalam *ScrollView*; baris kosong ditandai tidak lengkap dan tidak bisa langsung di-`Accept` | FR-ASLAB-03, 07 | P0 |
| UAT-ASLAB-05 | Staging *ScrollView* terbuka | Edit baris kosong hingga lengkap -> tekan **Accept**; tekan **Deny** pada baris ke-3 -> tekan **Simpan Data Diterima** | Hanya baris `accepted` tersimpan di Firestore di bawah `IF201`; baris `denied` dilewati | FR-ASLAB-03, 07 | P0 |
| UAT-ASLAB-06 | Buka **Bulk Insert Praktikan** | Unduh `template_praktikan.csv`, pilih Lab A201, unggah `uji_praktikan.csv`, review *ScrollView*, simpan | Praktikan masuk ke `labMemberships` Lab A201; alur terpisah dari Bulk Lab & Asprak | FR-ASLAB-04, 06, 07 | P0 |
| UAT-ASLAB-07 | Buka **Bulk Insert Asprak** | Unduh `template_asprak.csv`, pilih Lab A201, unggah `uji_asprak.csv`, review *ScrollView*, simpan | Asprak masuk ke `labMemberships` Lab A201; alur terpisah dari Bulk Lab & Praktikan | FR-ASLAB-05, 06, 07 | P0 |
| UAT-ASLAB-08 | Buka **Manajemen Lab** | Verifikasi pemisahan menu bulk insert | Terdapat 3 menu/alur terpisah, tidak ada 1 bulk gabungan | FR-ASLAB-03..05 | P0 |
| UAT-ASLAB-09 | `praktikan1` di Lab A201 | Buka **Pindah Lab**, pindahkan `praktikan1` dan `aslab` dari Lab A201 ke Lab B102 | Keanggotaan berpindah ke Lab B102; jadwal sesi S1 di Lab A201 tetap tidak berpindah | FR-ASLAB-08, 09 | P0 |
| UAT-ASLAB-10 | Login `praktikan1` | Coba akses rute `/(aslab)/lab` langsung | Akses ditolak/diarahkan keluar; write Firestore ditolak rules | FR-ASLAB-01 | P0 |

### 5.2 Dashboard keberlangsungan laboratorium (UAT-DASH)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-DASH-01 | Login `aslab` | Buka tab **Dashboard** | Jumlah laboratorium dan jumlah praktikan sesuai data Firestore | FR-DASH-01 | P0 |
| UAT-DASH-02 | S1 `open` di Lab A201 | Lihat daftar status lab di Dashboard | Lab A201 berstatus **Sedang Berlangsung** lengkap dengan lokasi dan waktu pelaksanaan | FR-DASH-02 | P0 |
| UAT-DASH-03 | S1 `open`, S2 `scheduled` besok | Lihat bagian jadwal | S1 tampil di **Sedang Berlangsung** dan S2 di **Akan Datang** | FR-DASH-03 | P0 |
| UAT-DASH-04 | S3 berstatus `closed` | Lihat bagian riwayat kegiatan | S3 tampil di **Riwayat Kegiatan Laboratorium** | FR-DASH-04 | P0 |
| UAT-DASH-05 | Ada denda lunas Rp10.000 | Lihat bagian riwayat keuangan denda | Rincian pembayaran dan total nominal terverifikasi tampil akurat | FR-DASH-05 | P0 |
| UAT-DASH-06 | Dashboard terbuka | Ganti filter **Hari -> Minggu -> Bulan** | Data jadwal, riwayat kegiatan, dan ringkasan keuangan berubah sesuai periode | FR-DASH-06 | P0 |

### 5.3 Pengelolaan sesi oleh Asprak (UAT-ASPRAK)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-ASPRAK-01 | Login `asprak1` | Buka daftar sesi | Hanya kelas/jadwal/sesi yang memuat `asprak1` (S1) yang tampil; S2 milik `asprak2` tidak tampil | FR-ASPRAK-01 | P0 |
| UAT-ASPRAK-02 | S1 `scheduled`; app `praktikan1` terbuka | `asprak1` menekan **Buka Sesi** | Status S1 di perangkat `praktikan1` berubah **Dibuka** $\le 2$ detik tanpa reload | FR-ASPRAK-02, 03 | P0 |
| UAT-ASPRAK-03 | `praktikan1` & `praktikan2` presensi | `asprak1` memantau daftar presensi S1 | Status tepat waktu dan terlambat muncul realtime | FR-ASPRAK-04 | P0 |
| UAT-ASPRAK-04 | Login `asprak1` | Cek navigasi & coba buka `/aslab/lab` serta tulis langsung ke `laboratories` | Tidak ada menu manajemen lab/distribusi; akses rute diblokir dan tulis Firestore ditolak rules | FR-ASPRAK-05 | P0 |
| UAT-ASPRAK-05 | S1 `open` | `asprak1` menekan **Tutup Sesi** | Status berubah **Ditutup** realtime di aplikasi Praktikan | FR-ASPRAK-02, 03 | P0 |
| UAT-ASPRAK-06 | Ada izin `praktikan3` di S1 | `asprak1` membuka detail izin dan menyetujuinya | Status izin menjadi disetujui dan presensi tercatat `excused` | FR-ASPRAK-04, FR-FINE-06 | P0 |

### 5.4 Perhitungan keterlambatan dan pengelolaan denda (UAT-FINE)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-FINE-01 | S1 `open`, *grace period* 10 menit | `praktikan1` presensi dalam radius tepat pada menit ke-10 | Status tercatat `present_on_time` (Tepat Waktu); 0 tagihan denda dibuat | FR-FINE-01 | P0 |
| UAT-FINE-02 | S1 `open`, *grace period* 10 menit, denda Rp10.000 | `praktikan2` presensi dalam radius pada menit ke-11 | Status tercatat `present_late` (Terlambat); 1 dokumen `fines/{S1}_{uid2}` dibuat dengan nominal Rp10.000 terhubung ke `userId`, `sessionId`, `attendanceId` | FR-FINE-01, 03, 04 | P0 |
| UAT-FINE-03 | `fines/{S1}_{uid2}` sudah ada | Picu ulang permintaan presensi / pembuatan tagihan untuk kejadian yang sama | Tetap hanya ada 1 tagihan (0 duplikasi) | FR-FINE-03 | P0 |
| UAT-FINE-04 | Tagihan `praktikan2` dilunasi via Midtrans | Periksa `attendance/{S1}_{uid2}` dan rekap Asprak | `fines.status = 'success'`, tetapi `attendance.attendanceStatus` **tetap `present_late`** | FR-FINE-05 | P0 |
| UAT-FINE-05 | `praktikan3` ajukan izin S1 | `asprak1` menyetujui izin | Tercatat `attendanceStatus = 'excused'` (tidak menjadi hadir) dan tidak ada dokumen `fines` | FR-FINE-06 | P0 |
| UAT-FINE-06 | `praktikan3` ditolak izinnya | `asprak1` menolak izin | Tidak dicatat hadir dan tidak menimbulkan denda keterlambatan | FR-FINE-06 | P1 |
| UAT-FINE-07 | Ubah *grace period* ke 20 menit & denda ke Rp15.000 | Buat sesi baru lalu uji presensi pada menit ke-15 dan menit ke-25 | Menit ke-15 tepat waktu; menit ke-25 terlambat dengan denda Rp15.000 | FR-FINE-02 | P0 |
| UAT-FINE-08 | `praktikan2` terlambat 5 menit vs 30 menit di sesi berbeda | Bandingkan nominal kedua tagihan | Keduanya menggunakan nominal tetap kebijakan (bukan progresif per menit) | FR-FINE-03 | P1 |

### 5.5 Integrasi Payment Gateway Midtrans Sandbox (UAT-PAY)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-PAY-01 | `praktikan2` punya tagihan `unpaid` | Buka tab **Tagihan** -> ketuk tagihan S1 | Daftar dan rincian tagihan (sesi, keterlambatan, Rp10.000, status `Belum Dibayar`) tampil jelas | FR-PAY-01 | P0 |
| UAT-PAY-02 | Di detail tagihan | Tekan **Bayar Sekarang** | Aplikasi memanggil backend `/api/payments/create`; transaksi `pending` tercatat; WebView Midtrans Snap Sandbox terbuka | FR-PAY-02, 03 | P0 |
| UAT-PAY-03 | Snap WebView terbuka | Pilih metode pembayaran (mis. VA/QRIS) lalu tutup WebView tanpa bayar di Simulator | Status tagihan tetap **`pending`**, bukan `success` | FR-PAY-05, 06 | P0 |
| UAT-PAY-04 | Transaksi `pending` | Selesaikan pembayaran di Midtrans Sandbox Simulator | Webhook masuk ke backend, verifikasi SHA-512 lulus, status `paymentTransactions` dan `fines` berubah menjadi **`success`** realtime | FR-PAY-04, 05, 06 | P0 |
| UAT-PAY-05 | Backend aktif | Kirim HTTP POST palsu ke `/api/payments/midtrans-webhook` dengan `signature_key` salah | Backend menolak dengan `403 Forbidden`; status di Firestore tidak berubah | FR-PAY-04, NFR-SEC-02 | P0 |
| UAT-PAY-06 | Login `praktikan2` | Coba ubah langsung `fines/{id}.status = 'success'` dari klien Firestore | Ditolak oleh `firestore.rules` | FR-PAY-06, NFR-SEC-03 | P0 |
| UAT-PAY-07 | Repo dan build klien | Pindai seluruh folder `src/`, `app.json`, dan `.env` publik terhadap `SB-Mid-server` / `MIDTRANS_SERVER_KEY` | 0 kemunculan *secret key* di sisi klien | FR-PAY-07, NFR-SEC-01 | P0 |
| UAT-PAY-08 | Tagihan baru `unpaid` | Buat transaksi lalu simulasi `expire`/`cancel` di Midtrans Simulator | Webhook memperbarui status menjadi **`failed`**; tombol **Bayar Ulang** aktif kembali | FR-PAY-04, 05 | P0 |
| UAT-PAY-09 | Transaksi `success` dan `failed` ada | Buka **Riwayat Pembayaran** | Kedua percobaan transaksi tampil akurat sesuai status masing-masing | FR-PAY-08 | P0 |

### 5.6 Notifikasi dan riwayat pembayaran (UAT-PNOT)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-PNOT-01 | Notifikasi `praktikan2` aktif | `praktikan2` presensi melewati *grace period* | Menerima push notification **Tagihan Denda Baru**; ketukan membuka detail tagihan | FR-PNOT-01 | P0 |
| UAT-PNOT-02 | Transaksi `pending` | Selesaikan pembayaran di Midtrans Simulator | Menerima push notification **Pembayaran Berhasil**; ketukan membuka riwayat pembayaran | FR-PNOT-02 | P0 |
| UAT-PNOT-03 | Transaksi `pending` | Batalkan/kedaluwarsakan transaksi di Midtrans Simulator | Menerima push notification **Pembayaran Gagal / Butuh Penyelesaian** | FR-PNOT-03 | P0 |
| UAT-PNOT-04 | Webhook `settlement` sudah diproses | Kirim ulang webhook yang sama dari Midtrans | Tidak ada notifikasi ganda; hanya 1 log dedupe di `notificationLogs` | NFR-REL-01 | P0 |
| UAT-PNOT-05 | Ada riwayat pembayaran | Tutup paksa (*force close*) aplikasi, buka kembali, masuk **Riwayat Pembayaran** | Informasi sesi, tanggal tagihan, nominal, waktu transaksi, dan status pembayaran tetap tampil lengkap | FR-PNOT-04, 05 | P0 |
| UAT-PNOT-06 | `praktikan1` tidak punya denda | `praktikan2` membayar denda | `praktikan1` tidak menerima notifikasi pembayaran milik `praktikan2` | FR-PNOT-01..03 | P0 |

### 5.7 Finalisasi antarmuka dan regresi (UAT-UI)

| ID | Prasyarat | Langkah | Hasil yang diharapkan | FR | Prioritas |
|---|---|---|---|---|---|
| UAT-UI-01 | Login bergantian Aslab, Asprak, Praktikan | Periksa navigasi, kartu, badge status, dan mode terang/gelap | Tampilan konsisten, modern, terbaca jelas, semua status memakai label teks | FR-UI-01, NFR-A11Y-01 | P1 |
| UAT-UI-02 | Uji fitur Sprint 3 | Jalankan presensi berbasis lokasi (dalam/luar radius), peta lab, dan notifikasi buka sesi | Seluruh fitur Sprint 3 tetap bekerja tanpa regresi | — | P0 |
| UAT-UI-03 | Uji error jaringan | Matikan internet saat buka Dashboard dan Tagihan | Banner error tampil rapi dengan tombol coba lagi; tidak crash | FR-UI-01 | P1 |
| UAT-UI-04 | Repo bersih | Jalankan `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor` | 0 error | — | P0 |

---

## 6. Kriteria keluar UAT

- 100% kasus **P0** lulus.
- Semua kasus **P1** lulus atau memiliki catatan waiver pemilik produk.
- 0 kebocoran *secret key*, 0 pembaruan status pembayaran dari klien, dan 0 tagihan ganda.
- Empat skenario demo berjalan 2 kali berturut-turut tanpa intervensi manual di luar skenario.

---

## 7. Sign-off

| Peran | Nama | Tanggal | Hasil | Catatan |
|---|---|---|---|---|
| Product owner | | | | |
| QA lead | | | | |
| Dev 1 | | | | |
| Dev 2 | | | | |
| Dev 3 | | | | |
| Dev 4 | | | | |

Status: **PASS / PASS WITH WAIVER / FAIL**

---

# Lampiran C: Pembagian Tugas

> Rincian empat paket kerja Sprint 4, kontrak Hari 1, matriks kepemilikan file, urutan merge, dan aturan anti-konflik.

## 1. Prinsip pembagian

1. **Contract-first:** tipe, nama koleksi, kontrak endpoint Midtrans, dan struktur rute dibekukan pada Hari 1–2.
2. **Satu file, satu pemilik:** setiap file hanya dimodifikasi oleh pemiliknya untuk menghindari konflik merge.
3. **Vertical slice:** masing-masing developer memegang alur end-to-end (layar, hook, service, dan backend/fungsi terkait).
4. **Placeholder handoff:** Dev 1 menyiapkan rute, tipe, dan stub endpoint/rules di awal sprint; Dev 2/3/4 mengisi implementasi pada foldernya masing-masing.
5. **Integrasi bertahap:** checkpoint terjadwal pada Hari 2, 5, 7, 8, 9, dan 10.

---

## 2. Ringkasan pembagian

| Developer | Tema | Hasil utama | Branch |
|---|---|---|---|
| **Dev 1** | Fondasi peran & manajemen lab Aslab | Dependensi CSV, tipe kontrak, koleksi, `firestore.rules`, navigasi peran, Lab CRUD (lokasi/radius/*grace period*), 3 bulk insert terpisah + template + *ScrollView* staging, transfer praktikan & Aslab | `sprint4/dev1-aslab-foundation` |
| **Dev 2** | Sesi Asprak, keterlambatan, denda & izin | Ruang lingkup sesi Asprak, buka/tutup realtime, kalkulator *grace period*, pencatatan `present_on_time`/`present_late`, penerbitan 1 tagihan denda tetap, izin `excused` bebas denda | `sprint4/dev2-asprak-fines` |
| **Dev 3** | Dashboard Aslab & finalisasi UI | Dashboard keberlangsungan lab & keuangan denda, filter Hari/Minggu/Bulan, agregator Firestore, audit & finalisasi antarmuka modern lintas peran | `sprint4/dev3-dashboard-ui` |
| **Dev 4** | Payment Gateway Midtrans & notifikasi pembayaran | Backend `/api/payments/create` & `/api/payments/midtrans-webhook` (SHA-512), UI Tagihan, Midtrans Snap WebView, Riwayat Pembayaran persisten, push notification 3 event pembayaran | `sprint4/dev4-midtrans-notifications` |

### 2.1 Peta ketergantungan

```mermaid
flowchart TD
    D1["Dev 1<br/>Role + Types + Rules + Lab + 3 Bulk Insert + Transfer"]
    D2["Dev 2<br/>Asprak Sesi + Grace Period + Fines + Excused"]
    D3["Dev 3<br/>Aslab Dashboard + Filter + UI Finalization"]
    D4["Dev 4<br/>Midtrans Backend/Webhook + Tagihan/Snap/Riwayat + Push"]

    D1 -->|types, rules, lab policy, route placeholders| D2
    D1 -->|types, lab/membership listeners, route placeholders| D3
    D1 -->|types, rules, route placeholders, env| D4

    D2 --> INT["Integrasi & UAT"]
    D3 --> INT
    D4 --> INT
    D1 --> INT
```

---

## 3. Kontrak yang dibekukan di Hari 1

- **Tipe bersama (`src/types/index.ts`):** `UserRole`, `Course`, `LabMembership`, `Fine`, `FinePaymentStatus`, `PaymentTransaction`, `PaymentStatus`, `BulkInsertKind`, `BulkRowDecision`, `BulkStagingRow`, `DashboardPeriodFilter`, `AttendanceStatus`, `PaymentCreateResult` (sesuai PRD Bagian 10).
- **Koleksi (`src/lib/firebase/firestore.ts`):** penambahan `courses`, `labMemberships`, `fines`, `paymentTransactions`.
- **Fungsi murni keterlambatan (`src/lib/lateness.ts`):**
  ```ts
  export function evaluateAttendanceLateness(params: {
    sessionStartAt: Date;
    recordedAt: Date;
    gracePeriodMinutes: number;
  }): { status: 'present_on_time' | 'present_late'; lateMinutes: number; isLate: boolean };
  ```
- **API Backend Pembayaran:**
  - `POST /api/payments/create` (Bearer Firebase ID Token, body `{ fineId }`) -> `{ orderId, fineId, amount, status, snapToken, snapRedirectUrl }`.
  - `POST /api/payments/midtrans-webhook` (Midtrans JSON payload + SHA-512 verification).

---

## 4. Matriks kepemilikan file

### 4.1 Dev 1 — Fondasi peran & Manajemen Lab Aslab

| File/Folder | Peran |
|---|---|
| `package.json`, `package-lock.json`, `.env.example`, `firestore.rules` | Dependensi, env, dan aturan keamanan |
| `src/types/index.ts`, `src/lib/firebase/firestore.ts` | Kontrak tipe dan koleksi |
| `src/context/auth-context.tsx`, `src/app/_layout.tsx`, `src/app/(aslab)/_layout.tsx`, `src/app/(asprak)/_layout.tsx`, `src/app/(praktikan)/_layout.tsx` | Guard peran dan navigasi utama |
| `src/lib/laboratory-service.ts`, `src/lib/course-service.ts`, `src/lib/bulk-insert-service.ts`, `src/lib/csv-bulk.ts`, `src/lib/transfer-service.ts` | CRUD lab, template CSV, parser, bulk insert, transfer |
| `src/screens/aslab/lab/**`, `src/screens/aslab/bulk/**`, `src/screens/aslab/transfer/**` | UI Manajemen Lab, 3 Bulk Insert, *ScrollView* staging, Transfer |
| `src/app/(aslab)/lab.tsx`, `src/app/aslab/**` | Rute Aslab (selain dashboard) |

### 4.2 Dev 2 — Sesi Asprak, Keterlambatan, Denda & Izin

| File/Folder | Peran |
|---|---|
| `src/lib/lateness.ts`, `src/lib/fine-service.ts` | Kalkulasi *grace period* dan pembuatan/pembacaan tagihan denda |
| `src/lib/attendance-service.ts`, `src/lib/attendance-fallback.ts`, `src/lib/session-service.ts`, `src/lib/session-actions.ts`, `src/lib/permission-service.ts` | Sesi Asprak terbatas, presensi + evaluasi keterlambatan + denda atomik, izin `excused` |
| `src/screens/asprak/**`, `src/app/(asprak)/sesi.tsx`, `src/app/asprak/sesi/[id].tsx` | Layar sesi & presensi Asprak |
| `src/screens/praktikan/presensi-screen.tsx` | Tampilan *grace period* & status terlambat saat presensi |

### 4.3 Dev 3 — Dashboard Aslab & Finalisasi Antarmuka

| File/Folder | Peran |
|---|---|
| `src/lib/dashboard-aggregator.ts` | Agregasi KPI, status lab, jadwal, riwayat kegiatan, keuangan denda, filter Hari/Minggu/Bulan |
| `src/screens/aslab/dashboard/**`, `src/app/(aslab)/dashboard.tsx` | Dashboard keberlangsungan laboratorium & keuangan |
| `src/theme/**`, `src/components/**`, `src/screens/shared/**` | Finalisasi design system, komponen bersama, dan konsistensi tampilan lintas peran |

### 4.4 Dev 4 — Payment Gateway Midtrans & Notifikasi Pembayaran

| File/Folder | Peran |
|---|---|
| `functions/src/payments/**` (atau `server/src/payments/**`) | Endpoint `/api/payments/create`, Midtrans Snap client, `/api/payments/midtrans-webhook` (SHA-512) |
| `functions/src/notifications.ts`, `functions/src/worker.ts`, `functions/src/notification-helpers.ts` | Event notifikasi `fine-created`, `payment-success`, `payment-failed` + dedupe |
| `src/lib/payment-service.ts`, `src/hooks/use-payments.ts` | Pemanggilan backend API & listener tagihan/riwayat pembayaran |
| `src/screens/praktikan/tagihan/**`, `src/screens/praktikan/pembayaran/**` | Layar Daftar Tagihan, Detail Tagihan, Snap WebView, Riwayat Pembayaran persisten |
| `src/app/(praktikan)/tagihan.tsx`, `src/app/praktikan/tagihan/[id].tsx`, `src/app/praktikan/pembayaran/snap.tsx`, `src/app/praktikan/riwayat-pembayaran.tsx` | Rute pembayaran Praktikan |

---

## 5. Detail tugas per developer

### 5.1 Dev 1 — Fondasi & Manajemen Lab Aslab

| ID | Task | Estimasi | Acceptance |
|---|---|---|---|
| D1-01 | Kickoff kontrak, pasang dependensi CSV (`document-picker`, `file-system`, `sharing`), tambah tipe & koleksi | 1 hari | `tsc` lulus; kontrak beku |
| D1-02 | Pemisahan peran `aslab`/`asprak` di auth, guard rute, placeholder navigasi, dan draft `firestore.rules` | 1,5 hari | Aslab dan Asprak terpisah rute dan aksesnya |
| D1-03 | Perbarui Lab CRUD: `courseId`, lokasi/radius, `gracePeriodMinutes`, `lateFineAmount` | 1 hari | UAT-ASLAB-01, 02 lulus |
| D1-04 | Buat utilitas `csv-bulk.ts` + 3 template unduhan CSV terpisah + komponen *ScrollView* staging (`accept`/`deny`/`edit`/isi kosong) | 2 hari | UAT-ASLAB-03..05 lulus |
| D1-05 | Buat 3 layar *single/bulk insert* terpisah (Lab per matkul, Praktikan ke lab, Asprak ke lab) | 2 hari | UAT-ASLAB-06..08 lulus |
| D1-06 | Buat layar & service transfer praktikan dan Aslab antar-lab (tanpa pindah jadwal) + finalisasi rules | 1,5 hari | UAT-ASLAB-09, 10 lulus |

### 5.2 Dev 2 — Sesi Asprak, Keterlambatan, Denda & Izin

| ID | Task | Estimasi | Acceptance |
|---|---|---|---|
| D2-01 | Batasi query & layar sesi Asprak sesuai `asprakIds`; pastikan buka/tutup sesi realtime & snapshot kebijakan lab | 2 hari | UAT-ASPRAK-01..05 lulus |
| D2-02 | Implementasi `lateness.ts` (*grace period* WIB) dan integrasi ke jalur presensi | 2 hari | UAT-FINE-01, 02, 07 lulus |
| D2-03 | Implementasi `fine-service.ts` (ID deterministik `fines/{sessionId}_{uid}`, nominal tetap, relasi user/sesi/presensi) | 2 hari | UAT-FINE-03, 04, 08 lulus |
| D2-04 | Sempurnakan peninjauan izin Asprak agar menghasilkan `attendanceStatus = 'excused'` bebas denda tanpa mengubah ke hadir | 1,5 hari | UAT-ASPRAK-06, UAT-FINE-05, 06 lulus |
| D2-05 | Pembaruan UI indikator *grace period* & status terlambat pada layar Presensi dan Rekap + UAT | 1,5 hari | Semua P0 ASPRAK & FINE lulus |

### 5.3 Dev 3 — Dashboard Aslab & Finalisasi Antarmuka

| ID | Task | Estimasi | Acceptance |
|---|---|---|---|
| D3-01 | Buat `dashboard-aggregator.ts` untuk KPI, status lab, jadwal berjalan/mendatang, riwayat kegiatan, keuangan denda, dan filter Hari/Minggu/Bulan | 2 hari | Perhitungan periode WIB akurat |
| D3-02 | Bangun layar Dashboard Aslab realtime dengan filter segmen dan daftar terstruktur | 2,5 hari | UAT-DASH-01..06 lulus |
| D3-03 | Audit dan finalisasi design token (`src/theme/**`) serta komponen bersama (kartu, badge status, empty/error/loading states) | 2,5 hari | Konsistensi visual terang/gelap |
| D3-04 | Penyelarasan akhir layar Aslab, Asprak, dan Praktikan + UAT Dashboard & UI | 2 hari | UAT-UI-01..03 lulus |

### 5.4 Dev 4 — Midtrans Sandbox & Notifikasi Pembayaran

| ID | Task | Estimasi | Acceptance |
|---|---|---|---|
| D4-01 | Siapkan Midtrans Sandbox & bangun endpoint `POST /api/payments/create` (verifikasi Firebase ID Token + Midtrans Snap + tulis `pending`) | 2 hari | UAT-PAY-02, 07 lulus |
| D4-02 | Bangun endpoint `POST /api/payments/midtrans-webhook` (verifikasi SHA-512 + update atomik `paymentTransactions` & `fines` tanpa ubah `attendanceStatus`) | 2 hari | UAT-PAY-04, 05, UAT-FINE-04 lulus |
| D4-03 | Bangun UI Daftar Tagihan, Detail Tagihan, Midtrans Snap WebView, dan Riwayat Pembayaran persisten | 2,5 hari | UAT-PAY-01, 03, 08, 09, UAT-PNOT-05 lulus |
| D4-04 | Integrasikan 3 notifikasi pembayaran (`fine-created`, `payment-success`, `payment-failed`) dengan dedupe dan deep link | 1,5 hari | UAT-PNOT-01..04, 06 lulus |
| D4-05 | Deploy backend HTTPS, konfigurasi Webhook Midtrans Sandbox, dan eksekusi UAT pembayaran | 1 hari | Semua P0 PAY & PNOT lulus |

---

## 6. Checkpoint integrasi dan ringkasan beban

| Checkpoint | Waktu | Kriteria | Penanggung jawab |
|---|---|---|---|
| CP0 | Akhir Hari 2 | Kontrak tipe, peran, rules awal, dan placeholder rute siap | Dev 1 |
| CP1 | Akhir Hari 5 | Lab CRUD + bulk insert, sesi Asprak + denda, dashboard awal, endpoint Midtrans aktif | Semua |
| CP2 | Akhir Hari 7 | Staging *ScrollView*, transfer, webhook Midtrans terverifikasi, notifikasi pembayaran, UI konsisten | Semua |
| CP3 | Akhir Hari 8 | Integrasi penuh, rules final ter-deploy, `tsc` & `lint` 0 error | Dev 1 |
| CP4 | Akhir Hari 9 | Seluruh UAT P0 lulus beserta bukti | Semua |
| CP5 | Hari 10 | Demo rehearsal 2x siap presentasi | Semua |

| Dev | Estimasi | Buffer integrasi & UAT | Total |
|---|---|---|---|
| Dev 1 | 9 hari | 1 hari | 10 hari |
| Dev 2 | 9 hari | 1 hari | 10 hari |
| Dev 3 | 9 hari | 1 hari | 10 hari |
| Dev 4 | 9 hari | 1 hari | 10 hari |
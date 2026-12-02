/**
 * Fallback presensi berbasis lokasi tanpa Cloud Functions (PRD 14.1).
 *
 * Dipakai selama project Firebase masih paket Spark. Validasinya sama dengan callable
 * (`validasiPresensi`), tetapi dijalankan di aplikasi. Firestore rules memeriksa ulang
 * sesi dibuka, enrollment, lab aktif, dan kelengkapan bukti lokasi. Jarak, akurasi, dan
 * deteksi lokasi palsu hanya diperiksa di aplikasi (client-enforced), karena rules tidak
 * punya fungsi trigonometri untuk Haversine.
 *
 * Sprint 4 (Dev 2): presensi setelah `lateAfter` sesi tercatat `present_late` dan, di
 * transaksi yang sama, dibuat tepat satu tagihan `fines/{sessionId}_{uid}`. Rules menilai
 * ulang status terhadap jam server (`request.time`), jadi jam HP tidak bisa dipakai curang.
 */

import { collection, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';

import { buatGagal, hasilGagalDariGalat } from '@/lib/attendance-errors';
import { validasiPresensi, type HasilValidasi, type LabPresensi, type SesiPresensi } from '@/lib/attendance-rules';
import type { DevicePosition } from '@/lib/device-location';
import { getEnrollmentsByUser } from '@/lib/enrollment-service';
import { buildFineDoc, fineIdFor } from '@/lib/fine-service';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { haversineMeters } from '@/lib/geo';
import { evaluasiTerhadapBatas, tanggalSesi, type HasilKeterlambatan } from '@/lib/lateness';
import { notifyFineCreated } from '@/lib/payment-service';
import { DEFAULT_LATE_FINE_AMOUNT, type AttendanceSubmitResult, type UserProfile } from '@/types';

export type ProfilPresensi = Pick<UserProfile, 'id' | 'name' | 'nim'>;

/** Membatalkan transaksi tanpa menulis apa pun ketika validasi menolak */
class TolakPresensi extends Error {
  constructor(readonly hasil: Extract<HasilValidasi, { ok: false }>) {
    super(hasil.code);
  }
}

function teks(nilai: unknown): string {
  return typeof nilai === 'string' ? nilai : '';
}

function angka(nilai: unknown): number {
  return typeof nilai === 'number' && Number.isFinite(nilai) ? nilai : Number.NaN;
}

function sesiDari(data: Record<string, unknown> | undefined): SesiPresensi | null {
  if (!data) return null;
  const status = data.status;
  return { status: status === 'open' || status === 'closed' ? status : 'scheduled' };
}

function labDari(data: Record<string, unknown> | undefined): LabPresensi | null {
  if (!data) return null;
  return {
    isActive: data.isActive === true,
    latitude: angka(data.latitude),
    longitude: angka(data.longitude),
    radiusMeters: angka(data.radiusMeters),
  };
}

function keDate(nilai: unknown): Date | null {
  if (nilai && typeof (nilai as { toDate?: unknown }).toDate === 'function') {
    return (nilai as { toDate(): Date }).toDate();
  }
  return null;
}

function keIso(nilai: unknown): string | null {
  return keDate(nilai)?.toISOString() ?? null;
}

/** Jarak dari batas yang masih dianggap "tepat di garis" untuk percobaan ulang (jam HP bisa meleset). */
const AMBANG_BATAS_MS = 2 * 60_000;

/**
 * Selisih jam server dan jam perangkat dari presensi terakhir, supaya evaluasi di HP mendekati
 * `request.time` di rules. Hanya perkiraan; rules tetap penentu.
 */
let selisihJamServerMs = 0;

/** Status keterlambatan menurut batas sesi; sesi lama tanpa `lateAfter` selalu tepat waktu. */
function nilaiKeterlambatan(batas: Date | null, sekarang: Date, balik: boolean): HasilKeterlambatan {
  if (!batas) return { status: 'present_on_time', lateMinutes: 0, isLate: false };
  const hasil = evaluasiTerhadapBatas(batas, sekarang);
  if (!balik) return hasil;
  // Percobaan ulang di garis batas: pakai status sebaliknya.
  return hasil.isLate
    ? { status: 'present_on_time', lateMinutes: 0, isLate: false }
    : { status: 'present_late', lateMinutes: 1, isLate: true };
}

function ditolakRules(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'permission-denied';
}

export async function submitAttendanceViaTransaction(
  sessionId: string,
  position: DevicePosition,
  profile: ProfilPresensi,
): Promise<AttendanceSubmitResult> {
  const db = getDb();
  const uid = profile.id;
  const attendanceId = `${sessionId}_${uid}`;
  const attendanceRef = doc(db, COLLECTIONS.attendance, attendanceId);

  try {
    // Enrollment dibaca lewat query sebelum transaksi: rules `enrollments` menolak get
    // dokumen yang tidak ada, sehingga bukan peserta akan terbaca sebagai permission-denied.
    const kelasSaya = new Set((await getEnrollmentsByUser(uid)).map((item) => item.classId));

    // Rules attendance menolak `get` dokumen yang belum ada karena `resource.data.userId`
    // bernilai null. Anggap permission-denied sebagai "belum presensi"; create kedua tetap
    // ditolak rules karena dokumen yang sudah ada hanya bisa di-update oleh asisten.
    let sudahPresensi = false;
    try {
      sudahPresensi = (await getDoc(attendanceRef)).exists();
    } catch (error) {
      if ((error as { code?: string }).code !== 'permission-denied') throw error;
    }

    let batasSesi: Date | null = null;
    const catat = (balik: boolean) =>
      runTransaction(db, async (tx) => {
        const sessionSnap = await tx.get(doc(db, COLLECTIONS.sessions, sessionId));
        const dataSesi = sessionSnap.exists() ? sessionSnap.data() : undefined;
        const laboratoryId = teks(dataSesi?.laboratoryId);
        const labSnap = laboratoryId ? await tx.get(doc(db, COLLECTIONS.laboratories, laboratoryId)) : null;

        const dataLab = labSnap?.exists() ? labSnap.data() : undefined;
        const lab = labDari(dataLab);
        const distanceMeters = lab ? haversineMeters(position, lab) : Number.NaN;

        const validasi = validasiPresensi({
          sesi: sesiDari(dataSesi),
          terdaftar: kelasSaya.has(teks(dataSesi?.classId)),
          lab,
          sudahPresensi,
          posisi: { accuracyMeters: position.accuracyMeters, mocked: position.mocked },
          distanceMeters,
        });
        if (!validasi.ok) throw new TolakPresensi(validasi);

        batasSesi = keDate(dataSesi?.lateAfter);
        const sekarang = new Date(Date.now() + selisihJamServerMs);
        const telat = nilaiKeterlambatan(batasSesi, sekarang, balik);
        const fineId = telat.isLate ? fineIdFor(sessionId, uid) : null;
        const amount =
          typeof dataSesi?.lateFineAmount === 'number' ? dataSesi.lateFineAmount : DEFAULT_LATE_FINE_AMOUNT;

        const presensi = {
          sessionId,
          userId: uid,
          userName: profile.name,
          userNim: profile.nim,
          recordedAt: serverTimestamp(),
          latitude: position.latitude,
          longitude: position.longitude,
          accuracyMeters: position.accuracyMeters,
          distanceMeters: validasi.distanceMeters,
          radiusMeters: validasi.radiusMeters,
          laboratoryId,
          locationVerifiedAt: serverTimestamp(),
          mocked: position.mocked,
          source: 'location',
          attendanceStatus: telat.status,
          lateMinutes: telat.lateMinutes,
          gracePeriodMinutes:
            typeof dataSesi?.gracePeriodMinutes === 'number' ? dataSesi.gracePeriodMinutes : null,
          fineId,
        };

        // Presensi, tagihan, dan audit log dalam satu transaksi, sama dengan callable.
        tx.set(attendanceRef, presensi);
        tx.set(doc(collection(db, COLLECTIONS.auditLogs)), {
          action: 'SUBMIT_ATTENDANCE',
          collection: COLLECTIONS.attendance,
          docId: attendanceId,
          actorUid: uid,
          actorRole: 'praktikan',
          before: null,
          after: presensi,
          timestamp: serverTimestamp(),
        });

        if (fineId) {
          const tagihan = buildFineDoc(
            {
              sessionId,
              userId: uid,
              userName: profile.name,
              userNim: profile.nim,
              sessionTitle: teks(dataSesi?.title),
              sessionDate: tanggalSesi(dataSesi?.date),
              classId: teks(dataSesi?.classId),
              laboratoryId,
              lateMinutes: telat.lateMinutes,
              amount,
            },
            serverTimestamp()
          );
          tx.set(doc(db, COLLECTIONS.fines, fineId), tagihan);
          tx.set(doc(collection(db, COLLECTIONS.auditLogs)), {
            action: 'CREATE_FINE',
            collection: COLLECTIONS.fines,
            docId: fineId,
            actorUid: uid,
            actorRole: 'praktikan',
            before: null,
            after: { amount, lateMinutes: telat.lateMinutes, attendanceId },
            timestamp: serverTimestamp(),
          });
        }

        return { validasi, telat, fine: fineId ? { id: fineId, amount } : null };
      });

    let hasil: Awaited<ReturnType<typeof catat>>;
    try {
      hasil = await catat(false);
    } catch (error) {
      // Rules menilai status terhadap jam server. Bila jam HP meleset tepat di garis batas,
      // ulangi sekali dengan status sebaliknya; selain itu galat diteruskan apa adanya.
      const batas = batasSesi as Date | null;
      const dekatBatas =
        batas !== null && Math.abs(Date.now() + selisihJamServerMs - batas.getTime()) <= AMBANG_BATAS_MS;
      if (!ditolakRules(error) || !dekatBatas) throw error;
      hasil = await catat(true);
    }

    // Notifikasi "Tagihan Denda Baru" (FR-PNOT-01) dipicu setelah transaksi berhasil, bukan
    // di dalamnya: transaksi bisa diulang Firestore, dan tagihan harus sudah ada saat backend
    // membacanya. Tidak ditunggu dan galatnya diabaikan, supaya presensi tidak tertahan oleh
    // jaringan backend; backend memeriksa pemilik tagihan dan mencegah kiriman ganda.
    if (hasil.fine) {
      notifyFineCreated(hasil.fine.id).catch(() => undefined);
    }

    // Jam tercatat dibaca dari server; bila gagal dibaca, jam perangkat cukup untuk tampilan
    // karena listener presensi akan memperbaruinya.
    const jamPerangkat = Date.now();
    let recordedAt = new Date(jamPerangkat).toISOString();
    try {
      const dariServer = keIso((await getDoc(attendanceRef)).data()?.recordedAt);
      if (dariServer) {
        recordedAt = dariServer;
        selisihJamServerMs = new Date(dariServer).getTime() - jamPerangkat;
      }
    } catch {
      // Presensi sudah tercatat; kegagalan membaca ulang tidak mengubah hasil.
    }

    return {
      ok: true,
      recordedAt,
      distanceMeters: hasil.validasi.distanceMeters,
      radiusMeters: hasil.validasi.radiusMeters,
      attendanceStatus: hasil.telat.status,
      lateMinutes: hasil.telat.lateMinutes,
      fine: hasil.fine,
    };
  } catch (error) {
    if (error instanceof TolakPresensi) {
      const { code, distanceMeters, radiusMeters } = error.hasil;
      return buatGagal(code, { distanceMeters, radiusMeters });
    }
    return hasilGagalDariGalat(error);
  }
}

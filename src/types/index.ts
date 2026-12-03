/**
 * Tipe data inti aplikasi presensi praktikum.
 * Digunakan oleh semua programmer.
 */

import type { Timestamp } from 'firebase/firestore';

/**
 * Peran pengguna (Sprint 4). Akun lama berperan `asisten` dibaca sebagai `asprak`
 * oleh `normalizeUserRole` (src/lib/roles.ts) sampai Admin memperbaruinya.
 */
export type UserRole = 'praktikan' | 'asprak' | 'aslab' | 'admin';

/** @deprecated Pakai `UserRole`. Alias ini hanya agar impor lama tetap valid. */
export type Role = UserRole;

/** Status sesi praktikum */
export type SessionStatus = 'scheduled' | 'open' | 'closed';

/** Data pengguna */
export interface User {
  id: string;
  name: string;
  nim: string; // NIM untuk praktikan, kode/NIP untuk asprak dan aslab
  role: UserRole;
}

/** Profil lengkap pengguna di koleksi `users` */
export interface UserProfile extends User {
  email: string;
  isAdmin: boolean;
  roleUpdatedBy?: string;
  roleUpdatedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  expoPushToken?: string | null;
  pushPlatform?: 'android' | 'ios' | null;
  pushUpdatedAt?: Timestamp | null;
}

/** Input form registrasi praktikan */
export interface RegisterInput {
  name: string;
  nim: string;
  email: string;
  password: string;
  confirmPassword: string;
}

/** Catatan audit perubahan data */
export interface AuditLog {
  id: string;
  action: string;
  collection: string;
  docId: string;
  actorUid: string;
  actorRole: Role | null;
  before: unknown | null;
  after: unknown | null;
  timestamp: Timestamp | null;
}

/** Data sesi praktikum */
export interface Session {
  id: string;
  title: string; // e.g. "Praktikum Basis Data - Pertemuan 3"
  course: string; // e.g. "Basis Data"
  date: string; // ISO date string (YYYY-MM-DD)
  time: string; // e.g. "08:00 - 10:00"
  room: string; // e.g. "Lab Komputer A"
  assistantId: string; // ID asisten penanggung jawab
  status: SessionStatus;
  /** Kosong berarti laboratorium belum diatur (data lama). */
  laboratoryId: string;
}

/** Catatan kehadiran (presensi) */
export interface AttendanceRecord {
  id: string;
  sessionId: string;
  userId: string;
  userName: string;
  timestamp: string; // ISO datetime saat presensi tercatat
  /** Sprint 4 (Dev 2): tidak ada pada presensi lama, dibaca tepat waktu. */
  attendanceStatus?: AttendanceStatus;
}

// ─── Sprint 2: Skema Firestore (Data Praktikum - Dev 2) ──────────────────────

/**
 * Representasi waktu yang kompatibel dengan data mock (string/Date)
 * maupun Firestore Timestamp tanpa mengikat tipe ke SDK tertentu.
 */
export type TimestampValue = string | Date | { toDate(): Date };

/** Dokumen pada koleksi `classes/{classId}` */
export interface PracticumClass {
  id: string;
  name: string;
  description: string;
  assistantId: string;
  createdAt: TimestampValue;
}

/** Input untuk membuat kelas baru */
export interface CreateClassInput {
  name: string;
  description: string;
  assistantId: string;
}

/** Input untuk memperbarui kelas */
export interface UpdateClassInput {
  name?: string;
  description?: string;
}

/** Dokumen pada koleksi `enrollments/{enrollmentId}` */
export interface Enrollment {
  id: string;
  classId: string;
  userId: string;
  userName: string;
  enrolledAt: TimestampValue;
}

/** Input untuk menambahkan peserta ke kelas */
export interface CreateEnrollmentInput {
  classId: string;
  userId: string;
  userName: string;
}

/** Dokumen pada koleksi `sessions/{sessionId}` (skema Sprint 2 + Sprint 3) */
export interface PraktikumSession {
  id: string;
  classId: string;
  title: string;
  date: TimestampValue;
  startTime: string; // "08:00"
  endTime: string; // "10:00"
  room: string;
  assistantId: string;
  /**
   * Nama asisten saat sesi dibuat. Disimpan di sesi karena praktikan tidak boleh
   * membaca `users` milik orang lain. Kosong/tidak ada pada sesi lama.
   */
  assistantName?: string;
  status: SessionStatus;
  /** Kosong untuk sesi lama yang belum punya laboratorium. */
  laboratoryId: string;
  createdAt: TimestampValue;
  /**
   * Sprint 4. Opsional sampai Dev 2 mengisinya di session-service:
   * UID Asprak yang bertanggung jawab atas sesi ini (BR-06).
   */
  asprakIds?: string[];
  /** Sprint 4. Snapshot kebijakan lab saat sesi dibuat/dibuka (D-06). */
  gracePeriodMinutes?: number;
  lateFineAmount?: number;
  openedAt?: TimestampValue | null;
}

/** Input untuk membuat sesi praktikum baru */
export interface CreateSessionInput {
  classId: string;
  title: string;
  date: TimestampValue;
  startTime: string;
  endTime: string;
  room: string;
  assistantId: string;
  laboratoryId: string;
}

/** Input untuk memperbarui sesi praktikum */
export interface UpdateSessionInput {
  classId?: string;
  title?: string;
  date?: TimestampValue;
  startTime?: string;
  endTime?: string;
  room?: string;
  laboratoryId?: string;
}

// ─── Sprint 3: Laboratorium & Presensi Lokasi (Dev 1) ───────────────────────

/** Dokumen pada koleksi `laboratories/{labId}` */
export interface Laboratory {
  id: string;
  name: string;
  code: string;
  building: string;
  floor: string;
  room: string;
  latitude: number;
  longitude: number;
  radiusMeters: number; // 10 sampai 500
  description: string;
  isActive: boolean;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
  updatedBy: string; // UID aslab
  /**
   * Field Sprint 4. Opsional di tipe supaya fixture/test lama tetap valid, tetapi
   * `toLaboratory` selalu mengisinya saat membaca dari Firestore. Untuk nilai
   * kebijakan yang pasti, pakai `resolveLabPolicy` (src/lib/laboratory-policy.ts).
   */
  /** Mata kuliah lab ini; kosong untuk lab Sprint 3 yang belum dikaitkan. */
  courseId?: string;
  /** UID Aslab yang mengelola lab ini. */
  aslabIds?: string[];
  /** Toleransi keterlambatan, 0-120 menit (default 15). */
  gracePeriodMinutes?: number;
  /** Nominal denda tetap, Rp1.000-Rp500.000 (default Rp10.000). */
  lateFineAmount?: number;
}

export const DEFAULT_GRACE_PERIOD_MINUTES = 15;
export const DEFAULT_LATE_FINE_AMOUNT = 10_000;
export const MIN_GRACE_PERIOD_MINUTES = 0;
export const MAX_GRACE_PERIOD_MINUTES = 120;
export const MIN_LATE_FINE_AMOUNT = 1_000;
export const MAX_LATE_FINE_AMOUNT = 500_000;

/** Input untuk membuat laboratorium baru */
export interface CreateLaboratoryInput {
  name: string;
  code: string;
  building: string;
  floor: string;
  room: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  description: string;
  /** Sprint 4. Kosong = belum dikaitkan ke mata kuliah. */
  courseId?: string;
  /** Sprint 4. Default 15 bila kosong. */
  gracePeriodMinutes?: number;
  /** Sprint 4. Default 10.000 bila kosong. */
  lateFineAmount?: number;
}

/** Input untuk memperbarui laboratorium */
export interface UpdateLaboratoryInput extends Partial<CreateLaboratoryInput> {
  isActive?: boolean;
}

/** Kode kegagalan presensi berbasis lokasi (klien dan callable) */
export type AttendanceFailureCode =
    | 'SESSION_NOT_FOUND'
    | 'SESSION_NOT_OPEN'
    | 'NOT_ENROLLED'
    | 'LAB_NOT_SET'
    | 'LAB_INACTIVE'
    | 'OUT_OF_RADIUS'
    | 'LOCATION_INACCURATE'
    | 'MOCK_LOCATION'
    | 'ALREADY_PRESENT'
    | 'NETWORK'
    | 'UNKNOWN';

/** Hasil pengiriman presensi ke callable `submitAttendance` */
export type AttendanceSubmitResult =
    | {
  ok: true;
  recordedAt: string;
  distanceMeters: number;
  radiusMeters: number;
  /** Sprint 4 (Dev 2): hasil evaluasi grace period. Tidak ada berarti tepat waktu. */
  attendanceStatus?: 'present_on_time' | 'present_late';
  lateMinutes?: number;
  /** Tagihan denda yang dibuat bersama presensi terlambat; null bila tepat waktu. */
  fine?: { id: string; amount: number } | null;
}
    | {
  ok: false;
  code: AttendanceFailureCode;
  message: string;
  distanceMeters?: number;
  radiusMeters?: number;
};

// ─── Sprint 3: Notifikasi & Perangkat (Dev 4) ───────────────────────────────

/** Status izin dan ketersediaan notifikasi di perangkat */
export type NotificationStatus =
    | 'idle'
    | 'requesting'
    | 'granted'
    | 'denied'
    | 'blocked'
    | 'unsupported'
    | 'error';

/** Nilai context notifikasi */
export interface NotificationContextValue {
  status: NotificationStatus;
  token: string | null;
  lastError: string | null;
  enableNotifications(): Promise<void>;
  openSettings(): Promise<void>;
  refresh(): Promise<void>;
}

/** Jenis event notifikasi */
export type NotificationEventType =
    | 'session-open'
    | 'session-schedule-changed'
    | 'permission-approved'
    | 'permission-rejected'
    | 'fine-created'
    | 'payment-success'
    | 'payment-failed';

/** Payload data dalam push notification */
export interface NotificationPayloadData {
  type: NotificationEventType;
  sessionId?: string;
  permissionId?: string;
  url: string;
}

/** Status proses pengiriman di notificationLogs */
export type NotificationLogStatus =
    | 'processing'
    | 'sent'
    | 'partial'
    | 'failed'
    | 'skipped';

/** Dokumen pada koleksi notificationLogs/{dedupeKey} */
export interface NotificationLog {
  id?: string;
  eventType: NotificationEventType;
  sourceCollection: 'sessions' | 'permissionRequests';
  sourceId: string;
  recipientIds: string[];
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  status: NotificationLogStatus;
  error: string | null;
  createdAt: TimestampValue;
  completedAt: TimestampValue | null;
}

// ─── Sprint 4: kontrak yang dibeku Hari 1 (Dev 1) ────────────────────────────

/** Dokumen `courses/{courseId}` */
export interface Course {
  id: string;
  code: string; // mis. IF201
  name: string; // mis. Basis Data
  semester: string; // mis. 2026/2027-Ganjil
  aslabIds: string[]; // UID Aslab penanggung jawab
  isActive: boolean;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

export type LabMemberRole = 'praktikan' | 'asprak' | 'aslab';

/** Dokumen `labMemberships/{laboratoryId}_{userId}` */
export interface LabMembership {
  id: string; // "{laboratoryId}_{userId}"
  laboratoryId: string;
  courseId: string;
  userId: string;
  userName: string;
  userNim: string;
  userEmail: string;
  memberRole: LabMemberRole;
  isActive: boolean;
  assignedBy: string; // UID Aslab
  assignedAt: TimestampValue;
  updatedAt: TimestampValue;
}

export type FinePaymentStatus = 'unpaid' | 'pending' | 'success' | 'failed';

/** Alasan tagihan denda (Sprint 4 kesepakatan tim): 'late' = keterlambatan, 'absent' = tidak hadir tanpa izin */
export type FineReason = 'late' | 'absent';

/** Dokumen `fines/{sessionId}_{userId}` */
export interface Fine {
  id: string; // "{sessionId}_{userId}"
  userId: string;
  userName: string;
  userNim: string;
  sessionId: string;
  sessionTitle: string;
  sessionDate: string; // YYYY-MM-DD
  classId: string;
  laboratoryId: string;
  attendanceId: string | null; // "{sessionId}_{userId}" atau null untuk denda alpa
  /** Sprint 4: membedakan denda keterlambatan vs denda alpa */
  reason: FineReason;
  lateMinutes: number;
  amount: number; // nominal tetap (IDR)
  status: FinePaymentStatus;
  latestOrderId: string | null;
  paidAt: TimestampValue | null;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

export type PaymentStatus = 'pending' | 'success' | 'failed';

/** Dokumen `paymentTransactions/{orderId}` (ditulis hanya oleh backend) */
export interface PaymentTransaction {
  orderId: string;
  fineId: string;
  userId: string;
  sessionId: string;
  sessionTitle: string;
  fineCreatedAt: TimestampValue;
  amount: number;
  status: PaymentStatus;
  paymentType: string | null;
  midtransTransactionId: string | null;
  midtransTransactionStatus: string | null;
  snapToken: string;
  snapRedirectUrl: string;
  transactionTime: TimestampValue | null;
  webhookVerifiedAt: TimestampValue | null;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

export type AttendanceStatus = 'present_on_time' | 'present_late' | 'excused';

export type BulkInsertKind = 'laboratories' | 'praktikan' | 'asprak';

export type BulkRowDecision = 'pending' | 'accepted' | 'denied';

/** Satu baris CSV di staging ScrollView sebelum ditulis ke Firestore. */
export interface BulkStagingRow<T> {
  rowIndex: number;
  data: T;
  missingFields: string[];
  validationErrors: string[];
  decision: BulkRowDecision;
}

export type DashboardPeriodFilter = 'day' | 'week' | 'month';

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
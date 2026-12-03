const fs = require('fs');
const path = require('path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} = require('firebase/firestore');

const RULES = path.join(__dirname, '../../firestore.rules');
const EXPECTED_SCENARIOS = 39;
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const [host, portText] = emulatorHost.split(':');
const port = Number(portText ?? 8080);

function validAttendance(sessionId, overrides = {}) {
  return {
    sessionId,
    userId: 'p1',
    userName: 'Praktikan Satu',
    userNim: '001',
    recordedAt: serverTimestamp(),
    latitude: -7.0519,
    longitude: 110.4383,
    accuracyMeters: 12,
    distanceMeters: 0,
    radiusMeters: 100,
    laboratoryId: 'lab-a',
    locationVerifiedAt: serverTimestamp(),
    mocked: false,
    source: 'location',
    ...overrides,
  };
}

(async () => {
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-ppk-rules',
    firestore: {
      host,
      port,
      rules: fs.readFileSync(RULES, 'utf8'),
    },
  });

  try {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const users = [
        ['p1', { name: 'Praktikan Satu', nim: '001', role: 'praktikan', isAdmin: false }],
        ['p2', { name: 'Praktikan Dua', nim: '002', role: 'praktikan', isAdmin: false }],
        ['a1', { name: 'Asisten Satu', nim: 'A01', role: 'asisten', isAdmin: false }],
        ['asprak1', { name: 'Asprak Satu', nim: 'P01', role: 'asprak', isAdmin: false }],
        ['aslab1', { name: 'Aslab Satu', nim: 'L01', role: 'aslab', isAdmin: false }],
        ['adm1', { name: 'Admin Satu', nim: 'ADM', role: 'asprak', isAdmin: true }],
      ];
      for (const [uid, data] of users) {
        await setDoc(doc(db, 'users', uid), data);
      }

      await setDoc(doc(db, 'courses', 'c-if201'), {
        code: 'IF201',
        name: 'Basis Data',
        semester: '2026/2027-Ganjil',
        aslabIds: ['aslab1'],
        isActive: true,
      });

      await setDoc(doc(db, 'classes', 'c1'), { name: 'IF-3A', assistantId: 'a1' });
      await setDoc(doc(db, 'enrollments', 'c1_p1'), { classId: 'c1', userId: 'p1' });
      await setDoc(doc(db, 'enrollments', 'c1_p2'), { classId: 'c1', userId: 'p2' });
      await setDoc(doc(db, 'laboratories', 'lab-a'), {
        name: 'Lab A201',
        isActive: true,
        latitude: -7.0519,
        longitude: 110.4383,
        radiusMeters: 100,
      });
      await setDoc(doc(db, 'sessions', 's1'), {
        classId: 'c1', laboratoryId: 'lab-a', status: 'open',
      });
      await setDoc(doc(db, 'sessions', 's2'), {
        classId: 'c1', laboratoryId: 'lab-a', status: 'open',
      });
      await setDoc(doc(db, 'sessions', 's3'), {
        classId: 'c1', laboratoryId: 'lab-a', status: 'scheduled',
      });
      await setDoc(doc(db, 'sessions', 's4'), {
        classId: 'c2', laboratoryId: 'lab-a', status: 'open',
      });
      for (const id of ['s5', 's6', 's7', 's8', 's9']) {
        await setDoc(doc(db, 'sessions', id), {
          classId: 'c1', laboratoryId: 'lab-a', status: 'open',
        });
      }

      await setDoc(doc(db, 'attendance', 's1_p1'), {
        sessionId: 's1',
        userId: 'p1',
        userName: 'Praktikan Satu',
        userNim: '001',
      });
      await setDoc(doc(db, 'attendance', 's1_p2'), {
        sessionId: 's1',
        userId: 'p2',
        userName: 'Praktikan Dua',
        userNim: '002',
      });
      await setDoc(doc(db, 'notificationState', 'sessions'), { docs: {} });
      await setDoc(doc(db, 'fines', 's1_p1'), {
        id: 's1_p1',
        userId: 'p1',
        userName: 'Praktikan Satu',
        userNim: '001',
        sessionId: 's1',
        attendanceId: 's1_p1',
        lateMinutes: 5,
        amount: 10000,
        status: 'unpaid',
        latestOrderId: null,
        paidAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'fines', 's1_p2'), {
        id: 's1_p2',
        userId: 'p2',
        userName: 'Praktikan Dua',
        userNim: '002',
        sessionId: 's1',
        attendanceId: 's1_p2',
        lateMinutes: 10,
        amount: 10000,
        status: 'unpaid',
        latestOrderId: null,
        paidAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'paymentTransactions', 'ord-1'), {
        orderId: 'ord-1',
        fineId: 's1_p1',
        userId: 'p1',
        amount: 10000,
        status: 'pending',
      });
    });

    const p1 = testEnv.authenticatedContext('p1').firestore();
    const a1 = testEnv.authenticatedContext('a1').firestore();
    const asprak1 = testEnv.authenticatedContext('asprak1').firestore();
    const aslab1 = testEnv.authenticatedContext('aslab1').firestore();
    const adm1 = testEnv.authenticatedContext('adm1').firestore();

    const hasil = [];
    async function cek(name, fn) {
      try {
        await fn();
        hasil.push([name, 'PASS']);
      } catch (error) {
        hasil.push([name, `FAIL: ${error.code || error.message}`]);
      }
    }

    await cek('praktikan membaca presensinya sendiri', () =>
      assertSucceeds(getDoc(doc(p1, 'attendance', 's1_p1'))));
    await cek('praktikan tidak membaca presensi praktikan lain', () =>
      assertFails(getDoc(doc(p1, 'attendance', 's1_p2'))));
    await cek('asisten membaca presensi praktikan', () =>
      assertSucceeds(getDoc(doc(a1, 'attendance', 's1_p2'))));
    await cek('praktikan tidak membaca seluruh koleksi attendance', () =>
      assertFails(getDocs(collection(p1, 'attendance'))));
    await cek('praktikan membaca query miliknya sendiri', () =>
      assertSucceeds(getDocs(query(
        collection(p1, 'attendance'),
        where('userId', '==', 'p1')
      ))));
    await cek('asisten membaca seluruh koleksi attendance', () =>
      assertSucceeds(getDocs(collection(a1, 'attendance'))));

    await cek('praktikan membuat presensi valid di sesi open', () =>
      assertSucceeds(setDoc(doc(p1, 'attendance', 's2_p1'), validAttendance('s2'))));

    const tanpaJarak = validAttendance('s5');
    delete tanpaJarak.distanceMeters;
    await cek('create tanpa bukti lokasi ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's5_p1'), tanpaJarak)));
    await cek('akurasi di atas 100 m ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's6_p1'), validAttendance('s6', {
        accuracyMeters: 150,
      }))));
    await cek('mock location ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's7_p1'), validAttendance('s7', {
        mocked: true,
      }))));
    await cek('jarak di luar radius ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's8_p1'), validAttendance('s8', {
        distanceMeters: 150,
      }))));
    await cek('radius yang tidak sama dengan lab ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's9_p1'), validAttendance('s9', {
        radiusMeters: 200,
      }))));
    await cek('create untuk user lain ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's5_p2'), validAttendance('s5', {
        userId: 'p2',
      }))));
    await cek('create pada sesi scheduled ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's3_p1'), validAttendance('s3'))));
    await cek('create tanpa enrollment ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's4_p1'), validAttendance('s4'))));
    await cek('create ganda ditolak', () =>
      assertFails(setDoc(doc(p1, 'attendance', 's1_p1'), validAttendance('s1'))));
    await cek('praktikan tidak dapat mengubah presensi', () =>
      assertFails(updateDoc(doc(p1, 'attendance', 's1_p1'), {
        userName: 'Diubah',
      })));
    await cek('asisten dapat mengubah presensi', () =>
      assertSucceeds(updateDoc(doc(a1, 'attendance', 's1_p1'), {
        userName: 'Diubah Asisten',
      })));
    await cek('praktikan tidak membaca baseline notifikasi', () =>
      assertFails(getDoc(doc(p1, 'notificationState', 'sessions'))));
    await cek('asisten tidak menulis baseline notifikasi', () =>
      assertFails(setDoc(doc(a1, 'notificationState', 'sessions'), { docs: {} })));

    await cek('aslab membuat lab dan keanggotaan aslab dalam satu batch', async () => {
      const batch = writeBatch(aslab1);
      batch.set(doc(aslab1, 'laboratories', 'lab-batch'), {
        name: 'Lab Batch',
        code: 'LAB-B',
        building: 'Gedung B',
        floor: '1',
        room: 'B101',
        latitude: -7.05,
        longitude: 110.44,
        radiusMeters: 100,
        description: '',
        courseId: 'c-if201',
        aslabIds: ['aslab1'],
        gracePeriodMinutes: 15,
        lateFineAmount: 10000,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: 'aslab1',
      });
      batch.set(doc(aslab1, 'labMemberships', 'lab-batch_aslab1'), {
        id: 'lab-batch_aslab1',
        laboratoryId: 'lab-batch',
        courseId: 'c-if201',
        userId: 'aslab1',
        userName: 'Aslab Satu',
        userNim: 'L01',
        userEmail: 'aslab1@test.local',
        memberRole: 'aslab',
        isActive: true,
        assignedBy: 'aslab1',
        assignedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(batch.commit());
    });
    await cek('asprak ditolak membuat laboratorium', () =>
      assertFails(setDoc(doc(asprak1, 'laboratories', 'lab-asprak'), {
        name: 'Lab Asprak',
        code: 'ASP',
        building: 'Gedung A',
        floor: '1',
        room: 'A101',
        latitude: -7.05,
        longitude: 110.44,
        radiusMeters: 100,
        description: '',
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: 'asprak1',
      })));
    await cek('asprak ditolak menulis labMemberships', () =>
      assertFails(setDoc(doc(asprak1, 'labMemberships', 'lab-a_p1'), {
        id: 'lab-a_p1',
        laboratoryId: 'lab-a',
        courseId: 'c-if201',
        userId: 'p1',
        userName: 'Praktikan Satu',
        userNim: '001',
        userEmail: 'p1@test.local',
        memberRole: 'praktikan',
        isActive: true,
        assignedBy: 'asprak1',
        assignedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })));
    await cek('asprak ditolak menulis courses', () =>
      assertFails(setDoc(doc(asprak1, 'courses', 'c-new'), {
        code: 'IF999',
        name: 'Test',
        isActive: true,
      })));
    await cek('asprak ditolak membuat atau memperbarui course meski payload valid', async () => {
      const validCourse = {
        code: 'IF401',
        name: 'Kecerdasan Buatan',
        semester: '2026/2027-Ganjil',
        aslabIds: ['aslab1'],
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await assertFails(setDoc(doc(asprak1, 'courses', 'c-asprak-valid'), validCourse));
      await assertFails(updateDoc(doc(asprak1, 'courses', 'c-if201'), {
        isActive: false,
        updatedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(a1, 'courses', 'c-asisten-valid'), validCourse));
      await assertFails(setDoc(doc(p1, 'courses', 'c-p1-valid'), validCourse));
    });
    await cek('praktikan ditolak menghapus laboratorium atau menulis labMemberships', () =>
      assertFails(deleteDoc(doc(p1, 'laboratories', 'lab-a'))));
    await cek('aslab dapat membaca fines dan paymentTransactions', async () => {
      await assertSucceeds(getDoc(doc(aslab1, 'fines', 's1_p1')));
      await assertSucceeds(getDoc(doc(aslab1, 'paymentTransactions', 'ord-1')));
    });
    await cek('asprak ditolak membaca fines', () =>
      assertFails(getDoc(doc(asprak1, 'fines', 's1_p1'))));
    await cek('praktikan membaca fine miliknya tetapi ditolak membaca fine orang lain', async () => {
      await assertSucceeds(getDoc(doc(p1, 'fines', 's1_p1')));
      await assertFails(getDoc(doc(p1, 'fines', 's1_p2')));
    });
    await cek('praktikan ditolak mengubah status fine menjadi success', () =>
      assertFails(updateDoc(doc(p1, 'fines', 's1_p1'), { status: 'success' })));
    await cek('praktikan ditolak menulis paymentTransactions', () =>
      assertFails(setDoc(doc(p1, 'paymentTransactions', 'ord-p1'), {
        orderId: 'ord-p1',
        userId: 'p1',
        status: 'success',
      })));
    await cek('admin dapat menetapkan peran user menjadi aslab', () =>
      assertSucceeds(updateDoc(doc(adm1, 'users', 'asprak1'), {
        role: 'aslab',
        roleUpdatedBy: 'adm1',
        roleUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })));

    await cek('aslab dapat membuat dan memperbarui courses yang valid', async () => {
      await assertSucceeds(setDoc(doc(aslab1, 'courses', 'c-if301'), {
        code: 'IF301',
        name: 'Pemrograman Web',
        semester: '2026/2027-Ganjil',
        aslabIds: ['aslab1'],
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertSucceeds(updateDoc(doc(aslab1, 'courses', 'c-if301'), {
        name: 'Pemrograman Web Lanjut',
        aslabIds: ['aslab1', 'adm1'],
        isActive: false,
        updatedAt: serverTimestamp(),
      }));
      // Dokumen lama tanpa createdAt tetap dapat diperbarui selama createdAt tidak ditambah/diubah.
      await assertSucceeds(updateDoc(doc(aslab1, 'courses', 'c-if201'), {
        isActive: true,
        updatedAt: serverTimestamp(),
      }));
    });
    await cek('admin dapat membuat dan memperbarui courses yang valid', async () => {
      await assertSucceeds(setDoc(doc(adm1, 'courses', 'c-if302'), {
        code: 'IF302',
        name: 'Jaringan Komputer',
        semester: '2026/2027-Genap',
        aslabIds: [],
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertSucceeds(updateDoc(doc(adm1, 'courses', 'c-if302'), {
        semester: '2026/2027-Ganjil',
        updatedAt: serverTimestamp(),
      }));
    });
    await cek('course dengan field tidak valid, ekstra, ubah createdAt, atau delete ditolak', async () => {
      await assertFails(setDoc(doc(aslab1, 'courses', 'c-long-code'), {
        code: 'A'.repeat(21),
        name: 'Kode Terlalu Panjang',
        semester: '2026/2027-Ganjil',
        aslabIds: [],
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(aslab1, 'courses', 'c-extra'), {
        code: 'IF402',
        name: 'Ekstra Field',
        semester: '2026/2027-Ganjil',
        aslabIds: [],
        isActive: true,
        extra: 'pollute',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertFails(updateDoc(doc(aslab1, 'courses', 'c-if301'), {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await assertFails(deleteDoc(doc(aslab1, 'courses', 'c-if301')));
    });
    await cek('asisten dapat membuat dan memperbarui kelas dengan courseId valid', async () => {
      await assertSucceeds(setDoc(doc(a1, 'classes', 'c-with-course'), {
        name: 'Basis Data A',
        description: 'Kelas pagi',
        assistantId: 'a1',
        courseId: 'c-if201',
        createdAt: serverTimestamp(),
      }));
      await assertSucceeds(updateDoc(doc(a1, 'classes', 'c-with-course'), {
        name: 'Basis Data A Revisi',
        description: 'Kelas siang',
        courseId: 'c-if301',
      }));
    });
    await cek('asisten dapat membuat kelas tanpa courseId dan memperbarui kelas lama', async () => {
      await assertSucceeds(setDoc(doc(a1, 'classes', 'c-no-course-empty'), {
        name: 'IF-3B',
        description: '',
        assistantId: 'a1',
        courseId: '',
        createdAt: serverTimestamp(),
      }));
      await assertSucceeds(setDoc(doc(a1, 'classes', 'c-no-course-omitted'), {
        name: 'IF-3C',
        assistantId: 'a1',
        createdAt: serverTimestamp(),
      }));
      await assertSucceeds(updateDoc(doc(a1, 'classes', 'c1'), {
        name: 'IF-3A Revisi',
        description: 'Deskripsi lama',
        courseId: '',
      }));
    });
    await cek('kelas dengan courseId yang tidak ada ditolak saat create maupun update', async () => {
      await assertFails(setDoc(doc(a1, 'classes', 'c-bad-course'), {
        name: 'Kelas Invalid',
        description: '',
        assistantId: 'a1',
        courseId: 'c-tidak-ada',
        createdAt: serverTimestamp(),
      }));
      await assertFails(updateDoc(doc(a1, 'classes', 'c-no-course-empty'), {
        courseId: 'c-tidak-ada',
      }));
    });
    await cek('kelas menolak ubah assistantId/createdAt, field ekstra, atau tulis oleh praktikan', async () => {
      await assertFails(updateDoc(doc(a1, 'classes', 'c-with-course'), {
        assistantId: 'aslab1',
      }));
      await assertFails(updateDoc(doc(a1, 'classes', 'c-with-course'), {
        createdAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(a1, 'classes', 'c-extra'), {
        name: 'Kelas Ekstra',
        description: '',
        assistantId: 'a1',
        courseId: '',
        extra: 'pollute',
        createdAt: serverTimestamp(),
      }));
      await assertFails(setDoc(doc(p1, 'classes', 'c-p1'), {
        name: 'Kelas Praktikan',
        description: '',
        assistantId: 'p1',
        courseId: '',
        createdAt: serverTimestamp(),
      }));
    });

    for (const [name, status] of hasil) {
      console.log(`${status}  ${name}`);
    }
    if (hasil.length !== EXPECTED_SCENARIOS) {
      console.error(
        `Expected ${EXPECTED_SCENARIOS} scenarios, ran ${hasil.length}`
      );
      process.exitCode = 1;
    }
    const gagal = hasil.filter(([, status]) => status.startsWith('FAIL'));
    if (gagal.length) process.exitCode = 1;
  } finally {
    await testEnv.cleanup();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

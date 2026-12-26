import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AttendanceRecord,
  AuditLog,
  CorrectionRequest,
  Department,
  Holiday,
  LeaveRequest,
  OfficeLocation,
  OrganizationSettings,
  PublicUser,
  Shift,
  ShiftOverride,
  UserRole,
} from '../src/types';
import { createPhotoAccessToken, hashPassword } from './auth';

export interface StoredUser {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  jobTitle: string;
  departmentId: string | null;
  managerId: string | null;
  officeId: string | null;
  shiftId: string | null;
  phone: string;
  isActive: boolean;
  privacyConsentAt: string | null;
  annualLeaveBalance?: number;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface RefreshTokenEntry {
  id: string;
  userId: string;
  expiresAt: string;
  revoked: boolean;
}

export interface ResetTokenEntry {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  used: boolean;
}

export interface StoreData {
  settings: OrganizationSettings;
  users: StoredUser[];
  departments: Department[];
  offices: OfficeLocation[];
  shifts: Shift[];
  shiftOverrides: ShiftOverride[];
  holidays: Holiday[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  corrections: CorrectionRequest[];
  auditLogs: AuditLog[];
  refreshTokens: RefreshTokenEntry[];
  resetTokens: ResetTokenEntry[];
}

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');

export const STORE_FILE = path.join(DATA_DIR, 'store.json');
export const PHOTOS_DIR = path.join(DATA_DIR, 'private_photos');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

export function todayDateString(tz = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function dateOffsetString(daysAgo: number, tz = 'Asia/Jakarta'): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function currentTimeHHMM(tz = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
}

function makeSeedStore(): StoreData {
  const nowIso = new Date().toISOString();
  const today = todayDateString('Asia/Jakarta');

  const officeJktId = 'off-jkt-01';
  const officeBdgId = 'off-bdg-02';
  const deptOpsId = 'dept-ops-01';
  const deptTechId = 'dept-tech-02';
  const deptHrId = 'dept-hr-03';
  const shiftPagiId = 'shift-pagi-01';
  const shiftTengahId = 'shift-tengah-02';

  const superAdminId = 'usr-admin-01';
  const hrAdminId = 'usr-hr-02';
  const managerId = 'usr-mgr-03';
  const emp1Id = 'usr-emp-04';
  const emp2Id = 'usr-emp-05';
  const emp3Id = 'usr-emp-06';
  const emp4Id = 'usr-emp-07';

  const passHash = hashPassword('SapaHadir123!');

  const attendance: AttendanceRecord[] = [];
  // Generate 7 days of authentic attendance history stored in store.json
  for (let d = 6; d >= 1; d--) {
    const dateStr = dateOffsetString(d, 'Asia/Jakarta');
    const dt = new Date(`${dateStr}T00:00:00+07:00`);
    const dayOfWeek = dt.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    const rows: Array<{
      uid: string;
      status: AttendanceRecord['status'];
      inTime: string;
      outTime: string;
      officeId: string;
      shiftId: string;
      dist: number;
      risk?: AttendanceRecord['riskFlags'];
      offsite?: boolean;
      reason?: string;
      offsiteStatus?: AttendanceRecord['offsiteApprovalStatus'];
    }> = [
      {
        uid: managerId,
        status: 'PRESENT',
        inTime: '07:52',
        outTime: '17:08',
        officeId: officeJktId,
        shiftId: shiftPagiId,
        dist: 24,
      },
      {
        uid: emp1Id,
        status: d === 2 ? 'LATE' : 'PRESENT',
        inTime: d === 2 ? '08:27' : '07:58',
        outTime: '17:12',
        officeId: officeJktId,
        shiftId: shiftPagiId,
        dist: 31,
      },
      {
        uid: emp2Id,
        status: 'PRESENT',
        inTime: '08:03',
        outTime: '17:04',
        officeId: officeJktId,
        shiftId: shiftPagiId,
        dist: 42,
      },
      {
        uid: emp3Id,
        status: d === 4 ? 'ON_LEAVE' : d === 1 ? 'LATE' : 'PRESENT',
        inTime: d === 1 ? '09:32' : '08:51',
        outTime: '18:05',
        officeId: officeBdgId,
        shiftId: shiftTengahId,
        dist: 18,
      },
      {
        uid: emp4Id,
        status: d === 3 ? 'ABSENT' : 'PRESENT',
        inTime: '07:55',
        outTime: '17:15',
        officeId: officeJktId,
        shiftId: shiftPagiId,
        dist: 39,
      },
    ];

    for (const r of rows) {
      const id = `att-${dateStr}-${r.uid}`;
      const isOffDay = r.status === 'ON_LEAVE' || r.status === 'ABSENT';
      attendance.push({
        id,
        userId: r.uid,
        date: dateStr,
        shiftId: r.shiftId,
        officeId: r.officeId,
        checkInAt: isOffDay ? null : `${dateStr}T${r.inTime}:00+07:00`,
        checkInLat: isOffDay ? null : r.officeId === officeJktId ? -6.2088 : -6.8869,
        checkInLng: isOffDay ? null : r.officeId === officeJktId ? 106.8229 : 107.6131,
        checkInAccuracy: isOffDay ? null : 12,
        checkInDistance: isOffDay ? null : r.dist,
        checkInPhotoFile: null,
        checkOutAt: isOffDay ? null : `${dateStr}T${r.outTime}:00+07:00`,
        checkOutLat: isOffDay ? null : r.officeId === officeJktId ? -6.2088 : -6.8869,
        checkOutLng: isOffDay ? null : r.officeId === officeJktId ? 106.8229 : 107.6131,
        checkOutAccuracy: isOffDay ? null : 15,
        checkOutDistance: isOffDay ? null : r.dist + 5,
        checkOutPhotoFile: null,
        status: r.status,
        riskFlags: r.risk || [],
        isOffsiteRequest: Boolean(r.offsite),
        offsiteReason: r.reason || null,
        offsiteApprovalStatus: r.offsiteStatus || null,
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: `${dateStr}T${r.inTime}:00+07:00`,
        updatedAt: `${dateStr}T${r.outTime}:00+07:00`,
      });
    }
  }

  // Today's initial live records so dashboard & manager board feel real from store.json
  attendance.push(
    {
      id: `att-${today}-${managerId}`,
      userId: managerId,
      date: today,
      shiftId: shiftPagiId,
      officeId: officeJktId,
      checkInAt: `${today}T07:54:00+07:00`,
      checkInLat: -6.20875,
      checkInLng: 106.82292,
      checkInAccuracy: 11,
      checkInDistance: 21,
      checkInPhotoFile: null,
      checkOutAt: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracy: null,
      checkOutDistance: null,
      checkOutPhotoFile: null,
      status: 'PRESENT',
      riskFlags: [],
      isOffsiteRequest: false,
      offsiteReason: null,
      offsiteApprovalStatus: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: `${today}T07:54:00+07:00`,
      updatedAt: `${today}T07:54:00+07:00`,
    },
    {
      id: `att-${today}-${emp2Id}`,
      userId: emp2Id,
      date: today,
      shiftId: shiftPagiId,
      officeId: officeJktId,
      checkInAt: `${today}T08:31:00+07:00`,
      checkInLat: -6.20892,
      checkInLng: 106.82301,
      checkInAccuracy: 18,
      checkInDistance: 46,
      checkInPhotoFile: null,
      checkOutAt: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracy: null,
      checkOutDistance: null,
      checkOutPhotoFile: null,
      status: 'LATE',
      riskFlags: [],
      isOffsiteRequest: false,
      offsiteReason: null,
      offsiteApprovalStatus: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: `${today}T08:31:00+07:00`,
      updatedAt: `${today}T08:31:00+07:00`,
    },
    {
      id: `att-${today}-${emp3Id}`,
      userId: emp3Id,
      date: today,
      shiftId: shiftTengahId,
      officeId: officeBdgId,
      checkInAt: `${today}T09:05:00+07:00`,
      checkInLat: -6.8895,
      checkInLng: 107.6108,
      checkInAccuracy: 62,
      checkInDistance: 382,
      checkInPhotoFile: null,
      checkOutAt: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracy: null,
      checkOutDistance: null,
      checkOutPhotoFile: null,
      status: 'OFFSITE_EXCEPTION',
      riskFlags: ['OUTSIDE_GEOFENCE', 'LOW_ACCURACY', 'OFFSITE_REQUEST'],
      isOffsiteRequest: true,
      offsiteReason: 'Kunjungan instalasi perangkat di lokasi mitra Bandung Utara.',
      offsiteApprovalStatus: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: `${today}T09:05:00+07:00`,
      updatedAt: `${today}T09:05:00+07:00`,
    }
  );

  return {
    settings: {
      orgName: 'SapaHadir',
      timezone: 'Asia/Jakarta',
      requireSelfie: true,
      requirePrivacyConsent: true,
      allowOffsiteException: true,
      maxGpsAccuracyMeters: 100,
      photoRetentionDays: 90,
      geofenceStrictMode: true,
      updatedAt: nowIso,
    },
    departments: [
      {
        id: deptOpsId,
        code: 'OPS',
        name: 'Operasional',
        managerId: managerId,
        createdAt: nowIso,
      },
      {
        id: deptTechId,
        code: 'TEK',
        name: 'Teknologi',
        managerId: managerId,
        createdAt: nowIso,
      },
      {
        id: deptHrId,
        code: 'SDM',
        name: 'Sumber Daya Manusia',
        managerId: hrAdminId,
        createdAt: nowIso,
      },
    ],
    offices: [
      {
        id: officeJktId,
        code: 'JBI-01',
        name: 'RS Abdul Manap',
        address: 'Jl. Raden Syahbuddin, Mayang Mangurai, Kota Jambi',
        latitude: -1.6410166,
        longitude: 103.5790353,
        radiusMeters: 1000,
        maxAccuracyMeters: 80,
        isActive: true,
        createdAt: nowIso,
      },
      {
        id: officeBdgId,
        code: 'BDG-DGO',
        name: 'Kantor Cabang Dago',
        address: 'Jl. Ir. H. Juanda No. 88, Bandung',
        latitude: -6.8869,
        longitude: 107.6131,
        radiusMeters: 120,
        maxAccuracyMeters: 80,
        isActive: true,
        createdAt: nowIso,
      },
    ],
    shifts: [
      {
        id: shiftPagiId,
        code: 'REG-PAGI',
        name: 'Shift Pagi Reguler',
        startTime: '08:00',
        endTime: '17:00',
        graceMinutes: 15,
        workDays: [1, 2, 3, 4, 5],
        isActive: true,
        createdAt: nowIso,
      },
      {
        id: shiftTengahId,
        code: 'REG-SIANG',
        name: 'Shift Tengah',
        startTime: '09:00',
        endTime: '18:00',
        graceMinutes: 15,
        workDays: [1, 2, 3, 4, 5],
        isActive: true,
        createdAt: nowIso,
      },
    ],
    shiftOverrides: [
      {
        id: 'ovr-01',
        userId: emp1Id,
        shiftId: shiftTengahId,
        date: dateOffsetString(-2, 'Asia/Jakarta'),
        note: 'Pendampingan rapat klien pagi di luar jadwal.',
        createdAt: nowIso,
      },
    ],
    holidays: [],
    users: [
      {
        id: superAdminId,
        employeeCode: 'SH-001',
        name: 'Raka Pratama',
        email: 'admin@hadiri.test',
        passwordHash: passHash,
        role: 'SUPER_ADMIN',
        jobTitle: 'Direktur Operasional',
        departmentId: deptOpsId,
        managerId: null,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1001',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: hrAdminId,
        employeeCode: 'SH-002',
        name: 'Nadia Kusuma',
        email: 'hr@hadiri.test',
        passwordHash: passHash,
        role: 'HR_ADMIN',
        jobTitle: 'Kepala Sumber Daya Manusia',
        departmentId: deptHrId,
        managerId: superAdminId,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1002',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: managerId,
        employeeCode: 'SH-003',
        name: 'Dimas Santoso',
        email: 'manajer@hadiri.test',
        passwordHash: passHash,
        role: 'MANAGER',
        jobTitle: 'Manajer Operasional & Produk',
        departmentId: deptOpsId,
        managerId: superAdminId,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1003',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: emp1Id,
        employeeCode: 'SH-004',
        name: 'Alya Rahmawati',
        email: 'karyawan@hadiri.test',
        passwordHash: passHash,
        role: 'EMPLOYEE',
        jobTitle: 'Analis Layanan Pelanggan',
        departmentId: deptOpsId,
        managerId: managerId,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1004',
        isActive: true,
        privacyConsentAt: null,
        createdAt: nowIso,
      },
      {
        id: emp2Id,
        employeeCode: 'SH-005',
        name: 'Bima Wijaya',
        email: 'bima@hadiri.test',
        passwordHash: passHash,
        role: 'EMPLOYEE',
        jobTitle: 'Insinyur Aplikasi Web',
        departmentId: deptTechId,
        managerId: managerId,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1005',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: emp3Id,
        employeeCode: 'SH-006',
        name: 'Siti Marlina',
        email: 'siti@hadiri.test',
        passwordHash: passHash,
        role: 'EMPLOYEE',
        jobTitle: 'Koordinator Lapangan',
        departmentId: deptOpsId,
        managerId: managerId,
        officeId: officeBdgId,
        shiftId: shiftTengahId,
        phone: '0812-8800-1006',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
      {
        id: emp4Id,
        employeeCode: 'SH-007',
        name: 'Fajar Nugroho',
        email: 'fajar@hadiri.test',
        passwordHash: passHash,
        role: 'EMPLOYEE',
        jobTitle: 'Desainer Antarmuka',
        departmentId: deptTechId,
        managerId: managerId,
        officeId: officeJktId,
        shiftId: shiftPagiId,
        phone: '0812-8800-1007',
        isActive: true,
        privacyConsentAt: nowIso,
        createdAt: nowIso,
      },
    ],
    attendance,
    leaves: [
      {
        id: 'lv-01',
        userId: emp4Id,
        type: 'ANNUAL',
        startDate: dateOffsetString(-3, 'Asia/Jakarta'),
        endDate: dateOffsetString(-4, 'Asia/Jakarta'),
        days: 2,
        reason: 'Acara keluarga di Yogyakarta.',
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: nowIso,
      },
      {
        id: 'lv-02',
        userId: emp1Id,
        type: 'SICK',
        startDate: dateOffsetString(5, 'Asia/Jakarta'),
        endDate: dateOffsetString(5, 'Asia/Jakarta'),
        days: 1,
        reason: 'Pemeriksaan dokter dan istirahat pemulihan.',
        status: 'APPROVED',
        reviewedBy: managerId,
        reviewedAt: nowIso,
        reviewNote: 'Semoga lekas pulih.',
        createdAt: dateOffsetString(5, 'Asia/Jakarta') + 'T07:30:00+07:00',
      },
    ],
    corrections: [
      {
        id: 'cor-01',
        userId: emp2Id,
        attendanceId: `att-${dateOffsetString(1, 'Asia/Jakarta')}-${emp2Id}`,
        date: dateOffsetString(1, 'Asia/Jakarta'),
        originalCheckIn: '08:03',
        originalCheckOut: '17:04',
        requestedCheckIn: '07:56',
        requestedCheckOut: '17:20',
        reason: 'Sinyal GPS di lobi sempat tertunda saat masuk gedung.',
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: nowIso,
      },
    ],
    auditLogs: [
      {
        id: 'aud-01',
        actorId: superAdminId,
        actorName: 'Raka Pratama',
        actorRole: 'SUPER_ADMIN',
        action: 'SETTINGS_UPDATED',
        targetType: 'SETTINGS',
        targetId: 'global',
        summary: 'Memperbarui kebijakan geofence dan retensi foto menjadi 90 hari.',
        createdAt: dateOffsetString(1, 'Asia/Jakarta') + 'T16:10:00+07:00',
      },
      {
        id: 'aud-02',
        actorId: managerId,
        actorName: 'Dimas Santoso',
        actorRole: 'MANAGER',
        action: 'LEAVE_APPROVED',
        targetType: 'LEAVE',
        targetId: 'lv-02',
        summary: 'Menyetujui cuti sakit Alya Rahmawati (1 hari).',
        createdAt: dateOffsetString(1, 'Asia/Jakarta') + 'T10:15:00+07:00',
      },
      {
        id: 'aud-03',
        actorId: emp3Id,
        actorName: 'Siti Marlina',
        actorRole: 'EMPLOYEE',
        action: 'OFFSITE_CHECK_IN',
        targetType: 'ATTENDANCE',
        targetId: `att-${today}-${emp3Id}`,
        summary: 'Mengirim pengajuan pengecualian offsite dari Bandung Utara.',
        createdAt: `${today}T09:05:00+07:00`,
      },
    ],
    refreshTokens: [],
    resetTokens: [],
  };
}

export function makeEmptyStore(): StoreData {
  const nowIso = new Date().toISOString();
  return {
    settings: {
      orgName: 'SapaHadir',
      timezone: 'Asia/Jakarta',
      requireSelfie: true,
      requirePrivacyConsent: true,
      allowOffsiteException: true,
      maxGpsAccuracyMeters: 100,
      photoRetentionDays: 90,
      geofenceStrictMode: true,
      updatedAt: nowIso,
    },
    departments: [],
    offices: [],
    shifts: [],
    shiftOverrides: [],
    holidays: [],
    users: [],
    attendance: [],
    leaves: [],
    corrections: [],
    auditLogs: [],
    refreshTokens: [],
    resetTokens: [],
  };
}

export function isoWeekday(dateStr: string): number {
  // JS getDay(): 0=Minggu .. 6=Sabtu; workDays memakai 1=Senin .. 7=Minggu.
  const jsDay = new Date(`${dateStr}T00:00:00Z`).getDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function getShiftForUserDate(
  store: StoreData,
  userId: string,
  baseShiftId: string | null,
  dateStr: string
): Shift | null {
  const override = store.shiftOverrides.find((o) => o.userId === userId && o.date === dateStr);
  const shiftId = override ? override.shiftId : baseShiftId;
  return store.shifts.find((s) => s.id === shiftId) || null;
}

function makeMarkerRecord(
  id: string,
  userId: string,
  dateStr: string,
  shift: Shift,
  officeId: string | null,
  status: 'ABSENT' | 'ON_LEAVE'
): AttendanceRecord {
  return {
    id,
    userId,
    date: dateStr,
    shiftId: shift.id,
    officeId,
    checkInAt: null,
    checkInLat: null,
    checkInLng: null,
    checkInAccuracy: null,
    checkInDistance: null,
    checkInPhotoFile: null,
    checkOutAt: null,
    checkOutLat: null,
    checkOutLng: null,
    checkOutAccuracy: null,
    checkOutDistance: null,
    checkOutPhotoFile: null,
    status,
    riskFlags: [],
    isOffsiteRequest: false,
    offsiteReason: null,
    offsiteApprovalStatus: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: `${dateStr}T00:00:00.000Z`,
    updatedAt: `${dateStr}T00:00:00.000Z`,
  };
}

/**
 * Menandai ABSENT (Alpa) untuk hari kerja shift yang sudah lewat tanpa absen
 * dan tanpa cuti disetujui. Mengembalikan true bila ada perubahan.
 */
export function runAttendanceSweep(store: StoreData): boolean {
  const tz = store.settings.timezone;
  const today = todayDateString(tz);
  const LOOKBACK = 30;
  let changed = false;

  for (const user of store.users) {
    if (!user.isActive) continue;
    for (let d = 1; d <= LOOKBACK; d++) {
      const dateStr = dateOffsetString(d, tz);
      if (dateStr >= today) continue;
      const shift = getShiftForUserDate(store, user.id, user.shiftId, dateStr);
      if (!shift) continue;
      if (!shift.workDays.includes(isoWeekday(dateStr))) continue;
      if (isHoliday(store, dateStr)) continue; // hari libur nasional bukan hari Alpa
      const hasRecord = store.attendance.some((a) => a.userId === user.id && a.date === dateStr);
      if (hasRecord) continue;
      const isOnLeave = store.leaves.some(
        (l) =>
          l.userId === user.id &&
          l.status === 'APPROVED' &&
          l.startDate <= dateStr &&
          l.endDate >= dateStr
      );
      if (isOnLeave) continue;
      store.attendance.push(
        makeMarkerRecord(
          `att-${dateStr}-${user.id}`,
          user.id,
          dateStr,
          shift,
          user.officeId,
          'ABSENT'
        )
      );
      changed = true;
    }
  }
  return changed;
}

/**
 * Membuat catatan ON_LEAVE per hari kerja untuk semua tanggal pada pengajuan
 * cuti yang disetujui (tanpa menimpa catatan yang sudah ada).
 */
export function ensureOnLeaveRecords(store: StoreData, leave: LeaveRequest): void {
  const user = store.users.find((u) => u.id === leave.userId);
  if (!user) return;
  const start = new Date(`${leave.startDate}T00:00:00Z`).getTime();
  const end = new Date(`${leave.endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return;

  for (let t = start; t <= end; t += 86400000) {
    const dateStr = new Date(t).toISOString().slice(0, 10);
    const shift = getShiftForUserDate(store, user.id, user.shiftId, dateStr);
    if (!shift) continue;
    if (!shift.workDays.includes(isoWeekday(dateStr))) continue;
    if (isHoliday(store, dateStr)) continue; // hari libur tidak dihitung sebagai hari cuti/Apla
    const rec = store.attendance.find((a) => a.userId === user.id && a.date === dateStr);
    if (rec) {
      // Cuti yang disetujui membatalkan Alpa otomatis (bukan menimpa kehadiran nyata).
      if (rec.status === 'ABSENT') {
        rec.status = 'ON_LEAVE';
        rec.updatedAt = new Date().toISOString();
      }
      continue;
    }
    store.attendance.push(
      makeMarkerRecord(
        `att-${dateStr}-${user.id}`,
        user.id,
        dateStr,
        shift,
        user.officeId,
        'ON_LEAVE'
      )
    );
  }
}

export const DEFAULT_ANNUAL_LEAVE = 12;

function isHoliday(store: StoreData, dateStr: string): boolean {
  return store.holidays?.some((h) => h.date === dateStr) ?? false;
}

/**
 * Migrasi/penormalan data lama agar memuat field baru tanpa menghapus data.
 * Menambahkan koleksi holidays serta default saldo cuti & bendera reset sandi.
 */
function normalizeStore(data: StoreData): void {
  if (!Array.isArray(data.holidays)) data.holidays = [];
  for (const u of data.users) {
    if (typeof u.annualLeaveBalance !== 'number') u.annualLeaveBalance = DEFAULT_ANNUAL_LEAVE;
    if (typeof u.mustChangePassword !== 'boolean') u.mustChangePassword = false;
  }
}

let cachedStore: StoreData | null = null;

export function loadStore(): StoreData {
  ensureDirs();
  if (cachedStore) return cachedStore;
  if (!fs.existsSync(STORE_FILE)) {
    // Demo data (akun uji + riwayat contoh) hanya dibuat di development.
    // Di production, organisasi harus selesai setup secara manual.
    const freshStore =
      process.env.NODE_ENV === 'production' && process.env.DEMO_MODE !== 'true' ? makeEmptyStore() : makeSeedStore();
    saveStore(freshStore);
    cachedStore = freshStore;
  } else {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    cachedStore = JSON.parse(raw) as StoreData;
    normalizeStore(cachedStore);
  }

  // Alpa otomatis untuk hari kerja yang sudah lewat (sekali per proses boot).
  if (runAttendanceSweep(cachedStore)) {
    saveStore(cachedStore);
  }
  return cachedStore;
}

const BACKUP_DIR = path.join(DATA_DIR, 'backups');

/**
 * Membuat salinan store.json sekali per hari (backup dijalankan saat server boot
 * dan bukan saat penulisan store biasa untuk mencegah overhead tekstur I/O).
 */
function backupStoreDaily(data: StoreData): void {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = todayDateString(data.settings.timezone || 'Asia/Jakarta');
    const target = path.join(BACKUP_DIR, `store-${stamp}.json`);
    if (fs.existsSync(target)) return; // sudah ada backup hari ini
    fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Backup gagal tidak boleh menggagalkan penyimpanan utama.
  }
}

export function saveStore(data: StoreData): void {
  ensureDirs();
  cachedStore = data;
  // Penulisan atomik: tulis ke file temporer lalu pindahkan (rename dianggap atomik).
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  // Cadangan harian (jauh lebih jarang daripada penulisan store biasa).
  backupStoreDaily(data);
}

export function appendAudit(
  store: StoreData,
  actor: StoredUser | null,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
  metadata?: Record<string, unknown>
): void {
  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId: actor ? actor.id : null,
    actorName: actor ? actor.name : 'Sistem',
    actorRole: actor ? actor.role : 'SYSTEM',
    action,
    targetType,
    targetId,
    summary,
    metadata,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
}

export function toPublicUser(user: StoredUser, store: StoreData): PublicUser {
  const dept = store.departments.find((d) => d.id === user.departmentId);
  const office = store.offices.find((o) => o.id === user.officeId);
  const shift = store.shifts.find((s) => s.id === user.shiftId);
  const mgr = store.users.find((u) => u.id === user.managerId);
  return {
    id: user.id,
    employeeCode: user.employeeCode,
    name: user.name,
    email: user.email,
    role: user.role,
    jobTitle: user.jobTitle,
    departmentId: user.departmentId,
    managerId: user.managerId,
    officeId: user.officeId,
    shiftId: user.shiftId,
    phone: user.phone,
    isActive: user.isActive,
    privacyConsentAt: user.privacyConsentAt,
    createdAt: user.createdAt,
    annualLeaveBalance: user.annualLeaveBalance ?? DEFAULT_ANNUAL_LEAVE,
    mustChangePassword: user.mustChangePassword === true,
    departmentName: dept?.name,
    officeName: office?.name,
    shiftName: shift?.name,
    managerName: mgr?.name,
  };
}

export function enrichAttendance(record: AttendanceRecord, store: StoreData): AttendanceRecord {
  const user = store.users.find((u) => u.id === record.userId);
  const dept = store.departments.find((d) => d.id === user?.departmentId);
  const office = store.offices.find((o) => o.id === record.officeId);
  const shift = store.shifts.find((s) => s.id === record.shiftId);

  return {
    ...record,
    userName: user?.name,
    employeeCode: user?.employeeCode,
    departmentId: user?.departmentId || null,
    departmentName: dept?.name,
    officeName: office?.name,
    shiftName: shift?.name,
    checkInPhotoUrl: record.checkInPhotoFile
      ? `/api/photos/${encodeURIComponent(createPhotoAccessToken(record.checkInPhotoFile))}`
      : null,
    checkOutPhotoUrl: record.checkOutPhotoFile
      ? `/api/photos/${encodeURIComponent(createPhotoAccessToken(record.checkOutPhotoFile))}`
      : null,
  };
}

export function getManagedUserIds(manager: StoredUser, store: StoreData): Set<string> {
  const ids = new Set<string>([manager.id]);
  const ledDeptIds = new Set(
    store.departments.filter((d) => d.managerId === manager.id).map((d) => d.id)
  );
  for (const u of store.users) {
    if (u.managerId === manager.id) ids.add(u.id);
    if (u.departmentId && ledDeptIds.has(u.departmentId)) ids.add(u.id);
  }
  return ids;
}

export function canViewUser(viewer: StoredUser, targetUserId: string, store: StoreData): boolean {
  if (viewer.role === 'SUPER_ADMIN' || viewer.role === 'HR_ADMIN') return true;
  if (viewer.role === 'MANAGER') {
    return getManagedUserIds(viewer, store).has(targetUserId);
  }
  return viewer.id === targetUserId;
}

export function savePrivatePhoto(dataUrl: string, prefix: string): string {
  ensureDirs();
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Format foto tidak valid. Gunakan gambar JPEG, PNG, atau WebP.');
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  let buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Ukuran foto terlalu besar (maksimal 5 MB).');
  }
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const fullPath = path.join(PHOTOS_DIR, filename);
  // Demo: swafoto penguji tidak pernah disimpan, diganti gambar kosong 1x1.
  if (process.env.DEMO_MODE === 'true') {
    buffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  }
  fs.writeFileSync(fullPath, buffer);
  return filename;
}

export function deletePrivatePhoto(filename: string | null): void {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(PHOTOS_DIR, safeName);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export function cleanupExpiredPhotos(store: StoreData): number {
  const cutoff = Date.now() - store.settings.photoRetentionDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  for (const att of store.attendance) {
    const recTime = new Date(att.createdAt).getTime();
    if (recTime < cutoff) {
      if (att.checkInPhotoFile) {
        deletePrivatePhoto(att.checkInPhotoFile);
        att.checkInPhotoFile = null;
        removed++;
      }
      if (att.checkOutPhotoFile) {
        deletePrivatePhoto(att.checkOutPhotoFile);
        att.checkOutPhotoFile = null;
        removed++;
      }
    }
  }
  return removed;
}

// ---- Mode demo ----
const DEMO_MARK = path.join(DATA_DIR, '.demo');

/** Menghapus data demo lalu mengisinya ulang. Menolak menyentuh data yang bukan data demo. */
export function resetDemoStore(): void {
  if (fs.existsSync(STORE_FILE) && !fs.existsSync(DEMO_MARK)) {
    throw new Error('DATA_DIR berisi data non-demo. Gunakan folder kosong untuk mode demo.');
  }
  ensureDirs();
  fs.writeFileSync(DEMO_MARK, 'demo');
  fs.rmSync(STORE_FILE, { force: true });
  fs.rmSync(PHOTOS_DIR, { recursive: true, force: true });
  cachedStore = null;
  const store = loadStore();
  // Penguji ada di mana saja: longgarkan radius dan akurasi GPS.
  for (const office of store.offices) {
    office.radiusMeters = 25_000_000;
    office.maxAccuracyMeters = 100_000;
  }
  store.settings.maxGpsAccuracyMeters = 100_000;
  saveStore(store);
}

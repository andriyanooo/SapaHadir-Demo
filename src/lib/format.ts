import * as XLSX from 'xlsx';
import type {
  ApprovalStatus,
  AttendanceRecord,
  AttendanceStatus,
  LeaveType,
  RiskFlag,
  UserRole,
} from '../types';

export const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  HR_ADMIN: 'Admin HR',
  MANAGER: 'Manajer',
  EMPLOYEE: 'Karyawan',
};

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus | 'NOT_CHECKED_IN', string> = {
  PRESENT: 'Hadir',
  LATE: 'Terlambat',
  ABSENT: 'Alpa',
  ON_LEAVE: 'Cuti',
  PENDING_REVIEW: 'Menunggu Tinjauan',
  OFFSITE_EXCEPTION: 'Pengecualian Offsite',
  NOT_CHECKED_IN: 'Belum Absen',
};

export const APPROVAL_STATUS_LABEL: Record<ApprovalStatus, string> = {
  PENDING: 'Menunggu',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
};

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: 'Cuti Tahunan',
  SICK: 'Sakit',
  PERSONAL: 'Pribadi',
  EMERGENCY: 'Darurat',
  UNPAID: 'Tanpa Gaji',
};

export const RISK_FLAG_LABEL: Record<RiskFlag, string> = {
  OUTSIDE_GEOFENCE: 'Di luar radius',
  LOW_ACCURACY: 'Akurasi GPS rendah',
  SUSPICIOUS_JUMP: 'Lompatan lokasi mencurigakan',
  LOW_PRECISION: 'Presisi koordinat rendah',
  OFFSITE_REQUEST: 'Permintaan offsite',
};

export const DAY_SHORT_ID: Record<number, string> = {
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
  7: 'Min',
};

export function formatTime(iso: string | null | undefined, tz = 'Asia/Jakarta'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatDateLong(dateOrIso: string | Date): string {
  const d =
    typeof dateOrIso === 'string'
      ? dateOrIso.length === 10
        ? new Date(`${dateOrIso}T12:00:00Z`)
        : new Date(dateOrIso)
      : dateOrIso;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatDateShort(dateOrIso: string | Date): string {
  const d =
    typeof dateOrIso === 'string'
      ? dateOrIso.length === 10
        ? new Date(`${dateOrIso}T12:00:00Z`)
        : new Date(dateOrIso)
      : dateOrIso;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function getGreetingByHour(hour: number): string {
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function exportAttendanceCSV(records: AttendanceRecord[], rangeLabel: string): void {
  const headers = [
    'Tanggal',
    'Kode Karyawan',
    'Nama',
    'Departemen',
    'Kantor',
    'Masuk',
    'Pulang',
    'Jarak Masuk (m)',
    'Akurasi Masuk (m)',
    'Status',
    'Penanda Risiko',
  ];
  const rows = records.map((r) => [
    r.date,
    r.employeeCode || '',
    r.userName || '',
    r.departmentName || '',
    r.officeName || '',
    formatTime(r.checkInAt),
    formatTime(r.checkOutAt),
    r.checkInDistance ?? '',
    r.checkInAccuracy ?? '',
    ATTENDANCE_STATUS_LABEL[r.status] || r.status,
    r.riskFlags.map((f) => RISK_FLAG_LABEL[f] || f).join('; '),
  ]);
  const csv = [headers, ...rows]
    .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sapahadir-laporan-${rangeLabel}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportAttendanceXLSX(records: AttendanceRecord[], rangeLabel: string): void {
  const data = records.map((r) => ({
    Tanggal: r.date,
    'Kode Karyawan': r.employeeCode || '',
    Nama: r.userName || '',
    Departemen: r.departmentName || '',
    Kantor: r.officeName || '',
    Masuk: formatTime(r.checkInAt),
    Pulang: formatTime(r.checkOutAt),
    'Jarak Masuk (m)': r.checkInDistance ?? '',
    'Akurasi Masuk (m)': r.checkInAccuracy ?? '',
    Status: ATTENDANCE_STATUS_LABEL[r.status] || r.status,
    'Penanda Risiko': r.riskFlags.map((f) => RISK_FLAG_LABEL[f] || f).join('; '),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Absensi');
  XLSX.writeFile(wb, `sapahadir-laporan-${rangeLabel}.xlsx`);
}

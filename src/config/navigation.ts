import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Clock,
  FileBarChart2,
  FilePenLine,
  History,
  Home,
  LayoutDashboard,
  LocateFixed,
  Network,
  Radar,
  ScrollText,
  Settings,
  UserCircle2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { NavCounts, UserRole } from '../types';

export type PageId =
  // Employee self-service
  | 'emp-home'
  | 'attendance'
  | 'my-history'
  | 'my-schedule'
  | 'my-leaves'
  | 'my-corrections'
  | 'profile'
  // Admin & Manager
  | 'dashboard'
  | 'team-home'
  | 'monitoring'
  | 'employees'
  | 'departments'
  | 'offices'
  | 'geofence'
  | 'shifts'
  | 'leaves-admin'
  | 'corrections-admin'
  | 'reports'
  | 'audit'
  | 'settings';

export type NavGroup = 'Absensi' | 'Organisasi' | 'Operasional' | 'Layanan Mandiri';

export interface NavItem {
  id: PageId;
  label: string;
  group: NavGroup;
  icon: LucideIcon;
  roles: UserRole[];
  badgeKey?: keyof NavCounts;
  shortLabel?: string;
}

export const NAV_ITEMS: NavItem[] = [
  // ---- Absensi ----
  {
    id: 'dashboard',
    label: 'Ringkasan',
    group: 'Absensi',
    icon: LayoutDashboard,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },
  {
    id: 'team-home',
    label: 'Beranda Tim',
    group: 'Absensi',
    icon: LayoutDashboard,
    roles: ['MANAGER'],
  },
  {
    id: 'monitoring',
    label: 'Pantauan',
    group: 'Absensi',
    icon: Radar,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
    badgeKey: 'pendingOffsites',
  },
  {
    id: 'emp-home',
    label: 'Beranda',
    group: 'Absensi',
    icon: Home,
    roles: ['EMPLOYEE'],
  },
  {
    id: 'attendance',
    label: 'Absensi',
    group: 'Absensi',
    icon: Clock,
    roles: ['EMPLOYEE'],
    shortLabel: 'Absen',
  },
  {
    id: 'my-history',
    label: 'Riwayat',
    group: 'Absensi',
    icon: History,
    roles: ['EMPLOYEE'],
  },
  {
    id: 'my-schedule',
    label: 'Jadwal',
    group: 'Absensi',
    icon: CalendarDays,
    roles: ['EMPLOYEE'],
  },
  {
    id: 'my-leaves',
    label: 'Cuti',
    group: 'Absensi',
    icon: CalendarOff,
    roles: ['EMPLOYEE'],
  },
  {
    id: 'my-corrections',
    label: 'Koreksi',
    group: 'Absensi',
    icon: FilePenLine,
    roles: ['EMPLOYEE'],
  },

  // ---- Organisasi ----
  {
    id: 'employees',
    label: 'Karyawan',
    group: 'Organisasi',
    icon: Users,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'departments',
    label: 'Departemen',
    group: 'Organisasi',
    icon: Network,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },
  {
    id: 'offices',
    label: 'Lokasi & Geofence',
    group: 'Organisasi',
    icon: Building2,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },
  {
    id: 'shifts',
    label: 'Shift & Jadwal',
    group: 'Organisasi',
    icon: CalendarClock,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },

  // ---- Operasional ----
  {
    id: 'leaves-admin',
    label: 'Pengelolaan Cuti',
    group: 'Operasional',
    icon: CalendarOff,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
    badgeKey: 'pendingLeaves',
  },
  {
    id: 'corrections-admin',
    label: 'Koreksi Absensi',
    group: 'Operasional',
    icon: FilePenLine,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
    badgeKey: 'pendingCorrections',
  },
  {
    id: 'reports',
    label: 'Laporan & Ekspor',
    group: 'Operasional',
    icon: FileBarChart2,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
    shortLabel: 'Laporan',
  },
  {
    id: 'audit',
    label: 'Log Audit',
    group: 'Operasional',
    icon: ScrollText,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },
  {
    id: 'settings',
    label: 'Pengaturan Sistem',
    group: 'Operasional',
    icon: Settings,
    roles: ['SUPER_ADMIN', 'HR_ADMIN'],
  },

  // ---- Layanan Mandiri ----
  {
    id: 'attendance',
    label: 'Absensi Saya',
    group: 'Layanan Mandiri',
    icon: Clock,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'my-history',
    label: 'Riwayat Saya',
    group: 'Layanan Mandiri',
    icon: History,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'my-schedule',
    label: 'Jadwal Saya',
    group: 'Layanan Mandiri',
    icon: CalendarDays,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'my-leaves',
    label: 'Cuti Saya',
    group: 'Layanan Mandiri',
    icon: CalendarOff,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'my-corrections',
    label: 'Koreksi Saya',
    group: 'Layanan Mandiri',
    icon: FilePenLine,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'],
  },
  {
    id: 'profile',
    label: 'Profil Saya',
    group: 'Layanan Mandiri',
    icon: UserCircle2,
    roles: ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'EMPLOYEE'],
  },
];

export const GROUP_ORDER: NavGroup[] = [
  'Absensi',
  'Organisasi',
  'Operasional',
  'Layanan Mandiri',
];

export function getNavItemsForRole(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function getDefaultPageForRole(role: UserRole): PageId {
  if (role === 'EMPLOYEE') return 'emp-home';
  if (role === 'MANAGER') return 'team-home';
  return 'dashboard';
}

export function getPageTitle(pageId: PageId, role: UserRole): string {
  const found =
    NAV_ITEMS.find((i) => i.id === pageId && i.roles.includes(role)) ||
    NAV_ITEMS.find((i) => i.id === pageId);
  return found ? found.label : 'SapaHadir';
}

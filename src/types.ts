export type UserRole = 'SUPER_ADMIN' | 'HR_ADMIN' | 'MANAGER' | 'EMPLOYEE';

export interface Holiday {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

export type AttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'PENDING_REVIEW'
  | 'OFFSITE_EXCEPTION';

export type RiskFlag =
  | 'OUTSIDE_GEOFENCE'
  | 'LOW_ACCURACY'
  | 'SUSPICIOUS_JUMP'
  | 'LOW_PRECISION'
  | 'OFFSITE_REQUEST';

export type LeaveType = 'ANNUAL' | 'SICK' | 'PERSONAL' | 'EMERGENCY' | 'UNPAID';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface OrganizationSettings {
  orgName: string;
  timezone: string;
  requireSelfie: boolean;
  requirePrivacyConsent: boolean;
  allowOffsiteException: boolean;
  maxGpsAccuracyMeters: number;
  photoRetentionDays: number;
  geofenceStrictMode: boolean;
  updatedAt: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  managerId: string | null;
  createdAt: string;
}

export interface OfficeLocation {
  id: string;
  code: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  maxAccuracyMeters: number;
  isActive: boolean;
  createdAt: string;
}

export interface Shift {
  id: string;
  code: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  graceMinutes: number;
  workDays: number[]; // 1=Mon ... 7=Sun
  isActive: boolean;
  createdAt: string;
}

export interface ShiftOverride {
  id: string;
  userId: string;
  shiftId: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: UserRole;
  jobTitle: string;
  departmentId: string | null;
  managerId: string | null;
  officeId: string | null;
  shiftId: string | null;
  phone: string;
  isActive: boolean;
  privacyConsentAt: string | null;
  createdAt: string;
  annualLeaveBalance?: number;
  mustChangePassword?: boolean;
  departmentName?: string;
  officeName?: string;
  shiftName?: string;
  managerName?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  shiftId: string | null;
  officeId: string | null;
  checkInAt: string | null;
  checkInLat: number | null;
  checkInLng: number | null;
  checkInAccuracy: number | null;
  checkInDistance: number | null;
  checkInPhotoFile: string | null;
  checkOutAt: string | null;
  checkOutLat: number | null;
  checkOutLng: number | null;
  checkOutAccuracy: number | null;
  checkOutDistance: number | null;
  checkOutPhotoFile: string | null;
  status: AttendanceStatus;
  riskFlags: RiskFlag[];
  isOffsiteRequest: boolean;
  offsiteReason: string | null;
  offsiteApprovalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  // Enriched fields from API
  userName?: string;
  employeeCode?: string;
  departmentId?: string | null;
  departmentName?: string;
  officeName?: string;
  shiftName?: string;
  checkInPhotoUrl?: string | null;
  checkOutPhotoUrl?: string | null;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  type: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  days: number;
  reason: string;
  status: ApprovalStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  userName?: string;
  employeeCode?: string;
  departmentName?: string;
  reviewerName?: string;
}

export interface CorrectionRequest {
  id: string;
  userId: string;
  attendanceId: string | null;
  date: string; // YYYY-MM-DD
  originalCheckIn: string | null;
  originalCheckOut: string | null;
  requestedCheckIn: string | null; // HH:mm
  requestedCheckOut: string | null; // HH:mm
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  userName?: string;
  employeeCode?: string;
  departmentName?: string;
  reviewerName?: string;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'LEAVE' | 'CORRECTION' | 'OFFSITE' | 'ATTENDANCE';
  targetPage: string;
  createdAt: string;
}

export interface DashboardSummary {
  date: string;
  counts: {
    totalEmployees: number;
    present: number;
    late: number;
    onLeave: number;
    absent: number;
    pendingReview: number;
    offsiteException: number;
    notCheckedIn: number;
  };
  pendingQueues: {
    leaves: LeaveRequest[];
    corrections: CorrectionRequest[];
    offsites: AttendanceRecord[];
    totalPending: number;
  };
  trend7Days: Array<{
    date: string;
    label: string;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
  }>;
  departmentSummary: Array<{
    departmentId: string;
    departmentName: string;
    total: number;
    present: number;
    late: number;
    onLeave: number;
    absent: number;
  }>;
  recentActivities: AuditLog[];
  setupChecklist: Array<{
    id: string;
    label: string;
    done: boolean;
    targetPage: string;
  }>;
  teamBoard?: Array<{
    user: PublicUser;
    attendance: AttendanceRecord | null;
    status: AttendanceStatus | 'NOT_CHECKED_IN';
  }>;
}

export interface NavCounts {
  pendingLeaves: number;
  pendingCorrections: number;
  pendingOffsites: number;
}

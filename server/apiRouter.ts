import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type {
  AppNotification,
  AttendanceRecord,
  AttendanceStatus,
  DashboardSummary,
  NavCounts,
  UserRole,
} from '../src/types';
import {
  REFRESH_COOKIE_NAME,
  createAccessToken,
  createRefreshToken,
  createResetToken,
  hashPassword,
  hashToken,
  verifyAccessToken,
  verifyPassword,
  verifyPhotoAccessToken,
  verifyRefreshToken,
} from './auth';
import { evaluateGeofence } from './geo';
import {
  DEFAULT_ANNUAL_LEAVE,
  PHOTOS_DIR,
  type StoredUser,
  appendAudit,
  canViewUser,
  cleanupExpiredPhotos,
  currentTimeHHMM,
  dateOffsetString,
  deletePrivatePhoto,
  enrichAttendance,
  ensureOnLeaveRecords,
  getManagedUserIds,
  isoWeekday,
  loadStore,
  savePrivatePhoto,
  saveStore,
  toPublicUser,
  todayDateString,
} from './store';

interface AuthRequest extends Request {
  user?: StoredUser;
}

const loginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function rateLimitAuth(req: Request, res: Response, next: NextFunction): void {
  const key = `${req.ip || 'local'}:${String(req.body?.email || '').toLowerCase()}`;
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (entry && entry.lockedUntil > now) {
    const secs = Math.ceil((entry.lockedUntil - now) / 1000);
    res.status(429).json({
      error: `Terlalu banyak percobaan login. Silakan coba lagi dalam ${secs} detik.`,
    });
    return;
  }
  next();
}

function recordFailedLogin(req: Request): void {
  const key = `${req.ip || 'local'}:${String(req.body?.email || '').toLowerCase()}`;
  const now = Date.now();
  const entry = loginAttempts.get(key) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= 6) {
    entry.lockedUntil = now + 2 * 60 * 1000;
    entry.count = 0;
  }
  loginAttempts.set(key, entry);
}

function clearFailedLogin(req: Request): void {
  const key = `${req.ip || 'local'}:${String(req.body?.email || '').toLowerCase()}`;
  loginAttempts.delete(key);
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi Anda belum aktif. Silakan masuk kembali.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifyAccessToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Sesi Anda telah kedaluwarsa. Silakan perbarui sesi.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === verified.userId && u.isActive);
  if (!user) {
    res.status(401).json({ error: 'Akun tidak ditemukan atau sudah dinonaktifkan.' });
    return;
  }
  req.user = user;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/auth',
  });
}

function computeCheckStatus(checkInTimeHHMM: string, startTime: string, graceMinutes: number): 'PRESENT' | 'LATE' {
  const [inH, inM] = checkInTimeHHMM.split(':').map(Number);
  const [stH, stM] = startTime.split(':').map(Number);
  const inTotal = inH * 60 + inM;
  const limitTotal = stH * 60 + stM + graceMinutes;
  return inTotal > limitTotal ? 'LATE' : 'PRESENT';
}

function calcDaysInclusive(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

function getEffectiveShift(user: StoredUser, dateStr: string, store = loadStore()) {
  const override = store.shiftOverrides.find((o) => o.userId === user.id && o.date === dateStr);
  const shiftId = override ? override.shiftId : user.shiftId;
  return store.shifts.find((s) => s.id === shiftId) || null;
}

function getNavCounts(user: StoredUser, store = loadStore()): NavCounts {
  if (user.role === 'EMPLOYEE') {
    return { pendingLeaves: 0, pendingCorrections: 0, pendingOffsites: 0 };
  }
  const scopeIds =
    user.role === 'MANAGER' ? getManagedUserIds(user, store) : null;
  const inScope = (uid: string) => (scopeIds ? scopeIds.has(uid) : true);

  const pendingLeaves = store.leaves.filter(
    (l) => l.status === 'PENDING' && inScope(l.userId)
  ).length;
  const pendingCorrections = store.corrections.filter(
    (c) => c.status === 'PENDING' && inScope(c.userId)
  ).length;
  const pendingOffsites = store.attendance.filter(
    (a) =>
      a.isOffsiteRequest &&
      a.offsiteApprovalStatus === 'PENDING' &&
      inScope(a.userId)
  ).length;

  return { pendingLeaves, pendingCorrections, pendingOffsites };
}

function formatZodError(err: z.ZodError): string {
  const first = err.issues[0];
  return first ? first.message : 'Data yang dikirim belum valid.';
}

/**
 * Mengembalikan offset UTC (mis. "+07:00") dari zona waktu organisasi pada
 * tanggal tertentu, agar stempel waktu mengikuti timezone organisasi.
 */
function getTimezoneOffsetISO(tz: string, dateStr: string): string {
  try {
    const dt = new Date(`${dateStr}T00:00:00Z`);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'longOffset',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const m = tzName.match(/GMT([+-]\d{2}:\d{2})/);
    if (m) return m[1];
    return '+07:00';
  } catch {
    return '+07:00';
  }
}

export function createApiRouter(): Router {
  const router = Router();

  // ---- Health & public bootstrap ----
  router.get('/health', (_req, res) => {
    const store = loadStore();
    res.json({
      ok: true,
      appName: 'SapaHadir',
      orgName: store.settings.orgName,
      needsSetup: store.users.length === 0,
    });
  });

  // ---- Signed private photo route ----
  router.get('/photos/:token', (req, res) => {
    const filename = verifyPhotoAccessToken(req.params.token);
    if (!filename) {
      res.status(403).json({ error: 'Tautan foto sudah kedaluwarsa.' });
      return;
    }
    const safeName = path.basename(filename);
    const fullPath = path.join(PHOTOS_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Foto tidak ditemukan.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=180');
    res.sendFile(fullPath);
  });

  // ---- Auth routes ----
  router.get('/auth/status', (_req, res) => {
    const store = loadStore();
    res.json({
      needsSetup: store.users.length === 0,
      orgName: store.settings.orgName,
    });
  });

  router.post('/auth/setup', (req, res) => {
    const store = loadStore();
    if (store.users.length > 0) {
      res.status(400).json({ error: 'Pengaturan awal organisasi sudah selesai.' });
      return;
    }
    const schema = z.object({
      orgName: z.string().trim().min(2, 'Nama organisasi minimal 2 karakter.'),
      timezone: z.string().trim().min(3).default('Asia/Jakarta'),
      adminName: z.string().trim().min(2, 'Nama Super Admin minimal 2 karakter.'),
      adminEmail: z.string().trim().email('Format email tidak valid.'),
      adminPassword: z.string().min(8, 'Kata sandi minimal 8 karakter.'),
      officeName: z.string().trim().min(2, 'Nama kantor minimal 2 karakter.'),
      officeAddress: z.string().trim().min(4, 'Alamat kantor minimal 4 karakter.'),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      radiusMeters: z.number().min(20).max(5000),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();
    const officeId = 'off-init-01';
    const shiftId = 'shift-init-01';
    const deptId = 'dept-init-01';
    const adminId = `usr-${crypto.randomUUID().slice(0, 8)}`;

    store.settings = {
      ...store.settings,
      orgName: d.orgName,
      timezone: d.timezone,
      updatedAt: nowIso,
    };
    store.offices.push({
      id: officeId,
      code: 'KTR-01',
      name: d.officeName,
      address: d.officeAddress,
      latitude: d.latitude,
      longitude: d.longitude,
      radiusMeters: d.radiusMeters,
      maxAccuracyMeters: 100,
      isActive: true,
      createdAt: nowIso,
    });
    store.shifts.push({
      id: shiftId,
      code: 'REG-PAGI',
      name: 'Shift Reguler',
      startTime: '08:00',
      endTime: '17:00',
      graceMinutes: 15,
      workDays: [1, 2, 3, 4, 5],
      isActive: true,
      createdAt: nowIso,
    });
    store.departments.push({
      id: deptId,
      code: 'UMM',
      name: 'Manajemen & Umum',
      managerId: adminId,
      createdAt: nowIso,
    });
    const adminUser: StoredUser = {
      id: adminId,
      employeeCode: 'SH-001',
      name: d.adminName,
      email: d.adminEmail.toLowerCase(),
      passwordHash: hashPassword(d.adminPassword),
      role: 'SUPER_ADMIN',
      jobTitle: 'Super Admin',
      departmentId: deptId,
      managerId: null,
      officeId,
      shiftId,
      phone: '',
      isActive: true,
      privacyConsentAt: nowIso,
      createdAt: nowIso,
    };
    store.users.push(adminUser);

    const rt = createRefreshToken(adminUser.id);
    store.refreshTokens.push({
      id: rt.tokenId,
      userId: adminUser.id,
      expiresAt: rt.expiresAt,
      revoked: false,
    });
    appendAudit(store, adminUser, 'INITIAL_SETUP', 'ORG', 'global', 'Menyelesaikan setup awal organisasi SapaHadir.');
    saveStore(store);

    setRefreshCookie(res, rt.token);
    res.status(201).json({
      accessToken: createAccessToken(adminUser.id, adminUser.role),
      user: toPublicUser(adminUser, store),
      settings: store.settings,
      navCounts: getNavCounts(adminUser, store),
    });
  });

  router.post('/auth/login', rateLimitAuth, (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Masukkan alamat email yang valid.'),
      password: z.string().min(1, 'Kata sandi wajib diisi.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const store = loadStore();
    const user = store.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
    );
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      recordFailedLogin(req);
      res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi HR.' });
      return;
    }

    clearFailedLogin(req);
    const rt = createRefreshToken(user.id);
    store.refreshTokens.push({
      id: rt.tokenId,
      userId: user.id,
      expiresAt: rt.expiresAt,
      revoked: false,
    });
    // Prune expired refresh tokens
    const nowMs = Date.now();
    store.refreshTokens = store.refreshTokens.filter(
      (t) => !t.revoked && new Date(t.expiresAt).getTime() > nowMs
    );
    saveStore(store);

    setRefreshCookie(res, rt.token);
    res.json({
      accessToken: createAccessToken(user.id, user.role),
      user: toPublicUser(user, store),
      settings: store.settings,
      navCounts: getNavCounts(user, store),
    });
  });

  router.post('/auth/refresh', (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({ error: 'Tidak ada sesi tersimpan.' });
      return;
    }
    const verified = verifyRefreshToken(rawToken);
    if (!verified) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Sesi telah berakhir.' });
      return;
    }
    const store = loadStore();
    const entry = store.refreshTokens.find(
      (t) => t.id === verified.tokenId && t.userId === verified.userId && !t.revoked
    );
    if (!entry || new Date(entry.expiresAt).getTime() <= Date.now()) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Sesi tidak lagi berlaku.' });
      return;
    }
    const user = store.users.find((u) => u.id === verified.userId && u.isActive);
    if (!user) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    // Rotate refresh token
    entry.revoked = true;
    const nextRt = createRefreshToken(user.id);
    store.refreshTokens.push({
      id: nextRt.tokenId,
      userId: user.id,
      expiresAt: nextRt.expiresAt,
      revoked: false,
    });
    saveStore(store);

    setRefreshCookie(res, nextRt.token);
    res.json({
      accessToken: createAccessToken(user.id, user.role),
      user: toPublicUser(user, store),
      settings: store.settings,
      navCounts: getNavCounts(user, store),
    });
  });

  router.post('/auth/logout', (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      const verified = verifyRefreshToken(rawToken);
      if (verified) {
        const store = loadStore();
        const entry = store.refreshTokens.find((t) => t.id === verified.tokenId);
        if (entry) {
          entry.revoked = true;
          saveStore(store);
        }
      }
    }
    clearRefreshCookie(res);
    res.json({ ok: true });
  });

  router.post('/auth/forgot-password', rateLimitAuth, (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Masukkan alamat email yang valid.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const user = store.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
    );
    if (user) {
      const token = createResetToken();
      store.resetTokens.push({
        tokenHash: hashToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        used: false,
      });
      saveStore(store);
      // Sesuai catatan arsitektur: tautan reset dicetak di log server
      console.log(
        `[SapaHadir Reset Password] Email: ${user.email} | Token: ${token} | Berlaku 30 menit`
      );
    }
    res.json({
      ok: true,
      message:
        'Jika email terdaftar, tautan reset kata sandi telah dibuat pada log server untuk ditindaklanjuti.',
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const schema = z.object({
      token: z.string().trim().min(10, 'Token reset tidak valid.'),
      newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const hashed = hashToken(parsed.data.token);
    const entry = store.resetTokens.find(
      (t) => t.tokenHash === hashed && !t.used && new Date(t.expiresAt).getTime() > Date.now()
    );
    if (!entry) {
      res.status(400).json({ error: 'Token reset tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    const user = store.users.find((u) => u.id === entry.userId);
    if (!user) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    entry.used = true;
    appendAudit(store, user, 'PASSWORD_RESET', 'USER', user.id, `${user.name} mengatur ulang kata sandi.`);
    saveStore(store);
    res.json({ ok: true, message: 'Kata sandi berhasil diperbarui. Silakan masuk.' });
  });

  // ---- Authenticated routes below ----
  router.use(requireAuth);

  router.get('/me', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const office = store.offices.find((o) => o.id === user.officeId) || null;
    const today = todayDateString(store.settings.timezone);
    const shift = getEffectiveShift(user, today, store);
    const todayAttendance = store.attendance.find(
      (a) => a.userId === user.id && a.date === today
    );
    res.json({
      user: toPublicUser(user, store),
      office,
      shift,
      todayAttendance: todayAttendance ? enrichAttendance(todayAttendance, store) : null,
      settings: store.settings,
      navCounts: getNavCounts(user, store),
    });
  });

  router.post('/me/privacy-consent', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    user.privacyConsentAt = new Date().toISOString();
    appendAudit(
      store,
      user,
      'PRIVACY_CONSENT',
      'USER',
      user.id,
      `${user.name} menyetujui kebijakan privasi lokasi dan foto swafoto.`
    );
    saveStore(store);
    res.json({ user: toPublicUser(user, store) });
  });

  router.post('/me/change-password', (req: AuthRequest, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.'),
      newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    // Sandi baru sudah dibuat, bendera "wajib ganti sandi" dibersihkan.
    user.mustChangePassword = false;
    appendAudit(store, user, 'PASSWORD_CHANGED', 'USER', user.id, `${user.name} mengubah kata sandi akun.`);
    saveStore(store);
    res.json({
      ok: true,
      message: 'Kata sandi berhasil diubah.',
      user: toPublicUser(user, store),
    });
  });

  router.get('/notifications', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const list: AppNotification[] = [];

    if (user.role !== 'EMPLOYEE') {
      const scopeIds = user.role === 'MANAGER' ? getManagedUserIds(user, store) : null;
      const inScope = (uid: string) => (scopeIds ? scopeIds.has(uid) : true);

      store.attendance
        .filter((a) => a.isOffsiteRequest && a.offsiteApprovalStatus === 'PENDING' && inScope(a.userId))
        .slice(0, 5)
        .forEach((a) => {
          const emp = store.users.find((u) => u.id === a.userId);
          list.push({
            id: `not-off-${a.id}`,
            title: 'Pengecualian offsite menunggu',
            message: `${emp?.name || 'Karyawan'} (${a.checkInDistance ?? '-'} m dari kantor)`,
            category: 'OFFSITE',
            targetPage: 'monitoring',
            createdAt: a.createdAt,
          });
        });

      store.leaves
        .filter((l) => l.status === 'PENDING' && inScope(l.userId))
        .slice(0, 5)
        .forEach((l) => {
          const emp = store.users.find((u) => u.id === l.userId);
          list.push({
            id: `not-lv-${l.id}`,
            title: 'Pengajuan cuti baru',
            message: `${emp?.name || 'Karyawan'} · ${l.days} hari (${l.startDate})`,
            category: 'LEAVE',
            targetPage: 'leaves-admin',
            createdAt: l.createdAt,
          });
        });

      store.corrections
        .filter((c) => c.status === 'PENDING' && inScope(c.userId))
        .slice(0, 5)
        .forEach((c) => {
          const emp = store.users.find((u) => u.id === c.userId);
          list.push({
            id: `not-cor-${c.id}`,
            title: 'Koreksi absensi menunggu',
            message: `${emp?.name || 'Karyawan'} · tanggal ${c.date}`,
            category: 'CORRECTION',
            targetPage: 'corrections-admin',
            createdAt: c.createdAt,
          });
        });
    } else {
      store.leaves
        .filter((l) => l.userId === user.id && l.status !== 'PENDING')
        .slice(0, 4)
        .forEach((l) => {
          list.push({
            id: `not-elv-${l.id}`,
            title:
              l.status === 'APPROVED'
                ? 'Pengajuan cuti disetujui'
                : l.status === 'REJECTED'
                ? 'Pengajuan cuti ditolak'
                : 'Pengajuan cuti dibatalkan',
            message: `Periode ${l.startDate} s.d. ${l.endDate}`,
            category: 'LEAVE',
            targetPage: 'my-leaves',
            createdAt: l.reviewedAt || l.createdAt,
          });
        });
      store.corrections
        .filter((c) => c.userId === user.id && c.status !== 'PENDING')
        .slice(0, 4)
        .forEach((c) => {
          list.push({
            id: `not-ecor-${c.id}`,
            title:
              c.status === 'APPROVED' ? 'Koreksi absensi disetujui' : 'Koreksi absensi ditolak',
            message: `Tanggal ${c.date}`,
            category: 'CORRECTION',
            targetPage: 'my-corrections',
            createdAt: c.reviewedAt || c.createdAt,
          });
        });
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ notifications: list });
  });

  // ---- Employee self-service routes ----
  router.get('/attendance/today', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const today = todayDateString(store.settings.timezone);
    const office = store.offices.find((o) => o.id === user.officeId) || null;
    const shift = getEffectiveShift(user, today, store);
    const record = store.attendance.find((a) => a.userId === user.id && a.date === today);
    const recent = store.attendance
      .filter((a) => a.userId === user.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7)
      .map((r) => enrichAttendance(r, store));

    res.json({
      date: today,
      office,
      shift,
      record: record ? enrichAttendance(record, store) : null,
      recent,
      settings: store.settings,
      privacyConsentAt: user.privacyConsentAt,
    });
  });

  router.get('/attendance/mine', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const month = typeof req.query.month === 'string' ? req.query.month : '';
    const records = store.attendance
      .filter((a) => a.userId === user.id && (!month || a.date.startsWith(month)))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => enrichAttendance(r, store));
    res.json({ records });
  });

  router.get('/schedule/mine', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const primaryShift = store.shifts.find((s) => s.id === user.shiftId) || null;
    const office = store.offices.find((o) => o.id === user.officeId) || null;
    const overrides = store.shiftOverrides
      .filter((o) => o.userId === user.id)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((o) => ({
        ...o,
        shiftName: store.shifts.find((s) => s.id === o.shiftId)?.name || '-',
        startTime: store.shifts.find((s) => s.id === o.shiftId)?.startTime || '-',
        endTime: store.shifts.find((s) => s.id === o.shiftId)?.endTime || '-',
      }));
    res.json({ primaryShift, office, overrides });
  });

  router.post('/attendance/check-in', (req: AuthRequest, res) => {
    const schema = z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(50000),
      photoDataUrl: z.string().optional().nullable(),
      isOffsiteRequest: z.boolean().optional().default(false),
      offsiteReason: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    const today = todayDateString(store.settings.timezone);
    const office = store.offices.find((o) => o.id === user.officeId && o.isActive);
    const shift = getEffectiveShift(user, today, store);

    if (!office) {
      res.status(400).json({ error: 'Anda belum memiliki penugasan kantor aktif.' });
      return;
    }
    if (!shift || !shift.isActive) {
      res.status(400).json({ error: 'Anda belum memiliki jadwal shift aktif.' });
      return;
    }
    if (!shift.workDays.includes(isoWeekday(today))) {
      res.status(400).json({
        error: 'Hari ini bukan hari kerja menurut jadwal shift Anda, sehingga absen dibuka.',
      });
      return;
    }
    if (store.settings.requirePrivacyConsent && !user.privacyConsentAt) {
      res.status(400).json({
        error: 'Harap setujui pemberitahuan privasi lokasi dan foto terlebih dahulu.',
      });
      return;
    }

    const existing = store.attendance.find((a) => a.userId === user.id && a.date === today);
    if (existing && existing.checkInAt) {
      res.status(409).json({ error: 'Anda sudah melakukan absen masuk hari ini.' });
      return;
    }
    const onLeaveToday =
      store.attendance.some(
        (a) => a.userId === user.id && a.date === today && a.status === 'ON_LEAVE'
      ) ||
      store.leaves.some(
        (l) =>
          l.userId === user.id && l.status === 'APPROVED' && l.startDate <= today && l.endDate >= today
      );
    if (onLeaveToday) {
      res.status(409).json({
        error: 'Anda sedang berstatus cuti pada hari ini, sehingga absen masuk tidak dapat diproses.',
      });
      return;
    }

    const lastAtt = store.attendance
      .filter((a) => a.userId === user.id && a.checkInAt && a.checkInLat !== null && a.checkInLng !== null)
      .sort((a, b) => new Date(b.checkInAt!).getTime() - new Date(a.checkInAt!).getTime())[0];

    const geo = evaluateGeofence({
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accuracy: parsed.data.accuracy,
      office,
      maxGlobalAccuracy: store.settings.maxGpsAccuracyMeters,
      isOffsiteRequest: parsed.data.isOffsiteRequest,
      lastPosition: lastAtt
        ? {
            lat: lastAtt.checkInLat!,
            lng: lastAtt.checkInLng!,
            atIso: lastAtt.checkInAt!,
          }
        : null,
    });

    if (!geo.accuracyOk && store.settings.geofenceStrictMode) {
      res.status(400).json({
        error: `Akurasi GPS (${Math.round(parsed.data.accuracy)} m) melebihi batas maksimum ${geo.effectiveMaxAccuracy} m dan mode geofence ketat aktif. Perbaiki sinyal GPS lalu coba lagi.`,
        accuracyMeters: Math.round(parsed.data.accuracy),
        maxAccuracyMeters: geo.effectiveMaxAccuracy,
      });
      return;
    }

    if (!geo.insideRadius) {
      if (!store.settings.allowOffsiteException) {
        res.status(400).json({
          error: `Lokasi Anda berada ${geo.distanceMeters} m dari kantor (radius maksimal ${office.radiusMeters} m). Pengecualian offsite tidak diizinkan.`,
          distanceMeters: geo.distanceMeters,
          radiusMeters: office.radiusMeters,
        });
        return;
      }
      if (!parsed.data.isOffsiteRequest || parsed.data.offsiteReason.length < 8) {
        res.status(400).json({
          error:
            'Anda berada di luar radius kantor. Ajukan pengecualian offsite dengan alasan minimal 8 karakter.',
          distanceMeters: geo.distanceMeters,
          radiusMeters: office.radiusMeters,
          needsOffsite: true,
        });
        return;
      }
    }

    if (store.settings.requireSelfie && !parsed.data.photoDataUrl) {
      res.status(400).json({ error: 'Foto swafoto langsung wajib diambil sebelum absen masuk.' });
      return;
    }

    let photoFile: string | null = null;
    if (parsed.data.photoDataUrl) {
      try {
        photoFile = savePrivatePhoto(parsed.data.photoDataUrl, `in-${user.id}`);
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const nowHHMM = currentTimeHHMM(store.settings.timezone);
    const isOffsite = !geo.insideRadius && parsed.data.isOffsiteRequest;
    const status: AttendanceStatus = isOffsite
      ? 'OFFSITE_EXCEPTION'
      : computeCheckStatus(nowHHMM, shift.startTime, shift.graceMinutes);

    const record: AttendanceRecord = existing || {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      date: today,
      shiftId: shift.id,
      officeId: office.id,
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
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    record.checkInAt = nowIso;
    record.checkInLat = parsed.data.latitude;
    record.checkInLng = parsed.data.longitude;
    record.checkInAccuracy = Math.round(parsed.data.accuracy);
    record.checkInDistance = geo.distanceMeters;
    record.checkInPhotoFile = photoFile;
    record.status = status;
    record.riskFlags = geo.riskFlags;
    record.isOffsiteRequest = isOffsite;
    record.offsiteReason = isOffsite ? parsed.data.offsiteReason : null;
    record.offsiteApprovalStatus = isOffsite ? 'PENDING' : null;
    record.updatedAt = nowIso;

    if (!existing) store.attendance.push(record);
    appendAudit(
      store,
      user,
      isOffsite ? 'OFFSITE_CHECK_IN' : 'CHECK_IN',
      'ATTENDANCE',
      record.id,
      `${user.name} absen masuk (${status}) pada jarak ${geo.distanceMeters} m dari ${office.name}.`
    );
    saveStore(store);

    res.status(201).json({
      record: enrichAttendance(record, store),
      distanceMeters: geo.distanceMeters,
      accuracyMeters: Math.round(parsed.data.accuracy),
    });
  });

  router.post('/attendance/check-out', (req: AuthRequest, res) => {
    const schema = z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(50000),
      photoDataUrl: z.string().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user!.id)!;
    const today = todayDateString(store.settings.timezone);

    // Temukan catatan absen terbuka terbaru. Ini menangani shift lintas tengah
    // malam (seperti 22:00–06:00) yang masuk pada tanggal X dan keluar pada X+1.
    const open = store.attendance
      .filter((a) => a.userId === user.id && a.checkInAt && !a.checkOutAt)
      .sort(
        (a, b) => new Date(b.checkInAt!).getTime() - new Date(a.checkInAt!).getTime()
      )[0];

    if (!open) {
      const alreadyCheckedOut = store.attendance.find(
        (a) => a.userId === user.id && a.date === today && a.checkOutAt
      );
      if (alreadyCheckedOut) {
        res.status(409).json({ error: 'Anda sudah melakukan absen keluar hari ini.' });
      } else {
        res.status(400).json({
          error:
            'Anda belum melakukan absen masuk, atau tidak ada catatan absen yang masih terbuka.',
        });
      }
      return;
    }
    const record = open;

    const office = store.offices.find((o) => o.id === (record.officeId || user.officeId));
    let distanceMeters = 0;
    if (office) {
      const geo = evaluateGeofence({
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        accuracy: parsed.data.accuracy,
        office,
        maxGlobalAccuracy: store.settings.maxGpsAccuracyMeters,
        isOffsiteRequest: false,
      });
      distanceMeters = geo.distanceMeters;
      if (!geo.accuracyOk && store.settings.geofenceStrictMode) {
        res.status(400).json({
          error: `Akurasi GPS (${Math.round(parsed.data.accuracy)} m) melebihi batas maksimum ${geo.effectiveMaxAccuracy} m dan mode geofence ketat aktif. Perbaiki sinyal GPS lalu coba lagi.`,
          accuracyMeters: Math.round(parsed.data.accuracy),
          maxAccuracyMeters: geo.effectiveMaxAccuracy,
        });
        return;
      }
      for (const flag of geo.riskFlags) {
        if (!record.riskFlags.includes(flag)) {
          record.riskFlags.push(flag);
        }
      }
    }

    if (store.settings.requireSelfie && !parsed.data.photoDataUrl) {
      res.status(400).json({ error: 'Foto swafoto langsung wajib diambil sebelum absen keluar.' });
      return;
    }

    let photoFile: string | null = null;
    if (parsed.data.photoDataUrl) {
      try {
        photoFile = savePrivatePhoto(parsed.data.photoDataUrl, `out-${user.id}`);
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    record.checkOutAt = nowIso;
    record.checkOutLat = parsed.data.latitude;
    record.checkOutLng = parsed.data.longitude;
    record.checkOutAccuracy = Math.round(parsed.data.accuracy);
    record.checkOutDistance = distanceMeters;
    record.checkOutPhotoFile = photoFile;
    record.updatedAt = nowIso;

    appendAudit(
      store,
      user,
      'CHECK_OUT',
      'ATTENDANCE',
      record.id,
      `${user.name} absen keluar pada jarak ${distanceMeters} m.`
    );
    saveStore(store);

    res.json({ record: enrichAttendance(record, store) });
  });

  // ---- Leaves (Employee & Admin/Manager) ----
  router.get('/leaves/mine', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const leaves = store.leaves
      .filter((l) => l.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((l) => ({
        ...l,
        reviewerName: store.users.find((u) => u.id === l.reviewedBy)?.name,
      }));
    res.json({ leaves });
  });

  router.post('/leaves', (req: AuthRequest, res) => {
    const schema = z.object({
      type: z.enum(['ANNUAL', 'SICK', 'PERSONAL', 'EMERGENCY', 'UNPAID']),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal mulai tidak valid.'),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal selesai tidak valid.'),
      reason: z.string().trim().min(6, 'Alasan cuti minimal 6 karakter.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const days = calcDaysInclusive(parsed.data.startDate, parsed.data.endDate);
    if (days <= 0) {
      res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
      return;
    }

    const store = loadStore();
    const user = req.user!;
    const balance = user.annualLeaveBalance ?? DEFAULT_ANNUAL_LEAVE;
    if (parsed.data.type === 'ANNUAL' && days > balance) {
      res.status(409).json({
        error: `Saldo cuti tahunan Anda tidak cukup (tersisa ${balance} hari, diajukan ${days} hari).`,
      });
      return;
    }
    const leave = {
      id: `lv-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: parsed.data.type,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      days,
      reason: parsed.data.reason,
      status: 'PENDING' as const,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
    };
    store.leaves.unshift(leave);
    appendAudit(
      store,
      user,
      'LEAVE_REQUESTED',
      'LEAVE',
      leave.id,
      `${user.name} mengajukan cuti ${parsed.data.type} (${days} hari).`
    );
    saveStore(store);
    res.status(201).json({ leave });
  });

  router.post('/leaves/:id/cancel', (req: AuthRequest, res) => {
    const store = loadStore();
    const leave = store.leaves.find((l) => l.id === req.params.id && l.userId === req.user!.id);
    if (!leave) {
      res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
      return;
    }
    if (leave.status !== 'PENDING') {
      res.status(400).json({ error: 'Hanya pengajuan berstatus menunggu yang dapat dibatalkan.' });
      return;
    }
    leave.status = 'CANCELLED';
    appendAudit(store, req.user!, 'LEAVE_CANCELLED', 'LEAVE', leave.id, `${req.user!.name} membatalkan pengajuan cuti.`);
    saveStore(store);
    res.json({ leave });
  });

  // ---- Corrections (Employee) ----
  router.get('/corrections/mine', (req: AuthRequest, res) => {
    const store = loadStore();
    const user = req.user!;
    const corrections = store.corrections
      .filter((c) => c.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((c) => ({
        ...c,
        reviewerName: store.users.find((u) => u.id === c.reviewedBy)?.name,
      }));
    res.json({ corrections });
  });

  router.post('/corrections', (req: AuthRequest, res) => {
    const schema = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal koreksi tidak valid.'),
      requestedCheckIn: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam masuk HH:mm.').nullable().optional(),
      requestedCheckOut: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam pulang HH:mm.').nullable().optional(),
      reason: z.string().trim().min(6, 'Alasan koreksi minimal 6 karakter.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (!parsed.data.requestedCheckIn && !parsed.data.requestedCheckOut) {
      res.status(400).json({ error: 'Isi minimal satu jam masuk atau jam keluar yang diminta.' });
      return;
    }

    const store = loadStore();
    const user = req.user!;
    const existing = store.attendance.find((a) => a.userId === user.id && a.date === parsed.data.date);
    // Tolak koreksi untuk tanggal yang belum terjadi.
    const today = todayDateString(store.settings.timezone);
    if (parsed.data.date > today) {
      res.status(400).json({ error: 'Koreksi absensi tidak dapat diajukan untuk tanggal yang akan datang.' });
      return;
    }
    // Tolak pengajuan ganda saat masih ada yang berstatus menunggu untuk tanggal yang sama.
    if (
      store.corrections.some(
        (c) => c.userId === user.id && c.date === parsed.data.date && c.status === 'PENDING'
      )
    ) {
      res.status(409).json({
        error: 'Anda sudah memiliki pengajuan koreksi yang masih menunggu untuk tanggal tersebut.',
      });
      return;
    }
    const fmtTime = (iso: string | null | undefined) => {
      if (!iso) return null;
      const d = new Date(iso);
      return Number.isNaN(d.getTime())
        ? null
        : new Intl.DateTimeFormat('en-GB', {
            timeZone: store.settings.timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }).format(d);
    };

    const correction = {
      id: `cor-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      attendanceId: existing?.id || null,
      date: parsed.data.date,
      originalCheckIn: fmtTime(existing?.checkInAt),
      originalCheckOut: fmtTime(existing?.checkOutAt),
      requestedCheckIn: parsed.data.requestedCheckIn || null,
      requestedCheckOut: parsed.data.requestedCheckOut || null,
      reason: parsed.data.reason,
      status: 'PENDING' as const,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
    };
    store.corrections.unshift(correction);
    appendAudit(
      store,
      user,
      'CORRECTION_REQUESTED',
      'CORRECTION',
      correction.id,
      `${user.name} mengajukan koreksi absensi tanggal ${parsed.data.date}.`
    );
    saveStore(store);
    res.status(201).json({ correction });
  });

  // ---- Admin & Manager Dashboard / Operations ----
  router.get('/dashboard/summary', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const store = loadStore();
    const viewer = req.user!;
    const tz = store.settings.timezone;
    const today = todayDateString(tz);
    const scopeIds = viewer.role === 'MANAGER' ? getManagedUserIds(viewer, store) : null;
    const inScope = (uid: string) => (scopeIds ? scopeIds.has(uid) : true);

    const employees = store.users.filter((u) => u.isActive && inScope(u.id));
    const todayRecords = store.attendance.filter((a) => a.date === today && inScope(a.userId));

    const present = todayRecords.filter((a) => a.status === 'PRESENT').length;
    const late = todayRecords.filter((a) => a.status === 'LATE').length;
    const onLeave = todayRecords.filter((a) => a.status === 'ON_LEAVE').length;
    const absent = todayRecords.filter((a) => a.status === 'ABSENT').length;
    const pendingReview = todayRecords.filter((a) => a.status === 'PENDING_REVIEW').length;
    const offsiteException = todayRecords.filter((a) => a.status === 'OFFSITE_EXCEPTION').length;
    const recordedUserIds = new Set(todayRecords.map((a) => a.userId));
    const notCheckedIn = employees.filter((e) => !recordedUserIds.has(e.id)).length;

    const pendingLeaves = store.leaves
      .filter((l) => l.status === 'PENDING' && inScope(l.userId))
      .map((l) => {
        const u = store.users.find((x) => x.id === l.userId);
        const dept = store.departments.find((d) => d.id === u?.departmentId);
        return { ...l, userName: u?.name, employeeCode: u?.employeeCode, departmentName: dept?.name };
      });

    const pendingCorrections = store.corrections
      .filter((c) => c.status === 'PENDING' && inScope(c.userId))
      .map((c) => {
        const u = store.users.find((x) => x.id === c.userId);
        const dept = store.departments.find((d) => d.id === u?.departmentId);
        return { ...c, userName: u?.name, employeeCode: u?.employeeCode, departmentName: dept?.name };
      });

    const pendingOffsites = store.attendance
      .filter((a) => a.isOffsiteRequest && a.offsiteApprovalStatus === 'PENDING' && inScope(a.userId))
      .map((a) => enrichAttendance(a, store));

    // 7-day trend
    const trend7Days = [];
    for (let i = 6; i >= 0; i--) {
      const ds = dateOffsetString(i, tz);
      const recs = store.attendance.filter((a) => a.date === ds && inScope(a.userId));
      const label = new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
      }).format(new Date(`${ds}T12:00:00Z`));
      trend7Days.push({
        date: ds,
        label,
        present: recs.filter((r) => r.status === 'PRESENT').length,
        late: recs.filter((r) => r.status === 'LATE').length,
        absent: recs.filter((r) => r.status === 'ABSENT').length,
        onLeave: recs.filter((r) => r.status === 'ON_LEAVE').length,
      });
    }

    const departmentSummary = store.departments
      .map((dept) => {
        const members = employees.filter((e) => e.departmentId === dept.id);
        const memberIds = new Set(members.map((m) => m.id));
        const recs = todayRecords.filter((r) => memberIds.has(r.userId));
        return {
          departmentId: dept.id,
          departmentName: dept.name,
          total: members.length,
          present: recs.filter((r) => r.status === 'PRESENT' || r.status === 'OFFSITE_EXCEPTION').length,
          late: recs.filter((r) => r.status === 'LATE').length,
          onLeave: recs.filter((r) => r.status === 'ON_LEAVE').length,
          absent: recs.filter((r) => r.status === 'ABSENT').length,
        };
      })
      .filter((d) => d.total > 0);

    const recentActivities = store.auditLogs
      .filter((log) => (viewer.role === 'MANAGER' ? log.actorId && inScope(log.actorId) : true))
      .slice(0, 8);

    const setupChecklist = [
      {
        id: 'office',
        label: 'Tambahkan lokasi kantor dan radius geofence',
        done: store.offices.some((o) => o.isActive),
        targetPage: 'offices',
      },
      {
        id: 'shift',
        label: 'Atur jadwal shift kerja aktif',
        done: store.shifts.some((s) => s.isActive),
        targetPage: 'shifts',
      },
      {
        id: 'department',
        label: 'Susun departemen dan penanggung jawab',
        done: store.departments.length > 0,
        targetPage: 'departments',
      },
      {
        id: 'employees',
        label: 'Daftarkan karyawan dan penugasan mereka',
        done: store.users.filter((u) => u.role === 'EMPLOYEE').length > 0,
        targetPage: 'employees',
      },
    ];

    const teamBoard = employees.map((emp) => {
      const rec = todayRecords.find((r) => r.userId === emp.id) || null;
      return {
        user: toPublicUser(emp, store),
        attendance: rec ? enrichAttendance(rec, store) : null,
        status: rec ? rec.status : ('NOT_CHECKED_IN' as const),
      };
    });

    const payload: DashboardSummary = {
      date: today,
      counts: {
        totalEmployees: employees.length,
        present,
        late,
        onLeave,
        absent,
        pendingReview,
        offsiteException,
        notCheckedIn,
      },
      pendingQueues: {
        leaves: pendingLeaves,
        corrections: pendingCorrections,
        offsites: pendingOffsites,
        totalPending: pendingLeaves.length + pendingCorrections.length + pendingOffsites.length,
      },
      trend7Days,
      departmentSummary,
      recentActivities,
      setupChecklist,
      teamBoard,
    };

    res.json(payload);
  });

  // ---- Monitoring & Attendance History (Admin/Manager) ----
  router.get('/admin/attendance', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const store = loadStore();
    const viewer = req.user!;
    const scopeIds = viewer.role === 'MANAGER' ? getManagedUserIds(viewer, store) : null;

    const date = typeof req.query.date === 'string' ? req.query.date : '';
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const riskOnly = req.query.riskOnly === 'true';
    const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const isMonitoring = req.query.mode === 'monitoring';
    const all = req.query.all === '1' || req.query.all === 'true';
    const pageRaw = Number(req.query.page);
    const pageSizeRaw = Number(req.query.pageSize);
    const today = todayDateString(store.settings.timezone);

    let rows = store.attendance.filter((a) => (scopeIds ? scopeIds.has(a.userId) : true));

    if (isMonitoring) {
      // Pantauan: catatan hari ini + SEMUA pengecualian offsite yang masih PENDING
      // dari tanggal mana pun (agar tidak ada antrean offsite yang tertinggal).
      rows = rows.filter(
        (a) => a.date === today || (a.isOffsiteRequest && a.offsiteApprovalStatus === 'PENDING')
      );
    } else {
      if (date) rows = rows.filter((a) => a.date === date);
      if (startDate) rows = rows.filter((a) => a.date >= startDate);
      if (endDate) rows = rows.filter((a) => a.date <= endDate);
    }
    if (status && status !== 'ALL') rows = rows.filter((a) => a.status === status);
    if (riskOnly) rows = rows.filter((a) => a.riskFlags.length > 0);

    // Filter (departemen & pencarian) diterapkan sebelum pembatasan/paginasi.
    const sorted = rows.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      return cmp !== 0 ? cmp : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const enriched = sorted
      .map((a) => enrichAttendance(a, store))
      .filter((a) => {
        if (departmentId && a.departmentId !== departmentId) return false;
        if (search) {
          const hay = `${a.userName || ''} ${a.employeeCode || ''} ${a.officeName || ''} ${a.departmentName || ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const total = enriched.length;
    let result = enriched;
    if (!all) {
      const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(pageSizeRaw, 200) : 50;
      const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
      result = enriched.slice((page - 1) * pageSize, page * pageSize);
    }

    res.json({ records: result, total, page: pageRaw > 0 ? pageRaw : 1, pageSize: Math.min(Number(pageSizeRaw) > 0 ? Number(pageSizeRaw) : 50, 200) });
  });

  router.post('/admin/attendance/:id/review-offsite', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (parsed.data.decision === 'REJECT' && parsed.data.note.length < 4) {
      res.status(400).json({ error: 'Alasan penolakan wajib diisi minimal 4 karakter.' });
      return;
    }

    const store = loadStore();
    const record = store.attendance.find((a) => a.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Data absensi tidak ditemukan.' });
      return;
    }
    if (record.userId === req.user!.id) {
      res
        .status(403)
        .json({ error: 'Anda tidak dapat meninjau pengecualian offsite milik Anda sendiri.' });
      return;
    }
    if (!record.isOffsiteRequest || record.offsiteApprovalStatus !== 'PENDING') {
      res
        .status(409)
        .json({ error: 'Pengecualian offsite hanya dapat ditinjau ketika berstatus menunggu.' });
      return;
    }
    if (!canViewUser(req.user!, record.userId, store)) {
      res.status(403).json({ error: 'Karyawan ini berada di luar cakupan tim Anda.' });
      return;
    }

    const shift = store.shifts.find((s) => s.id === record.shiftId);
    if (parsed.data.decision === 'APPROVE') {
      let nextStatus: AttendanceStatus = 'PRESENT';
      if (record.checkInAt && shift) {
        const hhmm = new Intl.DateTimeFormat('en-GB', {
          timeZone: store.settings.timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(record.checkInAt));
        nextStatus = computeCheckStatus(hhmm, shift.startTime, shift.graceMinutes);
      }
      record.status = nextStatus;
      record.offsiteApprovalStatus = 'APPROVED';
    } else {
      record.status = 'ABSENT';
      record.offsiteApprovalStatus = 'REJECTED';
    }
    record.reviewedBy = req.user!.id;
    record.reviewedAt = new Date().toISOString();
    record.reviewNote = parsed.data.note || null;
    record.updatedAt = new Date().toISOString();

    const emp = store.users.find((u) => u.id === record.userId);
    appendAudit(
      store,
      req.user!,
      parsed.data.decision === 'APPROVE' ? 'OFFSITE_APPROVED' : 'OFFSITE_REJECTED',
      'ATTENDANCE',
      record.id,
      `${req.user!.name} ${parsed.data.decision === 'APPROVE' ? 'menyetujui' : 'menolak'} pengecualian offsite ${emp?.name || 'karyawan'}.`
    );
    saveStore(store);

    res.json({ record: enrichAttendance(record, store), navCounts: getNavCounts(req.user!, store) });
  });

  // Super Admin only: delete photo / reset status
  router.delete('/admin/attendance/:id/photo/:kind', requireRoles('SUPER_ADMIN'), (req: AuthRequest, res) => {
    const store = loadStore();
    const record = store.attendance.find((a) => a.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Data absensi tidak ditemukan.' });
      return;
    }
    if (req.params.kind === 'in' && record.checkInPhotoFile) {
      deletePrivatePhoto(record.checkInPhotoFile);
      record.checkInPhotoFile = null;
    } else if (req.params.kind === 'out' && record.checkOutPhotoFile) {
      deletePrivatePhoto(record.checkOutPhotoFile);
      record.checkOutPhotoFile = null;
    }
    appendAudit(
      store,
      req.user!,
      'PHOTO_DELETED',
      'ATTENDANCE',
      record.id,
      `${req.user!.name} menghapus foto bukti (${req.params.kind}) pada catatan ${record.date}.`
    );
    saveStore(store);
    res.json({ record: enrichAttendance(record, store) });
  });

  router.post('/admin/attendance/:id/reset-status', requireRoles('SUPER_ADMIN'), (req: AuthRequest, res) => {
    const store = loadStore();
    const record = store.attendance.find((a) => a.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Data absensi tidak ditemukan.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE', 'PENDING_REVIEW', 'OFFSITE_EXCEPTION']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    record.status = parsed.data.status;
    record.updatedAt = new Date().toISOString();
    appendAudit(
      store,
      req.user!,
      'STATUS_RESET',
      'ATTENDANCE',
      record.id,
      `${req.user!.name} mereset status absensi ${record.date} menjadi ${parsed.data.status}.`
    );
    saveStore(store);
    res.json({ record: enrichAttendance(record, store) });
  });

  // ---- Admin/Manager Leave Approvals ----
  router.get('/admin/leaves', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const store = loadStore();
    const scopeIds = req.user!.role === 'MANAGER' ? getManagedUserIds(req.user!, store) : null;
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const leaves = store.leaves
      .filter((l) => (scopeIds ? scopeIds.has(l.userId) : true))
      .filter((l) => !status || status === 'ALL' || l.status === status)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((l) => {
        const u = store.users.find((x) => x.id === l.userId);
        const dept = store.departments.find((d) => d.id === u?.departmentId);
        const rev = store.users.find((x) => x.id === l.reviewedBy);
        return {
          ...l,
          userName: u?.name,
          employeeCode: u?.employeeCode,
          departmentName: dept?.name,
          reviewerName: rev?.name,
        };
      });
    res.json({ leaves });
  });

  router.post('/admin/leaves/:id/review', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (parsed.data.decision === 'REJECT' && parsed.data.note.length < 4) {
      res.status(400).json({ error: 'Alasan penolakan wajib diisi minimal 4 karakter.' });
      return;
    }
    const store = loadStore();
    const leave = store.leaves.find((l) => l.id === req.params.id);
    if (!leave) {
      res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
      return;
    }
    if (leave.userId === req.user!.id) {
      res
        .status(403)
        .json({ error: 'Anda tidak dapat meninjau pengajuan cuti milik Anda sendiri.' });
      return;
    }
    if (leave.status !== 'PENDING') {
      res
        .status(409)
        .json({ error: 'Pengajuan cuti hanya dapat ditinjau ketika berstatus menunggu.' });
      return;
    }
    if (!canViewUser(req.user!, leave.userId, store)) {
      res.status(403).json({ error: 'Anda tidak berwenang meninjau cuti karyawan ini.' });
      return;
    }

    if (parsed.data.decision === 'APPROVE') {
      const targetUser = store.users.find((u) => u.id === leave.userId);
      if (leave.type === 'ANNUAL' && targetUser) {
        const balance = targetUser.annualLeaveBalance ?? DEFAULT_ANNUAL_LEAVE;
        if (leave.days > balance) {
          res.status(409).json({
            error: `Saldo cuti tahunan ${targetUser.name} tidak cukup (tersisa ${balance} hari, diajukan ${leave.days} hari).`,
          });
          return;
        }
        // Kurangi saldo, tidak boleh minus.
        targetUser.annualLeaveBalance = balance - leave.days;
      }
    }

    leave.status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    leave.reviewedBy = req.user!.id;
    leave.reviewedAt = new Date().toISOString();
    leave.reviewNote = parsed.data.note || null;

    // Cuti yang disetujui membuat catatan ON_LEAVE per hari kerja.
    if (parsed.data.decision === 'APPROVE') {
      ensureOnLeaveRecords(store, leave);
    }

    const emp = store.users.find((u) => u.id === leave.userId);
    appendAudit(
      store,
      req.user!,
      parsed.data.decision === 'APPROVE' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      'LEAVE',
      leave.id,
      `${req.user!.name} ${parsed.data.decision === 'APPROVE' ? 'menyetujui' : 'menolak'} cuti ${emp?.name || 'karyawan'}.`
    );
    saveStore(store);
    res.json({ leave, navCounts: getNavCounts(req.user!, store) });
  });

  // ---- Admin/Manager Correction Approvals ----
  router.get('/admin/corrections', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const store = loadStore();
    const scopeIds = req.user!.role === 'MANAGER' ? getManagedUserIds(req.user!, store) : null;
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const corrections = store.corrections
      .filter((c) => (scopeIds ? scopeIds.has(c.userId) : true))
      .filter((c) => !status || status === 'ALL' || c.status === status)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((c) => {
        const u = store.users.find((x) => x.id === c.userId);
        const dept = store.departments.find((d) => d.id === u?.departmentId);
        const rev = store.users.find((x) => x.id === c.reviewedBy);
        return {
          ...c,
          userName: u?.name,
          employeeCode: u?.employeeCode,
          departmentName: dept?.name,
          reviewerName: rev?.name,
        };
      });
    res.json({ corrections });
  });

  router.post('/admin/corrections/:id/review', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (parsed.data.decision === 'REJECT' && parsed.data.note.length < 4) {
      res.status(400).json({ error: 'Alasan penolakan wajib diisi minimal 4 karakter.' });
      return;
    }
    const store = loadStore();
    const cor = store.corrections.find((c) => c.id === req.params.id);
    if (!cor) {
      res.status(404).json({ error: 'Pengajuan koreksi tidak ditemukan.' });
      return;
    }
    if (cor.userId === req.user!.id) {
      res
        .status(403)
        .json({ error: 'Anda tidak dapat meninjau pengajuan koreksi milik Anda sendiri.' });
      return;
    }
    if (cor.status !== 'PENDING') {
      res
        .status(409)
        .json({ error: 'Pengajuan koreksi hanya dapat ditinjau ketika berstatus menunggu.' });
      return;
    }
    if (!canViewUser(req.user!, cor.userId, store)) {
      res.status(403).json({ error: 'Anda tidak berwenang meninjau koreksi karyawan ini.' });
      return;
    }

    cor.status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    cor.reviewedBy = req.user!.id;
    cor.reviewedAt = new Date().toISOString();
    cor.reviewNote = parsed.data.note || null;

    if (parsed.data.decision === 'APPROVE') {
      const emp = store.users.find((u) => u.id === cor.userId);
      let att = store.attendance.find((a) => a.userId === cor.userId && a.date === cor.date);
      const nowIso = new Date().toISOString();
      if (!att) {
        att = {
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          userId: cor.userId,
          date: cor.date,
          shiftId: emp?.shiftId || null,
          officeId: emp?.officeId || null,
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
          status: 'PRESENT',
          riskFlags: [],
          isOffsiteRequest: false,
          offsiteReason: null,
          offsiteApprovalStatus: null,
          reviewedBy: req.user!.id,
          reviewedAt: nowIso,
          reviewNote: 'Diperbarui dari persetujuan koreksi.',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.attendance.push(att);
      }
      if (cor.requestedCheckIn) {
        const tzOffset = getTimezoneOffsetISO(store.settings.timezone, cor.date);
        att.checkInAt = `${cor.date}T${cor.requestedCheckIn}:00${tzOffset}`;
        const shift = store.shifts.find((s) => s.id === att!.shiftId);
        att.status = shift
          ? computeCheckStatus(cor.requestedCheckIn, shift.startTime, shift.graceMinutes)
          : 'PRESENT';
      }
      if (cor.requestedCheckOut) {
        const tzOffset = getTimezoneOffsetISO(store.settings.timezone, cor.date);
        att.checkOutAt = `${cor.date}T${cor.requestedCheckOut}:00${tzOffset}`;
      }
      att.updatedAt = nowIso;
    }

    const emp = store.users.find((u) => u.id === cor.userId);
    appendAudit(
      store,
      req.user!,
      parsed.data.decision === 'APPROVE' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
      'CORRECTION',
      cor.id,
      `${req.user!.name} ${parsed.data.decision === 'APPROVE' ? 'menyetujui' : 'menolak'} koreksi absensi ${emp?.name || 'karyawan'} (${cor.date}).`
    );
    saveStore(store);
    res.json({ correction: cor, navCounts: getNavCounts(req.user!, store) });
  });

  // ---- Employees (Admin) ----
  router.get('/admin/employees', requireRoles('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'), (req: AuthRequest, res) => {
    const store = loadStore();
    const scopeIds = req.user!.role === 'MANAGER' ? getManagedUserIds(req.user!, store) : null;
    const users = store.users
      .filter((u) => (scopeIds ? scopeIds.has(u.id) : true))
      .map((u) => toPublicUser(u, store));
    res.json({ employees: users });
  });

  router.post('/admin/employees', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      employeeCode: z.string().trim().min(2, 'Kode karyawan wajib diisi.'),
      name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.'),
      email: z.string().trim().email('Email tidak valid.'),
      password: z.string().min(8, 'Kata sandi awal minimal 8 karakter.'),
      role: z.enum(['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'EMPLOYEE']),
      jobTitle: z.string().trim().min(2, 'Jabatan wajib diisi.'),
      departmentId: z.string().nullable().optional(),
      managerId: z.string().nullable().optional(),
      officeId: z.string().nullable().optional(),
      shiftId: z.string().nullable().optional(),
      phone: z.string().trim().optional().default(''),
      isActive: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const d = parsed.data;
    if (req.user!.role !== 'SUPER_ADMIN' && (d.role === 'SUPER_ADMIN' || d.role === 'HR_ADMIN')) {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat membuat akun admin.' });
      return;
    }
    const store = loadStore();
    if (store.users.some((u) => u.email.toLowerCase() === d.email.toLowerCase())) {
      res.status(409).json({ error: 'Alamat email sudah terdaftar.' });
      return;
    }
    const user: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      employeeCode: d.employeeCode,
      name: d.name,
      email: d.email.toLowerCase(),
      passwordHash: hashPassword(d.password),
      role: d.role,
      jobTitle: d.jobTitle,
      departmentId: d.departmentId || null,
      managerId: d.managerId || null,
      officeId: d.officeId || null,
      shiftId: d.shiftId || null,
      phone: d.phone,
      isActive: d.isActive,
      privacyConsentAt: null,
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    appendAudit(store, req.user!, 'EMPLOYEE_CREATED', 'USER', user.id, `${req.user!.name} menambahkan karyawan ${user.name} (${user.employeeCode}).`);
    saveStore(store);
    res.status(201).json({ employee: toPublicUser(user, store) });
  });

  router.put('/admin/employees/:id', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      employeeCode: z.string().trim().min(2).optional(),
      name: z.string().trim().min(2).optional(),
      email: z.string().trim().email().optional(),
      password: z.string().min(8).optional().or(z.literal('')),
      role: z.enum(['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'EMPLOYEE']).optional(),
      jobTitle: z.string().trim().min(2).optional(),
      departmentId: z.string().nullable().optional(),
      managerId: z.string().nullable().optional(),
      officeId: z.string().nullable().optional(),
      shiftId: z.string().nullable().optional(),
      phone: z.string().trim().optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
      return;
    }
    const d = parsed.data;
    const touchesAdmin =
      user.role === 'SUPER_ADMIN' ||
      user.role === 'HR_ADMIN' ||
      d.role === 'SUPER_ADMIN' ||
      d.role === 'HR_ADMIN';
    if (req.user!.role !== 'SUPER_ADMIN' && touchesAdmin) {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah akun admin.' });
      return;
    }

    if (d.employeeCode !== undefined) user.employeeCode = d.employeeCode;
    if (d.name !== undefined) user.name = d.name;
    if (d.email !== undefined) user.email = d.email.toLowerCase();
    if (d.password) user.passwordHash = hashPassword(d.password);
    if (d.role !== undefined) user.role = d.role;
    if (d.jobTitle !== undefined) user.jobTitle = d.jobTitle;
    if (d.departmentId !== undefined) user.departmentId = d.departmentId;
    if (d.managerId !== undefined) user.managerId = d.managerId;
    if (d.officeId !== undefined) user.officeId = d.officeId;
    if (d.shiftId !== undefined) user.shiftId = d.shiftId;
    if (d.phone !== undefined) user.phone = d.phone;
    if (d.isActive !== undefined) user.isActive = d.isActive;

    appendAudit(store, req.user!, 'EMPLOYEE_UPDATED', 'USER', user.id, `${req.user!.name} memperbarui data karyawan ${user.name}.`);
    saveStore(store);
    res.json({ employee: toPublicUser(user, store) });
  });

  // ---- Reset password karyawan oleh admin (password sementara wajib diganti) ----
  router.post('/admin/employees/:id/reset-password', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      temporaryPassword: z.string().min(8, 'Sandi sementara minimal 8 karakter.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const target = store.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
      return;
    }
    if (req.user!.role !== 'SUPER_ADMIN' && (target.role === 'SUPER_ADMIN' || target.role === 'HR_ADMIN')) {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mereset sandi akun admin.' });
      return;
    }
    target.passwordHash = hashPassword(parsed.data.temporaryPassword);
    target.mustChangePassword = true;
    appendAudit(
      store,
      req.user!,
      'PASSWORD_RESET_BY_ADMIN',
      'USER',
      target.id,
      `${req.user!.name} mereset kata sandi ${target.name} dengan sandi sementara (wajib diganti).`
    );
    saveStore(store);
    res.json({ employee: toPublicUser(target, store), ok: true });
  });

  // ---- Departments ----
  router.get('/departments', (_req, res) => {
    const store = loadStore();
    const departments = store.departments.map((d) => ({
      ...d,
      managerName: store.users.find((u) => u.id === d.managerId)?.name || null,
      memberCount: store.users.filter((u) => u.departmentId === d.id && u.isActive).length,
    }));
    res.json({ departments });
  });

  router.post('/admin/departments', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2, 'Kode departemen wajib diisi.'),
      name: z.string().trim().min(2, 'Nama departemen wajib diisi.'),
      managerId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const dept = {
      id: `dept-${crypto.randomUUID().slice(0, 8)}`,
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      managerId: parsed.data.managerId || null,
      createdAt: new Date().toISOString(),
    };
    store.departments.push(dept);
    appendAudit(store, req.user!, 'DEPARTMENT_CREATED', 'DEPARTMENT', dept.id, `${req.user!.name} membuat departemen ${dept.name}.`);
    saveStore(store);
    res.status(201).json({ department: dept });
  });

  router.put('/admin/departments/:id', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).optional(),
      name: z.string().trim().min(2).optional(),
      managerId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const dept = store.departments.find((d) => d.id === req.params.id);
    if (!dept) {
      res.status(404).json({ error: 'Departemen tidak ditemukan.' });
      return;
    }
    if (parsed.data.code !== undefined) dept.code = parsed.data.code.toUpperCase();
    if (parsed.data.name !== undefined) dept.name = parsed.data.name;
    if (parsed.data.managerId !== undefined) dept.managerId = parsed.data.managerId;
    appendAudit(store, req.user!, 'DEPARTMENT_UPDATED', 'DEPARTMENT', dept.id, `${req.user!.name} memperbarui departemen ${dept.name}.`);
    saveStore(store);
    res.json({ department: dept });
  });

  // ---- Offices & Geofence ----
  router.get('/offices', (_req, res) => {
    const store = loadStore();
    res.json({ offices: store.offices });
  });

  router.post('/admin/offices', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2, 'Kode kantor wajib diisi.'),
      name: z.string().trim().min(2, 'Nama kantor wajib diisi.'),
      address: z.string().trim().min(4, 'Alamat kantor wajib diisi.'),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      radiusMeters: z.number().min(20).max(5000),
      maxAccuracyMeters: z.number().min(10).max(1000).default(100),
      isActive: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const office = {
      id: `off-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      createdAt: new Date().toISOString(),
    };
    store.offices.push(office);
    appendAudit(store, req.user!, 'OFFICE_CREATED', 'OFFICE', office.id, `${req.user!.name} menambah kantor ${office.name}.`);
    saveStore(store);
    res.status(201).json({ office });
  });

  router.put('/admin/offices/:id', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).optional(),
      name: z.string().trim().min(2).optional(),
      address: z.string().trim().min(4).optional(),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      radiusMeters: z.number().min(20).max(5000).optional(),
      maxAccuracyMeters: z.number().min(10).max(1000).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const office = store.offices.find((o) => o.id === req.params.id);
    if (!office) {
      res.status(404).json({ error: 'Lokasi kantor tidak ditemukan.' });
      return;
    }
    Object.assign(office, parsed.data);
    if (parsed.data.code) office.code = parsed.data.code.toUpperCase();
    appendAudit(store, req.user!, 'OFFICE_UPDATED', 'OFFICE', office.id, `${req.user!.name} memperbarui kantor/geofence ${office.name}.`);
    saveStore(store);
    res.json({ office });
  });

  // ---- Kalender Hari Libur (dipakai perhitungan Alpa & cuti) ----
  router.get('/holidays', (_req, res) => {
    const store = loadStore();
    const holidays = [...store.holidays].sort((a, b) => a.date.localeCompare(b.date));
    res.json({ holidays });
  });

  router.post('/admin/holidays', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(2, 'Nama hari libur minimal 2 karakter.'),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid.'),
      note: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    if (store.holidays.some((h) => h.date === parsed.data.date)) {
      res.status(409).json({ error: 'Sudah ada hari libur untuk tanggal tersebut.' });
      return;
    }
    const holiday = {
      id: `hol-${crypto.randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      date: parsed.data.date,
      note: parsed.data.note || undefined,
      createdAt: new Date().toISOString(),
    };
    store.holidays.push(holiday);
    appendAudit(store, req.user!, 'HOLIDAY_CREATED', 'HOLIDAY', holiday.id, `${req.user!.name} menambah hari libur ${holiday.name} pada ${holiday.date}.`);
    saveStore(store);
    res.status(201).json({ holiday });
  });

  router.delete('/admin/holidays/:id', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const store = loadStore();
    const idx = store.holidays.findIndex((h) => h.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Hari libur tidak ditemukan.' });
      return;
    }
    const [removed] = store.holidays.splice(idx, 1);
    appendAudit(store, req.user!, 'HOLIDAY_DELETED', 'HOLIDAY', removed.id, `${req.user!.name} menghapus hari libur ${removed.name}.`);
    saveStore(store);
    res.json({ ok: true });
  });

  // ---- Shifts & Overrides ----
  router.get('/shifts', (req: AuthRequest, res) => {
    const store = loadStore();
    const isEmployee = req.user!.role === 'EMPLOYEE';
    const overrides = store.shiftOverrides
      // Karyawan hanya menerima override miliknya, bukan data pergantian shift rekan kerja.
      .filter((o) => (isEmployee ? o.userId === req.user!.id : true))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((o) => ({
        ...o,
        userName: store.users.find((u) => u.id === o.userId)?.name || '-',
        shiftName: store.shifts.find((s) => s.id === o.shiftId)?.name || '-',
      }));
    res.json({ shifts: store.shifts, overrides });
  });

  router.post('/admin/shifts', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2, 'Kode shift wajib diisi.'),
      name: z.string().trim().min(2, 'Nama shift wajib diisi.'),
      startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam mulai HH:mm.'),
      endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam selesai HH:mm.'),
      graceMinutes: z.number().min(0).max(120).default(15),
      workDays: z.array(z.number().min(1).max(7)).min(1, 'Pilih minimal 1 hari kerja.'),
      isActive: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const shift = {
      id: `shift-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      createdAt: new Date().toISOString(),
    };
    store.shifts.push(shift);
    appendAudit(store, req.user!, 'SHIFT_CREATED', 'SHIFT', shift.id, `${req.user!.name} menambah shift ${shift.name}.`);
    saveStore(store);
    res.status(201).json({ shift });
  });

  router.put('/admin/shifts/:id', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).optional(),
      name: z.string().trim().min(2).optional(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      graceMinutes: z.number().min(0).max(120).optional(),
      workDays: z.array(z.number().min(1).max(7)).min(1).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const shift = store.shifts.find((s) => s.id === req.params.id);
    if (!shift) {
      res.status(404).json({ error: 'Shift tidak ditemukan.' });
      return;
    }
    Object.assign(shift, parsed.data);
    appendAudit(store, req.user!, 'SHIFT_UPDATED', 'SHIFT', shift.id, `${req.user!.name} memperbarui shift ${shift.name}.`);
    saveStore(store);
    res.json({ shift });
  });

  router.post('/admin/shift-overrides', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      userId: z.string().min(1),
      shiftId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      note: z.string().trim().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const override = {
      id: `ovr-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    store.shiftOverrides.unshift(override);
    const emp = store.users.find((u) => u.id === override.userId);
    appendAudit(
      store,
      req.user!,
      'SHIFT_OVERRIDE_CREATED',
      'SHIFT_OVERRIDE',
      override.id,
      `${req.user!.name} menetapkan penggantian shift ${emp?.name || 'karyawan'} tanggal ${override.date}.`
    );
    saveStore(store);
    res.status(201).json({ override });
  });

  // ---- Audit Logs ----
  router.get('/admin/audit', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (req: AuthRequest, res) => {
    const store = loadStore();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const logs = store.auditLogs.filter((l) => {
      if (!search) return true;
      return `${l.actorName} ${l.action} ${l.summary} ${l.targetType}`
        .toLowerCase()
        .includes(search);
    });
    res.json({ logs });
  });

  // ---- System Settings ----
  router.get('/admin/settings', requireRoles('SUPER_ADMIN', 'HR_ADMIN'), (_req, res) => {
    const store = loadStore();
    res.json({ settings: store.settings });
  });

  router.put('/admin/settings', requireRoles('SUPER_ADMIN'), (req: AuthRequest, res) => {
    const schema = z.object({
      orgName: z.string().trim().min(2).optional(),
      timezone: z.string().trim().min(3).optional(),
      requireSelfie: z.boolean().optional(),
      requirePrivacyConsent: z.boolean().optional(),
      allowOffsiteException: z.boolean().optional(),
      maxGpsAccuracyMeters: z.number().min(10).max(1000).optional(),
      photoRetentionDays: z.number().min(7).max(3650).optional(),
      geofenceStrictMode: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    store.settings = {
      ...store.settings,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    appendAudit(store, req.user!, 'SETTINGS_UPDATED', 'SETTINGS', 'global', `${req.user!.name} memperbarui pengaturan sistem SapaHadir.`);
    saveStore(store);
    res.json({ settings: store.settings });
  });

  router.post('/admin/settings/cleanup-photos', requireRoles('SUPER_ADMIN'), (req: AuthRequest, res) => {
    const store = loadStore();
    const removed = cleanupExpiredPhotos(store);
    appendAudit(
      store,
      req.user!,
      'EXPIRED_PHOTOS_CLEANED',
      'SETTINGS',
      'photos',
      `${req.user!.name} menghapus ${removed} foto bukti yang telah kedaluwarsa.`
    );
    saveStore(store);
    res.json({ removed });
  });

  return router;
}

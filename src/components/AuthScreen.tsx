import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Logo } from './Logo';
import { Button, Field, Input, Select } from './Primitives';
import { useToast } from './Toaster';

type AuthView = 'login' | 'setup' | 'forgot' | 'reset';

const TEST_ACCOUNTS = [
  { role: 'Super Admin', email: 'admin@hadiri.test' },
  { role: 'Admin HR', email: 'hr@hadiri.test' },
  { role: 'Manajer', email: 'manajer@hadiri.test' },
  { role: 'Karyawan', email: 'karyawan@hadiri.test' },
];

export const AuthScreen: React.FC = () => {
  const { needsSetup, login, setup, orgName } = useAuth();
  const toast = useToast();

  const [view, setView] = useState<AuthView>(needsSetup ? 'setup' : 'login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showAccounts, setShowAccounts] = useState(false);

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Forgot / reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);

  // Setup 3-step wizard state
  const [setupStep, setSetupStep] = useState<1 | 2 | 3>(1);
  const [setupForm, setSetupForm] = useState({
    orgName: 'SapaHadir',
    timezone: 'Asia/Jakarta',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
    officeName: 'Kantor Pusat',
    officeAddress: '',
    latitude: '-6.2088',
    longitude: '106.8229',
    radiusMeters: '150',
  });
  const [showSetupPass, setShowSetupPass] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Masukkan alamat email Anda.');
      return;
    }
    if (!password) {
      setError('Masukkan kata sandi Anda.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Selamat datang, ${user.name}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (!resetEmail.trim()) {
      setError('Masukkan alamat email akun Anda.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email: resetEmail.trim() }) },
        false
      );
      setInfoMsg(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (resetToken.trim().length < 10) {
      setError('Masukkan token reset dari log server.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({ token: resetToken.trim(), newPassword }),
        },
        false
      );
      toast.success('Kata sandi diperbarui', res.message);
      setView('login');
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const advanceSetup = () => {
    setError(null);
    if (setupStep === 1) {
      if (setupForm.orgName.trim().length < 2) {
        setError('Nama organisasi minimal 2 karakter.');
        return;
      }
      setSetupStep(2);
    } else if (setupStep === 2) {
      if (setupForm.adminName.trim().length < 2) {
        setError('Nama Super Admin minimal 2 karakter.');
        return;
      }
      if (!setupForm.adminEmail.includes('@')) {
        setError('Format email tidak valid.');
        return;
      }
      if (setupForm.adminPassword.length < 8) {
        setError('Kata sandi minimal 8 karakter.');
        return;
      }
      setSetupStep(3);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const lat = Number(setupForm.latitude);
    const lng = Number(setupForm.longitude);
    const rad = Number(setupForm.radiusMeters);
    if (setupForm.officeName.trim().length < 2) {
      setError('Nama kantor minimal 2 karakter.');
      return;
    }
    if (setupForm.officeAddress.trim().length < 4) {
      setError('Alamat kantor minimal 4 karakter.');
      return;
    }
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Koordinat lokasi kantor tidak valid.');
      return;
    }
    if (Number.isNaN(rad) || rad < 20 || rad > 5000) {
      setError('Radius kantor harus antara 20 hingga 5.000 meter.');
      return;
    }
    setSubmitting(true);
    try {
      await setup({
        orgName: setupForm.orgName.trim(),
        timezone: setupForm.timezone,
        adminName: setupForm.adminName.trim(),
        adminEmail: setupForm.adminEmail.trim(),
        adminPassword: setupForm.adminPassword,
        officeName: setupForm.officeName.trim(),
        officeAddress: setupForm.officeAddress.trim(),
        latitude: lat,
        longitude: lng,
        radiusMeters: rad,
      });
      toast.success('Organisasi berhasil disiapkan');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const passwordLongEnough = (val: string) => val.length >= 8;

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.08fr_1fr] bg-kanvas">
      {/* Left Brand Panel */}
      <div className="bg-laut-dalam text-white px-6 py-10 sm:px-12 lg:px-16 flex flex-col justify-between relative overflow-hidden">
        <div>
          <Logo variant="light" size="lg" />
        </div>

        <div className="my-10 lg:my-0 max-w-lg">
          <h1 className="text-[32px] sm:text-[42px] font-extrabold tracking-tight leading-[1.12] text-balance">
            Sapa harimu,
            <br />
            <span className="text-mentari">catat hadirmu.</span>
          </h1>
          <p className="text-[16px] text-white/75 mt-4 leading-relaxed">
            Absensi karyawan berbasis lokasi kantor dan swafoto langsung, lengkap dengan jadwal, cuti, koreksi, dan laporan dalam satu ruang kerja.
          </p>

          {/* Clean architectural office radius illustration */}
          <div className="mt-9 max-w-[380px]">
            <svg
              viewBox="0 0 380 220"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="w-full h-auto"
            >
              {/* Soft ground grid */}
              <rect x="0" y="0" width="380" height="220" rx="20" fill="#0B4F4A" />
              <path
                d="M0 55H380M0 110H380M0 165H380M76 0V220M152 0V220M228 0V220M304 0V220"
                stroke="#FFFFFF"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
              {/* Outer radius ring */}
              <circle
                cx="190"
                cy="112"
                r="82"
                fill="#FFFFFF"
                fillOpacity="0.05"
                stroke="#FFFFFF"
                strokeOpacity="0.28"
                strokeWidth="1.5"
                strokeDasharray="6 6"
              />
              {/* Active office geofence */}
              <circle
                cx="190"
                cy="112"
                r="52"
                fill="#FF7A45"
                fillOpacity="0.14"
                stroke="#FF7A45"
                strokeWidth="2"
              />
              {/* Radius measurement line */}
              <line
                x1="190"
                y1="112"
                x2="242"
                y2="112"
                stroke="#FFC247"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <circle cx="242" cy="112" r="3" fill="#FFC247" />
              {/* Center office building */}
              <rect x="172" y="92" width="36" height="36" rx="8" fill="#FFFFFF" />
              <rect x="180" y="100" width="6" height="6" rx="1" fill="#083B37" />
              <rect x="194" y="100" width="6" height="6" rx="1" fill="#083B37" />
              <rect x="180" y="111" width="6" height="6" rx="1" fill="#083B37" />
              <rect x="194" y="111" width="6" height="6" rx="1" fill="#083B37" />
              {/* Checked-in employee pins */}
              <circle cx="158" cy="86" r="10" fill="#15803D" stroke="#FFFFFF" strokeWidth="2.5" />
              <path d="M154.5 86.2L157 88.7L161.8 83.8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="220" cy="138" r="10" fill="#FF7A45" stroke="#FFFFFF" strokeWidth="2.5" />
              <path d="M216.5 138.2L219 140.7L223.8 135.8" stroke="#12231F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              {/* Clean label */}
              <rect x="250" y="99" width="76" height="24" rx="6" fill="#083B37" stroke="#FFFFFF" strokeOpacity="0.18" />
              <text x="288" y="115" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                Radius 150 m
              </text>
            </svg>
          </div>
        </div>

        <p className="text-[13px] text-white/55">
          © {new Date().getFullYear()} {orgName} · Sistem Absensi Internal
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-[440px]">
          <div className="bg-permukaan border border-garis rounded-[24px] p-6 sm:p-8 shadow-[var(--shadow-kartu)]">
            {view === 'login' && (
              <form onSubmit={handleLogin} className="space-y-5" noValidate>
                <div>
                  <h2 className="text-[24px] font-bold text-tinta">Masuk ke akun Anda</h2>
                  <p className="text-[14px] text-tinta-lembut mt-1">
                    Gunakan email kerja yang terdaftar di {orgName}.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-[10px] bg-bahaya-lembut border border-bahaya/25 text-[13px] text-bahaya font-medium"
                  >
                    {error}
                  </div>
                )}

                <Field label="Email" htmlFor="login-email" required>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="nama@perusahaan.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>

                <Field label="Kata sandi" htmlFor="login-password" required>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Masukkan kata sandi"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-tinta-lembut hover:text-tinta rounded-[8px] cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfoMsg(null);
                      setView('forgot');
                    }}
                    className="text-[13px] font-semibold text-laut hover:underline cursor-pointer"
                  >
                    Lupa kata sandi?
                  </button>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  Masuk
                </Button>

                {needsSetup && (
                  <button
                    type="button"
                    onClick={() => setView('setup')}
                    className="w-full text-center text-[13px] font-semibold text-sapa-gelap hover:underline cursor-pointer"
                  >
                    Mulai setup Super Admin pertama kali
                  </button>
                )}

                {/* Collapsible local test accounts drawer (hanya mode development) */}
                {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true') && (
                  <div className="pt-3 border-t border-garis">
                    <button
                      type="button"
                      onClick={() => setShowAccounts((v) => !v)}
                      className="w-full flex items-center justify-between text-[13px] font-medium text-tinta-lembut hover:text-tinta cursor-pointer min-h-[36px]"
                    >
                      <span>Pilih akun demo (4 peran)</span>
                      {showAccounts ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    {showAccounts && (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-[12px] text-tinta-lembut mb-2">
                          Kata sandi bawaan: <span className="font-semibold text-tinta">SapaHadir123!</span>
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {TEST_ACCOUNTS.map((acc) => (
                            <button
                              key={acc.email}
                              type="button"
                              onClick={() => {
                                setEmail(acc.email);
                                setPassword('SapaHadir123!');
                                setError(null);
                              }}
                              className="text-left p-2.5 rounded-[10px] border border-garis bg-kanvas/60 hover:bg-laut-lembut hover:border-laut/30 transition-colors cursor-pointer"
                            >
                              <p className="text-[12px] font-bold text-tinta">{acc.role}</p>
                              <p className="text-[11px] text-tinta-lembut truncate">{acc.email}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </form>
            )}

            {view === 'forgot' && (
              <form onSubmit={handleForgot} className="space-y-5" noValidate>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoMsg(null);
                    setView('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-laut hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Kembali ke halaman masuk
                </button>
                <div>
                  <h2 className="text-[22px] font-bold text-tinta">Lupa kata sandi</h2>
                  <p className="text-[14px] text-tinta-lembut mt-1">
                    Masukkan email akun Anda untuk membuat token pemulihan kata sandi.
                  </p>
                </div>
                {error && (
                  <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                    {error}
                  </p>
                )}
                {infoMsg && (
                  <p role="status" className="p-3 rounded-[10px] bg-sukses-lembut text-[13px] text-sukses">
                    {infoMsg}
                  </p>
                )}
                <Field label="Email terdaftar" htmlFor="forgot-email" required>
                  <Input
                    id="forgot-email"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nama@perusahaan.id"
                  />
                </Field>
                <Button type="submit" loading={submitting} className="w-full" size="lg">
                  Buat tautan reset
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView('reset');
                  }}
                  className="w-full text-[13px] font-semibold text-laut hover:underline cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Sudah punya token reset?
                </button>
              </form>
            )}

            {view === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4" noValidate>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-laut hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Kembali ke halaman masuk
                </button>
                <div>
                  <h2 className="text-[22px] font-bold text-tinta">Atur ulang kata sandi</h2>
                  <p className="text-[14px] text-tinta-lembut mt-1">
                    Masukkan token pemulihan dari log server dan kata sandi baru.
                  </p>
                </div>
                {error && (
                  <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                    {error}
                  </p>
                )}
                <Field label="Token reset" htmlFor="reset-token" required>
                  <Input
                    id="reset-token"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Tempel token reset di sini"
                  />
                </Field>
                <Field label="Kata sandi baru" htmlFor="reset-pass" required>
                  <div className="relative">
                    <Input
                      id="reset-pass"
                      type={showNewPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass((v) => !v)}
                      aria-label={showNewPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-tinta-lembut hover:text-tinta cursor-pointer"
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p
                    className={`text-[12px] mt-1 flex items-center gap-1 ${
                      passwordLongEnough(newPassword) ? 'text-sukses font-medium' : 'text-tinta-lembut'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Minimal 8 karakter
                  </p>
                </Field>
                <Button type="submit" loading={submitting} className="w-full" size="lg">
                  Simpan kata sandi baru
                </Button>
              </form>
            )}

            {view === 'setup' && (
              <form onSubmit={handleSetupSubmit} className="space-y-5" noValidate>
                <div>
                  <h2 className="text-[22px] font-bold text-tinta">Setup awal organisasi</h2>
                  <p className="text-[14px] text-tinta-lembut mt-1">
                    Langkah {setupStep} dari 3 —{' '}
                    {setupStep === 1
                      ? 'Organisasi'
                      : setupStep === 2
                      ? 'Akun Super Admin'
                      : 'Lokasi Kantor'}
                  </p>
                </div>

                {/* 3-step indicator */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { num: 1, label: 'Organisasi', icon: Building2 },
                    { num: 2, label: 'Akun', icon: ShieldCheck },
                    { num: 3, label: 'Kantor', icon: MapPin },
                  ].map((s) => {
                    const done = setupStep > s.num;
                    const active = setupStep === s.num;
                    return (
                      <div
                        key={s.num}
                        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-[10px] border text-[12px] font-semibold ${
                          active
                            ? 'bg-laut text-white border-laut'
                            : done
                            ? 'bg-sukses-lembut text-sukses border-sukses/25'
                            : 'bg-kanvas text-tinta-lembut border-garis'
                        }`}
                      >
                        <span className="tabular-nums">{done ? '✓' : s.num}.</span>
                        <span className="truncate">{s.label}</span>
                      </div>
                    );
                  })}
                </div>

                {error && (
                  <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                    {error}
                  </p>
                )}

                {setupStep === 1 && (
                  <div className="space-y-4">
                    <Field label="Nama organisasi" htmlFor="setup-org" required>
                      <Input
                        id="setup-org"
                        value={setupForm.orgName}
                        onChange={(e) => setSetupForm({ ...setupForm, orgName: e.target.value })}
                      />
                    </Field>
                    <Field label="Zona waktu" htmlFor="setup-tz" required>
                      <Select
                        id="setup-tz"
                        value={setupForm.timezone}
                        onChange={(e) => setSetupForm({ ...setupForm, timezone: e.target.value })}
                      >
                        <option value="Asia/Jakarta">WIB — Asia/Jakarta</option>
                        <option value="Asia/Makassar">WITA — Asia/Makassar</option>
                        <option value="Asia/Jayapura">WIT — Asia/Jayapura</option>
                      </Select>
                    </Field>
                  </div>
                )}

                {setupStep === 2 && (
                  <div className="space-y-4">
                    <Field label="Nama lengkap Super Admin" htmlFor="setup-name" required>
                      <Input
                        id="setup-name"
                        value={setupForm.adminName}
                        onChange={(e) => setSetupForm({ ...setupForm, adminName: e.target.value })}
                        placeholder="Contoh: Raka Pratama"
                      />
                    </Field>
                    <Field label="Email Super Admin" htmlFor="setup-email" required>
                      <Input
                        id="setup-email"
                        type="email"
                        value={setupForm.adminEmail}
                        onChange={(e) => setSetupForm({ ...setupForm, adminEmail: e.target.value })}
                        placeholder="admin@perusahaan.id"
                      />
                    </Field>
                    <Field label="Kata sandi" htmlFor="setup-pass" required>
                      <div className="relative">
                        <Input
                          id="setup-pass"
                          type={showSetupPass ? 'text' : 'password'}
                          value={setupForm.adminPassword}
                          onChange={(e) =>
                            setSetupForm({ ...setupForm, adminPassword: e.target.value })
                          }
                          className="pr-11"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupPass((v) => !v)}
                          aria-label={showSetupPass ? 'Sembunyikan' : 'Lihat'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-tinta-lembut hover:text-tinta cursor-pointer"
                        >
                          {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p
                        className={`text-[12px] mt-1 flex items-center gap-1 ${
                          passwordLongEnough(setupForm.adminPassword)
                            ? 'text-sukses font-medium'
                            : 'text-tinta-lembut'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Minimal 8 karakter
                      </p>
                    </Field>
                  </div>
                )}

                {setupStep === 3 && (
                  <div className="space-y-4">
                    <Field label="Nama kantor utama" htmlFor="setup-office" required>
                      <Input
                        id="setup-office"
                        value={setupForm.officeName}
                        onChange={(e) => setSetupForm({ ...setupForm, officeName: e.target.value })}
                      />
                    </Field>
                    <Field label="Alamat kantor" htmlFor="setup-addr" required>
                      <Input
                        id="setup-addr"
                        value={setupForm.officeAddress}
                        onChange={(e) =>
                          setSetupForm({ ...setupForm, officeAddress: e.target.value })
                        }
                        placeholder="Jl. Sudirman No. 1, Jakarta"
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Lintang" htmlFor="setup-lat" required>
                        <Input
                          id="setup-lat"
                          value={setupForm.latitude}
                          onChange={(e) => setSetupForm({ ...setupForm, latitude: e.target.value })}
                        />
                      </Field>
                      <Field label="Bujur" htmlFor="setup-lng" required>
                        <Input
                          id="setup-lng"
                          value={setupForm.longitude}
                          onChange={(e) => setSetupForm({ ...setupForm, longitude: e.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label="Radius absensi (meter)" htmlFor="setup-rad" required>
                      <Input
                        id="setup-rad"
                        type="number"
                        min={20}
                        max={5000}
                        value={setupForm.radiusMeters}
                        onChange={(e) =>
                          setSetupForm({ ...setupForm, radiusMeters: e.target.value })
                        }
                      />
                    </Field>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2">
                  {setupStep > 1 ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setSetupStep((s) => (s - 1) as 1 | 2)}
                      icon={<ArrowLeft className="w-4 h-4" />}
                    >
                      Kembali
                    </Button>
                  ) : (
                    <div />
                  )}
                  {setupStep < 3 ? (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={advanceSetup}
                      icon={<ArrowRight className="w-4 h-4" />}
                    >
                      Lanjut
                    </Button>
                  ) : (
                    <Button type="submit" variant="sapa" loading={submitting}>
                      Selesaikan setup
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

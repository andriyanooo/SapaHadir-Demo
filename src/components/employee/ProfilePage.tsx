import React, { useState } from 'react';
import { Check, CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { ROLE_LABEL, formatDateLong } from '../../lib/format';
import { Avatar, Button, Card, Field, Input, PageHeader } from '../Primitives';
import { useToast } from '../Toaster';

export const ProfilePage: React.FC = () => {
  const { user, refreshSession } = useAuth();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [savingConsent, setSavingConsent] = useState(false);

  if (!user) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    if (!currentPassword) {
      setPassError('Masukkan kata sandi saat ini.');
      return;
    }
    if (newPassword.length < 8) {
      setPassError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setSavingPass(true);
    try {
      await apiFetch('/api/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success('Kata sandi berhasil diperbarui');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPassError((err as Error).message);
    } finally {
      setSavingPass(false);
    }
  };

  const handleConsent = async () => {
    setSavingConsent(true);
    try {
      await apiFetch('/api/me/privacy-consent', { method: 'POST' });
      toast.success('Persetujuan privasi berhasil disimpan');
      await refreshSession();
    } catch (err) {
      toast.error('Gagal menyimpan persetujuan', (err as Error).message);
    } finally {
      setSavingConsent(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader title="Profil Saya" subtitle="Identitas akun, penugasan kerja, dan keamanan." />

      <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6 items-start">
        {/* Identity & Assignment */}
        <div className="space-y-6">
          <Card padding="lg" className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={user.name} size="lg" tone="laut" />
              <div className="min-w-0">
                <h2 className="text-[20px] font-bold text-tinta truncate">{user.name}</h2>
                <p className="text-[14px] text-tinta-lembut">
                  {user.jobTitle} · {ROLE_LABEL[user.role]}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-garis text-[14px] pt-2">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Kode karyawan</dt>
                <dd className="font-semibold text-tinta tabular-nums">{user.employeeCode}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Email</dt>
                <dd className="font-semibold text-tinta truncate">{user.email}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Departemen</dt>
                <dd className="font-semibold text-tinta">{user.departmentName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Atasan langsung</dt>
                <dd className="font-semibold text-tinta">{user.managerName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Lokasi kantor</dt>
                <dd className="font-semibold text-tinta">{user.officeName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Shift utama</dt>
                <dd className="font-semibold text-tinta">{user.shiftName || '—'}</dd>
              </div>
            </dl>
          </Card>

          {/* Privacy consent card */}
          <Card padding="lg" className="space-y-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-laut" />
              <h2 className="text-[18px] font-bold text-tinta">Persetujuan Privasi</h2>
            </div>
            {user.privacyConsentAt ? (
              <div className="flex items-center gap-2 text-[14px] text-sukses font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Disetujui pada {formatDateLong(user.privacyConsentAt)}
              </div>
            ) : (
              <>
                <p className="text-[14px] text-tinta-lembut">
                  Anda belum memberikan persetujuan penggunaan lokasi GPS dan foto swafoto untuk absensi.
                </p>
                <Button variant="primary" loading={savingConsent} onClick={handleConsent}>
                  Setujui sekarang
                </Button>
              </>
            )}
          </Card>
        </div>

        {/* Change password */}
        <Card padding="lg">
          <h2 className="text-[18px] font-bold text-tinta mb-4">Ganti kata sandi</h2>
          <form onSubmit={handleChangePassword} className="space-y-4">
            {passError && (
              <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                {passError}
              </p>
            )}

            <Field label="Kata sandi saat ini" htmlFor="cur-pass" required>
              <Input
                id="cur-pass"
                type={showPass ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Field>

            <Field label="Kata sandi baru" htmlFor="new-pass" required>
              <div className="relative">
                <Input
                  id="new-pass"
                  type={showPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan' : 'Lihat'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-tinta-lembut hover:text-tinta cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p
                className={`text-[12px] mt-1 flex items-center gap-1 ${
                  newPassword.length >= 8 ? 'text-sukses font-medium' : 'text-tinta-lembut'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                Minimal 8 karakter
              </p>
            </Field>

            <Button type="submit" loading={savingPass} className="w-full" size="lg">
              Simpan Kata Sandi
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};

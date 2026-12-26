import React, { useEffect, useState } from 'react';
import { Lock, Save, Trash2 } from 'lucide-react';
import type { OrganizationSettings } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

export const SettingsPage: React.FC = () => {
  const { user, setSettings: setGlobalSettings } = useAuth();
  const toast = useToast();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [form, setForm] = useState<OrganizationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ settings: OrganizationSettings }>('/api/admin/settings')
      .then((res) => setForm(res.settings))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !isSuperAdmin) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: OrganizationSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          orgName: form.orgName,
          timezone: form.timezone,
          requireSelfie: form.requireSelfie,
          requirePrivacyConsent: form.requirePrivacyConsent,
          allowOffsiteException: form.allowOffsiteException,
          maxGpsAccuracyMeters: Number(form.maxGpsAccuracyMeters),
          photoRetentionDays: Number(form.photoRetentionDays),
          geofenceStrictMode: form.geofenceStrictMode,
        }),
      });
      setForm(res.settings);
      setGlobalSettings(res.settings);
      toast.success('Pengaturan sistem disimpan');
    } catch (err) {
      toast.error('Gagal menyimpan pengaturan', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCleanupPhotos = async () => {
    setCleaning(true);
    try {
      const res = await apiFetch<{ removed: number }>('/api/admin/settings/cleanup-photos', {
        method: 'POST',
      });
      toast.success(`Pembersihan selesai`, `${res.removed} foto kedaluwarsa dihapus.`);
      setCleanupOpen(false);
    } catch (err) {
      toast.error('Gagal membersihkan foto', (err as Error).message);
    } finally {
      setCleaning(false);
    }
  };

  if (loading) return <Skeleton className="h-[420px] w-full rounded-[16px]" />;
  if (error || !form) {
    return <ErrorState message={error || 'Pengaturan belum dapat dimuat.'} onRetry={load} />;
  }

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Pengaturan Sistem"
        subtitle={
          isSuperAdmin
            ? 'Kelola identitas organisasi, kebijakan absensi, dan penyimpanan foto bukti.'
            : 'Mode baca saja — hanya Super Admin yang dapat mengubah pengaturan sistem.'
        }
      />

      {!isSuperAdmin && (
        <div className="p-3.5 rounded-[12px] bg-laut-lembut border border-laut/20 text-[14px] text-laut flex items-center gap-2.5 font-medium">
          <Lock className="w-4 h-4 shrink-0" />
          Anda login sebagai Admin HR. Semua nilai di bawah ditampilkan dalam mode baca saja.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
        {/* Identity */}
        <Card padding="lg" className="space-y-4">
          <h2 className="text-[18px] font-bold text-tinta">Identitas organisasi</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Nama organisasi" htmlFor="set-org" required>
              <Input
                id="set-org"
                disabled={!isSuperAdmin}
                value={form.orgName}
                onChange={(e) => setForm({ ...form, orgName: e.target.value })}
              />
            </Field>
            <Field label="Zona waktu bawaan" htmlFor="set-tz" required>
              <Select
                id="set-tz"
                disabled={!isSuperAdmin}
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              >
                <option value="Asia/Jakarta">WIB — Asia/Jakarta</option>
                <option value="Asia/Makassar">WITA — Asia/Makassar</option>
                <option value="Asia/Jayapura">WIT — Asia/Jayapura</option>
              </Select>
            </Field>
          </div>
        </Card>

        {/* Attendance policy */}
        <Card padding="lg" className="space-y-4">
          <h2 className="text-[18px] font-bold text-tinta">Kebijakan absensi & lokasi</h2>
          <div className="space-y-3">
            {[
              {
                key: 'requireSelfie' as const,
                label: 'Wajibkan swafoto langsung saat absen',
                desc: 'Karyawan harus mengambil foto dari kamera perangkat sebelum mengirim absensi.',
              },
              {
                key: 'requirePrivacyConsent' as const,
                label: 'Minta persetujuan privasi lokasi dan foto',
                desc: 'Tampilkan persetujuan satu kali sebelum karyawan dapat absen.',
              },
              {
                key: 'allowOffsiteException' as const,
                label: 'Izinkan pengajuan pengecualian offsite',
                desc: 'Karyawan di luar radius kantor dapat mengajukan absensi dengan alasan.',
              },
              {
                key: 'geofenceStrictMode' as const,
                label: 'Tandai otomatis akurasi GPS rendah',
                desc: 'Berikan penanda risiko jika akurasi melewati batas maksimal.',
              },
            ].map((opt) => (
              <label
                key={opt.key}
                className={`flex items-start gap-3 p-3.5 rounded-[12px] border border-garis bg-kanvas/40 ${
                  isSuperAdmin ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={form[opt.key]}
                  onChange={(e) => setForm({ ...form, [opt.key]: e.target.checked })}
                  className="mt-1 w-4 h-4 accent-laut shrink-0"
                />
                <div>
                  <p className="text-[14px] font-semibold text-tinta">{opt.label}</p>
                  <p className="text-[13px] text-tinta-lembut">{opt.desc}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <Field label="Batas akurasi GPS (meter)" htmlFor="set-acc">
              <Input
                id="set-acc"
                type="number"
                min={10}
                max={1000}
                disabled={!isSuperAdmin}
                value={form.maxGpsAccuracyMeters}
                onChange={(e) =>
                  setForm({ ...form, maxGpsAccuracyMeters: Number(e.target.value) })
                }
                className="tabular-nums"
              />
            </Field>
            <Field label="Masa simpan foto bukti (hari)" htmlFor="set-ret">
              <Input
                id="set-ret"
                type="number"
                min={7}
                max={3650}
                disabled={!isSuperAdmin}
                value={form.photoRetentionDays}
                onChange={(e) =>
                  setForm({ ...form, photoRetentionDays: Number(e.target.value) })
                }
                className="tabular-nums"
              />
            </Field>
          </div>
        </Card>

        {isSuperAdmin && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCleanupOpen(true)}
              icon={<Trash2 className="w-4 h-4 text-bahaya" />}
            >
              Hapus foto kedaluwarsa
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={saving}
              icon={<Save className="w-4 h-4" />}
            >
              Simpan pengaturan
            </Button>
          </div>
        )}
      </form>

      <ConfirmDialog
        open={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        onConfirm={handleCleanupPhotos}
        loading={cleaning}
        title="Hapus foto kedaluwarsa?"
        description={`Semua foto bukti absensi yang berusia lebih dari ${form.photoRetentionDays} hari akan dihapus permanen dari server.`}
        confirmLabel="Ya, bersihkan"
      />
    </div>
  );
};

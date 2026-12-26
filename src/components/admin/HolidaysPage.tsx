import React, { useEffect, useState } from 'react';
import { CalendarOff, Plus, Trash2 } from 'lucide-react';
import type { Holiday } from '../../types';
import { apiFetch } from '../../lib/api';
import { formatDateLong } from '../../lib/format';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

export const HolidaysPage: React.FC = () => {
  const toast = useToast();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ holidays: Holiday[] }>('/api/holidays')
      .then((res) => setHolidays(res.holidays))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setName('');
    setDate('');
    setNote('');
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Nama hari libur minimal 2 karakter.');
      return;
    }
    if (!date) {
      setFormError('Pilih tanggal hari libur.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch<{ holiday: Holiday }>('/api/admin/holidays', {
        method: 'POST',
        body: JSON.stringify({ name, date, note }),
      });
      toast.success('Hari libur ditambahkan');
      setDrawerOpen(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (h: Holiday) => {
    if (!window.confirm(`Hapus hari libur "${h.name}" (${formatDateLong(h.date)})?`)) return;
    try {
      await apiFetch(`/api/admin/holidays/${h.id}`, { method: 'DELETE' });
      toast.success('Hari libur dihapus');
      load();
    } catch (err) {
      toast.error('Gagal menghapus hari libur', (err as Error).message);
    }
  };

  if (loading) return <Skeleton className="h-[320px] w-full rounded-[16px]" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Kalender Hari Libur"
        subtitle="Daftar hari libur nasional/cuti bersama yang dipakai perhitungan Alpa dan masa cuti."
        action={
          <Button variant="primary" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Tambah Hari Libur
          </Button>
        }
      />

      {holidays.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarOff className="w-6 h-6" />}
            title="Belum ada hari libur"
            description="Tambahkan hari libur nasional agar tidak dihitung sebagai hari Alpa."
            action={
              <Button variant="primary" onClick={openCreate}>
                Tambahkan hari libur
              </Button>
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-garis">
            {holidays.map((h) => (
              <div key={h.id} className="px-5 py-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-[12px] bg-laut-lembut text-laut flex items-center justify-center shrink-0">
                  <CalendarOff className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-bold text-tinta">{h.name}</p>
                  <p className="text-[13px] text-tinta-lembut tabular-nums">
                    {formatDateLong(h.date)}
                    {h.note ? ` · ${h.note}` : ''}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDelete(h)}
                  icon={<Trash2 className="w-4 h-4" />}
                >
                  Hapus
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Hari libur baru">
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
              {formError}
            </p>
          )}
          <Field label="Nama hari libur" htmlFor="hol-name" required>
            <Input
              id="hol-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Hari Kemerdekaan"
            />
          </Field>
          <Field label="Tanggal" htmlFor="hol-date" required>
            <Input
              id="hol-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Catatan (opsional)" htmlFor="hol-note">
            <Textarea
              id="hol-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: penutupan bersama nasional"
              rows={3}
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full">
            Simpan hari libur
          </Button>
        </form>
      </Drawer>
    </div>
  );
};
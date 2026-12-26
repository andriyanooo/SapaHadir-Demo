import React, { useEffect, useState } from 'react';
import { CalendarClock, Pencil, Plus } from 'lucide-react';
import type { PublicUser, Shift, ShiftOverride } from '../../types';
import { apiFetch } from '../../lib/api';
import { DAY_SHORT_ID, formatDateShort, todayISO } from '../../lib/format';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

interface ShiftOverrideRow extends ShiftOverride {
  userName?: string;
  shiftName?: string;
}

function hhmmToPercent(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h * 60 + m) / (24 * 60)) * 100;
}

export const ShiftsPage: React.FC = () => {
  const toast = useToast();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [overrides, setOverrides] = useState<ShiftOverrideRow[]>([]);
  const [employees, setEmployees] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Shift drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    startTime: '08:00',
    endTime: '17:00',
    graceMinutes: 15,
    workDays: [1, 2, 3, 4, 5],
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Override drawer
  const [ovrOpen, setOvrOpen] = useState(false);
  const [ovrForm, setOvrForm] = useState({
    userId: '',
    shiftId: '',
    date: todayISO(),
    note: '',
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [shRes, empRes] = await Promise.all([
        apiFetch<{ shifts: Shift[]; overrides: ShiftOverrideRow[] }>('/api/shifts'),
        apiFetch<{ employees: PublicUser[] }>('/api/admin/employees'),
      ]);
      setShifts(shRes.shifts);
      setOverrides(shRes.overrides);
      setEmployees(empRes.employees);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setForm({
      code: '',
      name: '',
      startTime: '08:00',
      endTime: '17:00',
      graceMinutes: 15,
      workDays: [1, 2, 3, 4, 5],
      isActive: true,
    });
    setDrawerOpen(true);
  };

  const openEdit = (sh: Shift) => {
    setEditing(sh);
    setFormError(null);
    setForm({
      code: sh.code,
      name: sh.name,
      startTime: sh.startTime,
      endTime: sh.endTime,
      graceMinutes: sh.graceMinutes,
      workDays: sh.workDays,
      isActive: sh.isActive,
    });
    setDrawerOpen(true);
  };

  const toggleDay = (dayNum: number) => {
    setForm((prev) => ({
      ...prev,
      workDays: prev.workDays.includes(dayNum)
        ? prev.workDays.filter((d) => d !== dayNum)
        : [...prev.workDays, dayNum].sort(),
    }));
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.code.trim().length < 2 || form.name.trim().length < 2) {
      setFormError('Kode dan nama shift minimal 2 karakter.');
      return;
    }
    if (form.workDays.length === 0) {
      setFormError('Pilih minimal satu hari kerja.');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, graceMinutes: Number(form.graceMinutes) };
      if (editing) {
        await apiFetch(`/api/admin/shifts/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Shift diperbarui');
      } else {
        await apiFetch('/api/admin/shifts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Shift baru ditambahkan');
      }
      setDrawerOpen(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ovrForm.userId || !ovrForm.shiftId) {
      toast.error('Pilih karyawan dan shift pengganti');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/admin/shift-overrides', {
        method: 'POST',
        body: JSON.stringify(ovrForm),
      });
      toast.success('Penggantian jadwal disimpan');
      setOvrOpen(false);
      load();
    } catch (err) {
      toast.error('Gagal menyimpan jadwal', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Shift & Jadwal"
        subtitle="Atur jam kerja harian dalam visual 24 jam, hari kerja, dan penggantian jadwal."
        action={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOvrForm({
                  userId: employees[0]?.id || '',
                  shiftId: shifts[0]?.id || '',
                  date: todayISO(),
                  note: '',
                });
                setOvrOpen(true);
              }}
            >
              Tetapkan pengganti
            </Button>
            <Button variant="primary" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
              Tambah Shift
            </Button>
          </>
        }
      />

      {loading ? (
        <Skeleton className="h-[340px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <div className="space-y-4">
            {shifts.map((sh) => {
              const leftPct = hhmmToPercent(sh.startTime);
              const rightPct = hhmmToPercent(sh.endTime);
              const widthPct = Math.max(4, rightPct >= leftPct ? rightPct - leftPct : 100 - leftPct);

              return (
                <Card key={sh.id} padding="lg" className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-bold text-tinta">{sh.name}</h2>
                      <p className="text-[13px] text-tinta-lembut tabular-nums">
                        Kode {sh.code} · {sh.startTime}–{sh.endTime} · Toleransi {sh.graceMinutes}{' '}
                        menit
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(sh)}
                      icon={<Pencil className="w-3.5 h-3.5" />}
                    >
                      Ubah
                    </Button>
                  </div>

                  {/* 24-hour working bar */}
                  <div className="space-y-1">
                    <div className="relative h-6 rounded-[8px] bg-kanvas border border-garis overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 bg-laut rounded-[6px]"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        title={`${sh.startTime}–${sh.endTime}`}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-tinta-lembut tabular-nums px-0.5">
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>24:00</span>
                    </div>
                  </div>

                  {/* Work days chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                      const active = sh.workDays.includes(d);
                      return (
                        <span
                          key={d}
                          className={`px-2.5 py-1 rounded-[7px] text-[12px] font-semibold ${
                            active
                              ? 'bg-laut-lembut text-laut'
                              : 'bg-kanvas text-tinta-lembut/60'
                          }`}
                        >
                          {DAY_SHORT_ID[d]}
                        </span>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Shift Overrides Timeline */}
          <Card padding="none">
            <div className="px-5 py-4 border-b border-garis">
              <h2 className="text-[18px] font-bold text-tinta">Linimasa penugasan pengganti</h2>
            </div>
            {overrides.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="w-6 h-6" />}
                title="Belum ada penggantian shift"
                description="Tetapkan shift pengganti untuk kebutuhan rapat, piket, atau perjalanan kerja."
              />
            ) : (
              <div className="divide-y divide-garis">
                {overrides.map((ovr) => (
                  <div key={ovr.id} className="px-5 py-4 flex items-start gap-3.5">
                    <span className="w-3 h-3 rounded-full bg-sapa mt-2 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-bold text-tinta">
                        {ovr.userName} → {ovr.shiftName}
                      </p>
                      <p className="text-[13px] text-tinta-lembut tabular-nums">
                        {formatDateShort(ovr.date)}
                      </p>
                      {ovr.note && <p className="text-[13px] text-tinta mt-1">{ovr.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Shift Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Ubah ${editing.name}` : 'Tambah Shift Baru'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" loading={saving} onClick={handleSaveShift}>
              Simpan shift
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveShift} className="space-y-4">
          {formError && (
            <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-[120px_1fr] gap-3">
            <Field label="Kode" htmlFor="sh-code" required>
              <Input
                id="sh-code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="REG-1"
              />
            </Field>
            <Field label="Nama shift" htmlFor="sh-name" required>
              <Input
                id="sh-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Shift Pagi"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jam masuk" htmlFor="sh-start" required>
              <Input
                id="sh-start"
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="tabular-nums"
              />
            </Field>
            <Field label="Jam pulang" htmlFor="sh-end" required>
              <Input
                id="sh-end"
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="tabular-nums"
              />
            </Field>
          </div>
          <Field label="Masa toleransi keterlambatan (menit)" htmlFor="sh-grace">
            <Input
              id="sh-grace"
              type="number"
              min={0}
              max={120}
              value={form.graceMinutes}
              onChange={(e) => setForm({ ...form, graceMinutes: Number(e.target.value) })}
              className="tabular-nums"
            />
          </Field>
          <div className="space-y-1.5">
            <span className="block text-[13px] font-semibold text-tinta">Hari kerja</span>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                const active = form.workDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(d)}
                    className={`px-3 py-2 rounded-[9px] text-[13px] font-semibold border cursor-pointer min-h-[38px] ${
                      active
                        ? 'bg-laut text-white border-laut'
                        : 'bg-permukaan text-tinta-lembut border-garis hover:bg-kanvas'
                    }`}
                  >
                    {DAY_SHORT_ID[d]}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Drawer>

      {/* Override Drawer */}
      <Drawer
        open={ovrOpen}
        onClose={() => setOvrOpen(false)}
        title="Tetapkan shift pengganti"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOvrOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" loading={saving} onClick={handleSaveOverride}>
              Simpan pengganti
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveOverride} className="space-y-4">
          <Field label="Karyawan" htmlFor="ovr-emp" required>
            <Select
              id="ovr-emp"
              value={ovrForm.userId}
              onChange={(e) => setOvrForm({ ...ovrForm, userId: e.target.value })}
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.employeeCode})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Shift pengganti" htmlFor="ovr-shift" required>
            <Select
              id="ovr-shift"
              value={ovrForm.shiftId}
              onChange={(e) => setOvrForm({ ...ovrForm, shiftId: e.target.value })}
            >
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime}–{s.endTime})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tanggal" htmlFor="ovr-date" required>
            <Input
              id="ovr-date"
              type="date"
              value={ovrForm.date}
              onChange={(e) => setOvrForm({ ...ovrForm, date: e.target.value })}
            />
          </Field>
          <Field label="Catatan" htmlFor="ovr-note">
            <Input
              id="ovr-note"
              value={ovrForm.note}
              onChange={(e) => setOvrForm({ ...ovrForm, note: e.target.value })}
              placeholder="Contoh: Pendampingan rapat pagi"
            />
          </Field>
        </form>
      </Drawer>
    </div>
  );
};

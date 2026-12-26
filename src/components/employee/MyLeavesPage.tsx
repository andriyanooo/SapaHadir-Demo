import React, { useEffect, useMemo, useState } from 'react';
import { CalendarOff, Plus } from 'lucide-react';
import type { LeaveRequest, LeaveType } from '../../types';
import { apiFetch } from '../../lib/api';
import { LEAVE_TYPE_LABEL, formatDateShort, todayISO } from '../../lib/format';
import {
  ApprovalStatusBadge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

const LEAVE_TYPES: LeaveType[] = ['ANNUAL', 'SICK', 'PERSONAL', 'EMERGENCY', 'UNPAID'];

export const MyLeavesPage: React.FC = () => {
  const toast = useToast();
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [type, setType] = useState<LeaveType>('ANNUAL');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<LeaveRequest | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ leaves: LeaveRequest[] }>('/api/leaves/mine')
      .then((res) => setLeaves(res.leaves))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const computedDays = useMemo(() => {
    const s = new Date(`${startDate}T00:00:00Z`).getTime();
    const e = new Date(`${endDate}T00:00:00Z`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
    return Math.floor((e - s) / 86400000) + 1;
  }, [startDate, endDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (computedDays <= 0) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (reason.trim().length < 6) {
      setFormError('Alasan pengajuan minimal 6 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/leaves', {
        method: 'POST',
        body: JSON.stringify({ type, startDate, endDate, reason: reason.trim() }),
      });
      toast.success('Pengajuan cuti terkirim');
      setReason('');
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelLoading(true);
    try {
      await apiFetch(`/api/leaves/${cancelTarget.id}/cancel`, { method: 'POST' });
      toast.success('Pengajuan cuti dibatalkan');
      setCancelTarget(null);
      load();
    } catch (err) {
      toast.error('Gagal membatalkan cuti', (err as Error).message);
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Pengajuan Cuti"
        subtitle="Ajukan cuti baru dan pantau status persetujuannya."
      />

      <div className="grid lg:grid-cols-[1fr_1.1fr] gap-6 items-start">
        {/* Form */}
        <Card padding="lg">
          <h2 className="text-[18px] font-bold text-tinta mb-4">Buat pengajuan baru</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <span className="block text-[13px] font-semibold text-tinta">Jenis cuti</span>
              <div className="flex flex-wrap gap-2">
                {LEAVE_TYPES.map((lt) => (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => setType(lt)}
                    className={`px-3.5 py-2 rounded-[10px] text-[13px] font-semibold border transition-colors min-h-[40px] cursor-pointer ${
                      type === lt
                        ? 'bg-laut text-white border-laut'
                        : 'bg-permukaan text-tinta-lembut border-garis hover:bg-kanvas hover:text-tinta'
                    }`}
                  >
                    {LEAVE_TYPE_LABEL[lt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Tanggal mulai" htmlFor="leave-start" required>
                <Input
                  id="leave-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value > endDate) setEndDate(e.target.value);
                  }}
                />
              </Field>
              <Field label="Tanggal selesai" htmlFor="leave-end" required>
                <Input
                  id="leave-end"
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </div>

            <div className="px-3.5 py-2.5 rounded-[10px] bg-kanvas border border-garis text-[14px] flex items-center justify-between">
              <span className="text-tinta-lembut">Total durasi otomatis</span>
              <strong className="text-laut tabular-nums">{computedDays} hari</strong>
            </div>

            <Field label="Alasan" htmlFor="leave-reason" required>
              <Textarea
                id="leave-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Tuliskan keterangan singkat pengajuan cuti Anda..."
              />
            </Field>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              icon={<Plus className="w-4 h-4" />}
              className="w-full"
            >
              Kirim Pengajuan Cuti
            </Button>
          </form>
        </Card>

        {/* Timeline list */}
        <Card padding="none">
          <div className="px-5 py-4 border-b border-garis">
            <h2 className="text-[18px] font-bold text-tinta">Riwayat pengajuan</h2>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : error ? (
            <div className="p-5">
              <ErrorState message={error} onRetry={load} />
            </div>
          ) : leaves.length === 0 ? (
            <EmptyState
              icon={<CalendarOff className="w-6 h-6" />}
              title="Belum ada pengajuan cuti"
              description="Pengajuan cuti Anda akan tampil di sini beserta status peninjauannya."
            />
          ) : (
            <div className="divide-y divide-garis">
              {leaves.map((lv) => (
                <div key={lv.id} className="px-5 py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-bold text-tinta">
                        {LEAVE_TYPE_LABEL[lv.type]} ·{' '}
                        <span className="tabular-nums">{lv.days} hari</span>
                      </p>
                      <p className="text-[13px] text-tinta-lembut tabular-nums">
                        {formatDateShort(lv.startDate)} – {formatDateShort(lv.endDate)}
                      </p>
                    </div>
                    <ApprovalStatusBadge status={lv.status} />
                  </div>
                  <p className="text-[14px] text-tinta">{lv.reason}</p>
                  {lv.reviewNote && (
                    <p className="text-[13px] text-tinta-lembut bg-kanvas px-3 py-2 rounded-[8px]">
                      Catatan peninjau ({lv.reviewerName || 'Peninjau'}): {lv.reviewNote}
                    </p>
                  )}
                  {lv.status === 'PENDING' && (
                    <div className="pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setCancelTarget(lv)}
                      >
                        Batalkan pengajuan
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        loading={cancelLoading}
        title="Batalkan pengajuan cuti?"
        description="Pengajuan ini akan ditandai sebagai dibatalkan dan tidak lagi menunggu persetujuan."
        confirmLabel="Ya, batalkan"
      />
    </div>
  );
};

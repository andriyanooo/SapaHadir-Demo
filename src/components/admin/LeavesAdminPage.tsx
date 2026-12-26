import React, { useEffect, useState } from 'react';
import { CalendarOff } from 'lucide-react';
import type { ApprovalStatus, LeaveRequest, NavCounts } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { LEAVE_TYPE_LABEL, formatDateShort } from '../../lib/format';
import {
  ApprovalStatusBadge,
  Avatar,
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  PageHeader,
  Skeleton,
  Tabs,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

export const LeavesAdminPage: React.FC = () => {
  const { updateNavCounts } = useAuth();
  const toast = useToast();
  const [statusTab, setStatusTab] = useState<'ALL' | ApprovalStatus>('PENDING');
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const [busy, setBusy] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ leaves: LeaveRequest[] }>(`/api/admin/leaves?status=${statusTab}`)
      .then((res) => setLeaves(res.leaves))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusTab]);

  const handleReview = async (decision: 'APPROVE' | 'REJECT', note = '') => {
    if (!selected) return;
    if (decision === 'REJECT' && note.trim().length < 4) {
      toast.error('Alasan penolakan minimal 4 karakter');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ navCounts?: NavCounts }>(
        `/api/admin/leaves/${selected.id}/review`,
        { method: 'POST', body: JSON.stringify({ decision, note }) }
      );
      if (res.navCounts) updateNavCounts(res.navCounts);
      toast.success(decision === 'APPROVE' ? 'Cuti disetujui' : 'Cuti ditolak');
      setRejectOpen(false);
      setRejectNote('');
      setSelected(null);
      load();
    } catch (err) {
      toast.error('Gagal memproses cuti', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Pengelolaan Cuti"
        subtitle="Tinjau dan proses pengajuan cuti karyawan."
      />

      <Tabs
        activeId={statusTab}
        onChange={(id) => setStatusTab(id as 'ALL' | ApprovalStatus)}
        tabs={[
          { id: 'PENDING', label: 'Menunggu' },
          { id: 'APPROVED', label: 'Disetujui' },
          { id: 'REJECTED', label: 'Ditolak' },
          { id: 'CANCELLED', label: 'Dibatalkan' },
          { id: 'ALL', label: 'Semua' },
        ]}
      />

      {loading ? (
        <Skeleton className="h-[280px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : leaves.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarOff className="w-6 h-6" />}
            title="Tidak ada pengajuan cuti"
            description="Tidak ada data cuti pada tab status yang dipilih."
          />
        </Card>
      ) : (
        <Card padding="none">
          <div className="divide-y divide-garis">
            {leaves.map((lv) => (
              <button
                key={lv.id}
                type="button"
                onClick={() => setSelected(lv)}
                className="w-full px-5 py-4 text-left hover:bg-kanvas/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={lv.userName || 'K'} size="md" tone="soft" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta truncate">
                      {lv.userName} · {LEAVE_TYPE_LABEL[lv.type]}
                    </p>
                    <p className="text-[13px] text-tinta-lembut tabular-nums">
                      {formatDateShort(lv.startDate)} – {formatDateShort(lv.endDate)} ({lv.days}{' '}
                      hari) · {lv.departmentName || '—'}
                    </p>
                  </div>
                </div>
                <ApprovalStatusBadge status={lv.status} />
              </button>
            ))}
          </div>
        </Card>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.userName || 'Detail Cuti'}
        subtitle={selected ? `${LEAVE_TYPE_LABEL[selected.type]} · ${selected.days} hari` : ''}
        footer={
          selected?.status === 'PENDING' ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setRejectOpen(true)}>
                Tolak
              </Button>
              <Button variant="primary" loading={busy} onClick={() => handleReview('APPROVE')}>
                Setujui cuti
              </Button>
            </>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <ApprovalStatusBadge status={selected.status} />
            <dl className="divide-y divide-garis text-[14px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Periode</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {formatDateShort(selected.startDate)} – {formatDateShort(selected.endDate)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Durasi</dt>
                <dd className="font-semibold text-tinta tabular-nums">{selected.days} hari</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Departemen</dt>
                <dd className="font-semibold text-tinta">{selected.departmentName || '—'}</dd>
              </div>
              <div className="py-2.5 space-y-1">
                <dt className="text-tinta-lembut">Alasan</dt>
                <dd className="text-tinta">{selected.reason}</dd>
              </div>
              {selected.reviewNote && (
                <div className="py-2.5 space-y-1">
                  <dt className="text-tinta-lembut">Catatan peninjau</dt>
                  <dd className="text-tinta">{selected.reviewNote}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Drawer>

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Tolak pengajuan cuti"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => handleReview('REJECT', rejectNote)}
            >
              Tolak cuti
            </Button>
          </>
        }
      >
        <Field label="Alasan penolakan" htmlFor="lv-reject-note" required>
          <Textarea
            id="lv-reject-note"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Tuliskan alasan penolakan..."
          />
        </Field>
      </Modal>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowRight, FilePenLine } from 'lucide-react';
import type { CorrectionRequest, NavCounts } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatDateShort } from '../../lib/format';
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

export const CorrectionsAdminPage: React.FC = () => {
  const { updateNavCounts } = useAuth();
  const toast = useToast();
  const [statusTab, setStatusTab] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [items, setItems] = useState<CorrectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CorrectionRequest | null>(null);
  const [busy, setBusy] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ corrections: CorrectionRequest[] }>(`/api/admin/corrections?status=${statusTab}`)
      .then((res) => setItems(res.corrections))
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
        `/api/admin/corrections/${selected.id}/review`,
        { method: 'POST', body: JSON.stringify({ decision, note }) }
      );
      if (res.navCounts) updateNavCounts(res.navCounts);
      toast.success(decision === 'APPROVE' ? 'Koreksi disetujui' : 'Koreksi ditolak');
      setRejectOpen(false);
      setRejectNote('');
      setSelected(null);
      load();
    } catch (err) {
      toast.error('Gagal memproses koreksi', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Koreksi Absensi"
        subtitle="Bandingkan jam tercatat dengan jam yang diminta sebelum menyetujui."
      />

      <Tabs
        activeId={statusTab}
        onChange={(id) => setStatusTab(id as 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED')}
        tabs={[
          { id: 'PENDING', label: 'Menunggu' },
          { id: 'APPROVED', label: 'Disetujui' },
          { id: 'REJECTED', label: 'Ditolak' },
          { id: 'ALL', label: 'Semua' },
        ]}
      />

      {loading ? (
        <Skeleton className="h-[280px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FilePenLine className="w-6 h-6" />}
            title="Tidak ada koreksi absensi"
            description="Tidak ada pengajuan koreksi pada tab status yang dipilih."
          />
        </Card>
      ) : (
        <Card padding="none">
          <div className="divide-y divide-garis">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className="w-full px-5 py-4 text-left hover:bg-kanvas/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={item.userName || 'K'} size="md" tone="soft" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta truncate">
                      {item.userName} · {formatDateShort(item.date)}
                    </p>
                    <p className="text-[13px] text-tinta-lembut tabular-nums">
                      Diminta: {item.requestedCheckIn || '—'} – {item.requestedCheckOut || '—'} ·{' '}
                      {item.departmentName || '—'}
                    </p>
                  </div>
                </div>
                <ApprovalStatusBadge status={item.status} />
              </button>
            ))}
          </div>
        </Card>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.userName || 'Detail Koreksi'}
        subtitle={selected ? formatDateShort(selected.date) : ''}
        footer={
          selected?.status === 'PENDING' ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setRejectOpen(true)}>
                Tolak
              </Button>
              <Button variant="primary" loading={busy} onClick={() => handleReview('APPROVE')}>
                Setujui & perbarui jam
              </Button>
            </>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <ApprovalStatusBadge status={selected.status} />

            {/* Side-by-side comparison */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 p-4 rounded-[14px] bg-kanvas border border-garis">
              <div>
                <p className="text-[12px] font-semibold text-tinta-lembut">Jam lama</p>
                <p className="text-[18px] font-bold text-tinta tabular-nums mt-0.5">
                  {selected.originalCheckIn || '—'}
                </p>
                <p className="text-[14px] text-tinta-lembut tabular-nums">
                  {selected.originalCheckOut || '—'}
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-laut" />
              <div className="text-right">
                <p className="text-[12px] font-semibold text-laut">Jam diminta</p>
                <p className="text-[18px] font-bold text-laut tabular-nums mt-0.5">
                  {selected.requestedCheckIn || '—'}
                </p>
                <p className="text-[14px] text-tinta tabular-nums">
                  {selected.requestedCheckOut || '—'}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[13px] font-semibold text-tinta-lembut">Alasan pengajuan</p>
              <p className="text-[15px] text-tinta">{selected.reason}</p>
            </div>

            {selected.reviewNote && (
              <div className="space-y-1 p-3.5 rounded-[10px] bg-kanvas">
                <p className="text-[12px] font-semibold text-tinta-lembut">Catatan peninjau</p>
                <p className="text-[14px] text-tinta">{selected.reviewNote}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Tolak koreksi absensi"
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
              Tolak koreksi
            </Button>
          </>
        }
      >
        <Field label="Alasan penolakan" htmlFor="cor-reject-note" required>
          <Textarea
            id="cor-reject-note"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Jelaskan alasan penolakan koreksi..."
          />
        </Field>
      </Modal>
    </div>
  );
};

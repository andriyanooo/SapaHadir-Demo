import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Search, ShieldAlert, Trash2 } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, NavCounts } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import {
  ATTENDANCE_STATUS_LABEL,
  formatDateLong,
  formatDateShort,
  formatTime,
  todayISO,
} from '../../lib/format';
import {
  AttendanceStatusBadge,
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  FilterChip,
  Input,
  Modal,
  PageHeader,
  RiskFlagBadge,
  Select,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

interface AttendanceListPageProps {
  mode: 'monitoring' | 'history';
}

const STATUS_FILTERS: Array<{ id: 'ALL' | AttendanceStatus; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'PRESENT', label: 'Hadir' },
  { id: 'LATE', label: 'Terlambat' },
  { id: 'OFFSITE_EXCEPTION', label: 'Offsite' },
  { id: 'ON_LEAVE', label: 'Cuti' },
  { id: 'ABSENT', label: 'Alpa' },
];

export const AttendanceListPage: React.FC<AttendanceListPageProps> = ({ mode }) => {
  const { user, updateNavCounts } = useAuth();
  const toast = useToast();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(mode === 'monitoring' ? todayISO() : '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [riskOnly, setRiskOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 50;

  const [selected, setSelected] = useState<AttendanceRecord | null>(null);
  const [busy, setBusy] = useState(false);

  // Offsite reject modal
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  // Super Admin delete photo confirmation & reset status
  const [deletePhotoKind, setDeletePhotoKind] = useState<'in' | 'out' | null>(null);
  const [resetStatusVal, setResetStatusVal] = useState<AttendanceStatus>('PRESENT');

  const load = () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (mode === 'monitoring') {
      // Pantauan: hari ini + semua offsite PENDING dari tanggal mana pun.
      params.set('mode', 'monitoring');
    } else {
      if (date) params.set('date', date);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
    }
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (riskOnly) params.set('riskOnly', 'true');
    if (search.trim()) params.set('search', search.trim());
    if (mode !== 'monitoring') {
      params.set('page', String(page));
      params.set('pageSize', String(pageSize));
    }

    apiFetch<{ records: AttendanceRecord[]; total?: number }>(
      `/api/admin/attendance?${params.toString()}`
    )
      .then((res) => {
        setRecords(res.records);
        if (typeof res.total === 'number') setTotal(res.total);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, startDate, endDate, statusFilter, riskOnly, mode, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleReviewOffsite = async (decision: 'APPROVE' | 'REJECT', note = '') => {
    if (!selected) return;
    if (decision === 'REJECT' && note.trim().length < 4) {
      toast.error('Alasan penolakan minimal 4 karakter');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ record: AttendanceRecord; navCounts?: NavCounts }>(
        `/api/admin/attendance/${selected.id}/review-offsite`,
        { method: 'POST', body: JSON.stringify({ decision, note }) }
      );
      if (res.navCounts) updateNavCounts(res.navCounts);
      setSelected(res.record);
      setRejectOpen(false);
      setRejectNote('');
      toast.success(
        decision === 'APPROVE' ? 'Pengecualian offsite disetujui' : 'Pengecualian offsite ditolak'
      );
      load();
    } catch (err) {
      toast.error('Gagal menyimpan keputusan', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!selected || !deletePhotoKind) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ record: AttendanceRecord }>(
        `/api/admin/attendance/${selected.id}/photo/${deletePhotoKind}`,
        { method: 'DELETE' }
      );
      setSelected(res.record);
      setDeletePhotoKind(null);
      toast.success('Foto bukti berhasil dihapus');
      load();
    } catch (err) {
      toast.error('Gagal menghapus foto', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetStatus = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ record: AttendanceRecord }>(
        `/api/admin/attendance/${selected.id}/reset-status`,
        { method: 'POST', body: JSON.stringify({ status: resetStatusVal }) }
      );
      setSelected(res.record);
      toast.success('Status kehadiran diperbarui');
      load();
    } catch (err) {
      toast.error('Gagal memperbarui status', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title={mode === 'monitoring' ? 'Pantauan Kehadiran' : 'Riwayat Absensi'}
        subtitle={
          mode === 'monitoring'
            ? 'Awasi catatan masuk, jarak lokasi, dan penanda risiko secara langsung.'
            : 'Telusuri catatan kehadiran karyawan berdasarkan tanggal dan status.'
        }
      />

      {/* Filter bar */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-tinta-lembut absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Cari nama, kode karyawan, atau kantor..."
              className="pl-10"
            />
          </div>
          <div className="flex gap-2">
            {mode === 'monitoring' ? (
              <span className="hidden sm:inline-flex items-center px-3 rounded-[10px] bg-laut-lembut text-laut text-[13px] font-semibold whitespace-nowrap">
                Hari ini + offsite menunggu
              </span>
            ) : (
              <>
                <div className="flex items-center gap-1.5 bg-permukaan border border-garis rounded-[10px] px-2">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Tanggal mulai"
                    className="w-auto min-w-[150px] border-0"
                  />
                  <span className="text-tinta-lembut text-[13px] hidden sm:inline">s.d.</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Tanggal akhir"
                    className="w-auto min-w-[150px] border-0"
                  />
                </div>
                <Button variant="secondary" size="md" onClick={load}>
                  Cari
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((sf) => (
            <FilterChip
              key={sf.id}
              active={statusFilter === sf.id}
              onClick={() => setStatusFilter(sf.id)}
            >
              {sf.label}
            </FilterChip>
          ))}
          <FilterChip active={riskOnly} onClick={() => setRiskOnly((v) => !v)}>
            <ShieldAlert className="w-3.5 h-3.5" />
            Ada risiko
          </FilterChip>
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-[340px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : records.length === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada catatan ditemukan"
            description="Coba ubah filter tanggal, status, atau kata kunci pencarian."
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {/* Desktop sticky table */}
          <div className="hidden md:block overflow-x-auto max-h-[580px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-kanvas border-b border-garis text-[12px] font-bold text-tinta-lembut">
                <tr>
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Masuk</th>
                  <th className="py-3 px-4">Pulang</th>
                  <th className="py-3 px-4">Jarak</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Penanda Risiko</th>
                  <th className="py-3 px-4 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-garis text-[14px]">
                {records.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => {
                      setSelected(rec);
                      setResetStatusVal(rec.status);
                    }}
                    className="hover:bg-kanvas/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={rec.userName || 'K'} size="sm" tone="soft" />
                        <div className="min-w-0">
                          <p className="font-semibold text-tinta truncate">{rec.userName}</p>
                          <p className="text-[12px] text-tinta-lembut tabular-nums">
                            {rec.employeeCode} · {rec.departmentName || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      {formatDateShort(rec.date)}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium">
                      {formatTime(rec.checkInAt)}
                    </td>
                    <td className="py-3 px-4 tabular-nums">{formatTime(rec.checkOutAt)}</td>
                    <td className="py-3 px-4 tabular-nums">
                      {rec.checkInDistance !== null ? `${rec.checkInDistance} m` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <AttendanceStatusBadge status={rec.status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {rec.riskFlags.length === 0 ? (
                          <span className="text-tinta-lembut text-[12px]">—</span>
                        ) : (
                          rec.riskFlags.slice(0, 2).map((f) => (
                            <RiskFlagBadge key={f} flag={f} />
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-[13px] font-semibold text-laut hover:underline">
                        Rincian
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="md:hidden divide-y divide-garis">
            {records.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => {
                  setSelected(rec);
                  setResetStatusVal(rec.status);
                }}
                className="w-full text-left p-4 space-y-2 hover:bg-kanvas/60 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={rec.userName || 'K'} size="sm" tone="soft" />
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-tinta truncate">{rec.userName}</p>
                      <p className="text-[12px] text-tinta-lembut tabular-nums">
                        {formatDateShort(rec.date)} · {formatTime(rec.checkInAt)}–
                        {formatTime(rec.checkOutAt)}
                      </p>
                    </div>
                  </div>
                  <AttendanceStatusBadge status={rec.status} />
                </div>
                {rec.riskFlags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {rec.riskFlags.map((f) => (
                      <RiskFlagBadge key={f} flag={f} />
                    ))}
                  </div>
                )}
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Pagination (Riwayat) */}
      {mode !== 'monitoring' && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-[13px] text-tinta-lembut tabular-nums">
            {total} catatan
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Sebelumnya
            </Button>
            <span className="text-[13px] text-tinta-lembut tabular-nums">
              Hal. {page} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Berikutnya
            </Button>
          </div>
        </div>
      )}

      {/* Detail & Review Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.userName || 'Detail Absensi'}
        subtitle={
          selected ? `${formatDateLong(selected.date)} · ${selected.officeName || '—'}` : ''
        }
        footer={
          selected?.isOffsiteRequest && selected.offsiteApprovalStatus === 'PENDING' ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setRejectOpen(true)}>
                Tolak offsite
              </Button>
              <Button
                variant="primary"
                loading={busy}
                onClick={() => handleReviewOffsite('APPROVE')}
              >
                Setujui offsite
              </Button>
            </>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <AttendanceStatusBadge status={selected.status} />
              {selected.riskFlags.map((f) => (
                <RiskFlagBadge key={f} flag={f} />
              ))}
            </div>

            <dl className="divide-y divide-garis text-[14px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Kode / Departemen</dt>
                <dd className="font-semibold text-tinta text-right">
                  {selected.employeeCode} · {selected.departmentName || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jam masuk / pulang</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {formatTime(selected.checkInAt)} / {formatTime(selected.checkOutAt)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jarak / akurasi masuk</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {selected.checkInDistance ?? '—'} m / ±{selected.checkInAccuracy ?? '—'} m
                </dd>
              </div>
              {selected.offsiteReason && (
                <div className="py-2.5 space-y-1">
                  <dt className="text-peringatan font-semibold">Alasan pengecualian offsite</dt>
                  <dd className="text-tinta">{selected.offsiteReason}</dd>
                </div>
              )}
              {selected.reviewNote && (
                <div className="py-2.5 space-y-1">
                  <dt className="text-tinta-lembut">Catatan peninjau</dt>
                  <dd className="text-tinta">{selected.reviewNote}</dd>
                </div>
              )}
            </dl>

            {/* Evidence photos */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { kind: 'in' as const, label: 'Swafoto masuk', url: selected.checkInPhotoUrl },
                { kind: 'out' as const, label: 'Swafoto pulang', url: selected.checkOutPhotoUrl },
              ].map((p) => (
                <div key={p.kind} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-tinta-lembut">{p.label}</span>
                    {isSuperAdmin && p.url && (
                      <button
                        type="button"
                        onClick={() => setDeletePhotoKind(p.kind)}
                        className="text-[12px] text-bahaya hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                  {p.url ? (
                    <img
                      src={p.url}
                      alt={p.label}
                      className="w-full aspect-[4/3] object-cover rounded-[12px] border border-garis"
                    />
                  ) : (
                    <div className="w-full aspect-[4/3] rounded-[12px] border border-garis bg-kanvas flex flex-col items-center justify-center text-tinta-lembut text-[12px] gap-1">
                      <ImageIcon className="w-5 h-5" />
                      <span>Tidak ada foto</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Super Admin only: Reset Status */}
            {isSuperAdmin && (
              <div className="pt-4 border-t border-garis space-y-2.5">
                <p className="text-[13px] font-bold text-tinta">Reset status (Super Admin)</p>
                <div className="flex gap-2">
                  <Select
                    value={resetStatusVal}
                    onChange={(e) => setResetStatusVal(e.target.value as AttendanceStatus)}
                  >
                    {Object.entries(ATTENDANCE_STATUS_LABEL)
                      .filter(([k]) => k !== 'NOT_CHECKED_IN')
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </Select>
                  <Button variant="secondary" loading={busy} onClick={handleResetStatus}>
                    Simpan
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Reject Offsite Modal */}
      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Tolak pengecualian offsite"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => handleReviewOffsite('REJECT', rejectNote)}
            >
              Tolak (tandai Alpa)
            </Button>
          </>
        }
      >
        <Field label="Alasan penolakan" htmlFor="offsite-reject-note" required>
          <Textarea
            id="offsite-reject-note"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Jelaskan mengapa pengecualian tidak dapat disetujui..."
          />
        </Field>
      </Modal>

      {/* Confirm delete photo */}
      <ConfirmDialog
        open={Boolean(deletePhotoKind)}
        onClose={() => setDeletePhotoKind(null)}
        onConfirm={handleDeletePhoto}
        loading={busy}
        title="Hapus foto bukti?"
        description="Foto ini akan dihapus permanen dari penyimpanan privat server dan tidak dapat dipulihkan."
        confirmLabel="Hapus foto"
      />
    </div>
  );
};

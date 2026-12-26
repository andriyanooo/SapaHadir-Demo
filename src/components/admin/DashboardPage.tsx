import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPinOff,
  XCircle,
} from 'lucide-react';
import type { DashboardSummary, NavCounts } from '../../types';
import type { PageId } from '../../config/navigation';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import {
  LEAVE_TYPE_LABEL,
  formatDateLong,
  formatDateShort,
  formatTime,
} from '../../lib/format';
import {
  AttendanceStatusBadge,
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  PageHeader,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

interface DashboardPageProps {
  mode: 'admin' | 'manager';
  onNavigate: (page: PageId) => void;
}

interface RejectTarget {
  kind: 'leave' | 'correction' | 'offsite';
  id: string;
  label: string;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ mode, onNavigate }) => {
  const { updateNavCounts } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<RejectTarget | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<DashboardSummary>('/api/dashboard/summary')
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const performDecision = async (
    kind: 'leave' | 'correction' | 'offsite',
    id: string,
    decision: 'APPROVE' | 'REJECT',
    note = ''
  ) => {
    setBusyId(id);
    try {
      const url =
        kind === 'leave'
          ? `/api/admin/leaves/${id}/review`
          : kind === 'correction'
          ? `/api/admin/corrections/${id}/review`
          : `/api/admin/attendance/${id}/review-offsite`;
      const res = await apiFetch<{ navCounts?: NavCounts }>(url, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      });
      if (res.navCounts) updateNavCounts(res.navCounts);
      toast.success(decision === 'APPROVE' ? 'Pengajuan disetujui' : 'Pengajuan ditolak');
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err) {
      toast.error('Tindakan belum berhasil', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 4) {
      setRejectError('Alasan penolakan wajib diisi minimal 4 karakter.');
      return;
    }
    setRejectError(null);
    performDecision(rejectTarget.kind, rejectTarget.id, 'REJECT', rejectReason.trim());
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-[190px] w-full rounded-[16px]" />
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-[260px] rounded-[16px]" />
          <Skeleton className="h-[260px] rounded-[16px]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Ringkasan tidak tersedia.'} onRetry={load} />;
  }

  const setupDone = data.setupChecklist.filter((c) => c.done).length;
  const setupTotal = data.setupChecklist.length;
  const totalToday = Math.max(1, data.counts.totalEmployees);
  const compSegments = [
    { label: 'Hadir', value: data.counts.present, color: '#15803D' },
    { label: 'Terlambat', value: data.counts.late, color: '#FFC247' },
    { label: 'Offsite', value: data.counts.offsiteException, color: '#FF7A45' },
    { label: 'Cuti', value: data.counts.onLeave, color: '#0B4F4A' },
    { label: 'Belum Absen', value: data.counts.notCheckedIn, color: '#BFD4CD' },
    { label: 'Alpa', value: data.counts.absent, color: '#DC2626' },
  ];

  const isManager = mode === 'manager';

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title={isManager ? 'Beranda Tim' : 'Ringkasan Kehadiran'}
        subtitle={formatDateLong(data.date)}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('monitoring')}
            icon={<ArrowRight className="w-4 h-4" />}
          >
            Buka Pantauan
          </Button>
        }
      />

      {/* Setup Checklist if incomplete (Admin only) */}
      {!isManager && setupDone < setupTotal && (
        <Card className="bg-laut-lembut/65 border-laut/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <h2 className="text-[16px] font-bold text-tinta">
              Langkah kesiapan organisasi
            </h2>
            <span className="text-[13px] font-semibold text-laut tabular-nums">
              {setupDone} dari {setupTotal} selesai
            </span>
          </div>
          <div className="h-2 rounded-full bg-permukaan overflow-hidden mb-4">
            <div
              className="h-full bg-laut transition-all duration-300"
              style={{ width: `${(setupDone / setupTotal) * 100}%` }}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {data.setupChecklist.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => onNavigate(step.targetPage as PageId)}
                className="flex items-center gap-2.5 text-left px-3 py-2 rounded-[10px] bg-permukaan border border-garis hover:border-laut/35 transition-colors cursor-pointer"
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    step.done ? 'bg-sukses text-white' : 'border border-garis-kuat'
                  }`}
                >
                  {step.done && <Check className="w-3.5 h-3.5" />}
                </span>
                <span
                  className={`text-[13px] ${
                    step.done ? 'line-through text-tinta-lembut' : 'font-medium text-tinta'
                  }`}
                >
                  {step.label}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Priority #1: Action Queue (Perlu Anda Tindak) */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-garis flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[18px] font-bold text-tinta">Perlu Anda Tindak</h2>
            {data.pendingQueues.totalPending > 0 && (
              <span className="px-2.5 py-0.5 rounded-[7px] bg-sapa text-tinta text-[12px] font-bold tabular-nums">
                {data.pendingQueues.totalPending}
              </span>
            )}
          </div>
          <span className="text-[13px] text-tinta-lembut hidden sm:inline">
            Pengecualian, cuti, dan koreksi yang menunggu
          </span>
        </div>

        {data.pendingQueues.totalPending === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-6 h-6 text-sukses" />}
            title="Semua pengajuan sudah ditindak"
            description="Tidak ada pengecualian offsite, cuti, atau koreksi absensi yang menunggu persetujuan."
          />
        ) : (
          <div className="divide-y divide-garis">
            {data.pendingQueues.offsites.map((off) => (
              <div
                key={off.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-sapa-lembut text-[#B84314] inline-flex items-center justify-center shrink-0 mt-0.5">
                    <MapPinOff className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta">
                      {off.userName} · Pengecualian Offsite
                    </p>
                    <p className="text-[13px] text-tinta-lembut tabular-nums">
                      {formatDateShort(off.date)} · Jarak {off.checkInDistance ?? '-'} m dari{' '}
                      {off.officeName || 'kantor'}
                    </p>
                    {off.offsiteReason && (
                      <p className="text-[13px] text-tinta mt-1">{off.offsiteReason}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === off.id}
                    onClick={() => {
                      setRejectError(null);
                      setRejectTarget({
                        kind: 'offsite',
                        id: off.id,
                        label: `Pengecualian offsite ${off.userName}`,
                      });
                    }}
                  >
                    Tolak
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyId === off.id}
                    onClick={() => performDecision('offsite', off.id, 'APPROVE')}
                  >
                    Setujui
                  </Button>
                </div>
              </div>
            ))}

            {data.pendingQueues.leaves.map((lv) => (
              <div
                key={lv.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-laut-lembut text-laut inline-flex items-center justify-center shrink-0 mt-0.5">
                    <ClipboardList className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta">
                      {lv.userName} · {LEAVE_TYPE_LABEL[lv.type]} ({lv.days} hari)
                    </p>
                    <p className="text-[13px] text-tinta-lembut tabular-nums">
                      {formatDateShort(lv.startDate)} – {formatDateShort(lv.endDate)}
                    </p>
                    <p className="text-[13px] text-tinta mt-1">{lv.reason}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === lv.id}
                    onClick={() => {
                      setRejectError(null);
                      setRejectTarget({
                        kind: 'leave',
                        id: lv.id,
                        label: `Cuti ${lv.userName}`,
                      });
                    }}
                  >
                    Tolak
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyId === lv.id}
                    onClick={() => performDecision('leave', lv.id, 'APPROVE')}
                  >
                    Setujui
                  </Button>
                </div>
              </div>
            ))}

            {data.pendingQueues.corrections.map((cor) => (
              <div
                key={cor.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-mentari-lembut text-peringatan inline-flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta">
                      {cor.userName} · Koreksi Absensi
                    </p>
                    <p className="text-[13px] text-tinta-lembut tabular-nums">
                      {formatDateShort(cor.date)} · Diminta {cor.requestedCheckIn || '—'}–
                      {cor.requestedCheckOut || '—'} (semula {cor.originalCheckIn || '—'}–
                      {cor.originalCheckOut || '—'})
                    </p>
                    <p className="text-[13px] text-tinta mt-1">{cor.reason}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === cor.id}
                    onClick={() => {
                      setRejectError(null);
                      setRejectTarget({
                        kind: 'correction',
                        id: cor.id,
                        label: `Koreksi ${cor.userName}`,
                      });
                    }}
                  >
                    Tolak
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyId === cor.id}
                    onClick={() => performDecision('correction', cor.id, 'APPROVE')}
                  >
                    Setujui
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Composition Today & 7-Day Trend (Weighted Asymmetric Split) */}
      <div className="grid lg:grid-cols-[0.85fr_1.35fr] gap-6">
        <Card padding="lg" className="space-y-5">
          <div>
            <h2 className="text-[18px] font-bold text-tinta">Komposisi Hari Ini</h2>
            <p className="text-[13px] text-tinta-lembut tabular-nums">
              Total {data.counts.totalEmployees} karyawan aktif dalam cakupan
            </p>
          </div>

          {/* Stacked proportional bar */}
          <div className="h-4 rounded-[8px] overflow-hidden flex bg-kanvas">
            {compSegments.map((seg) =>
              seg.value > 0 ? (
                <div
                  key={seg.label}
                  title={`${seg.label}: ${seg.value}`}
                  style={{
                    width: `${(seg.value / totalToday) * 100}%`,
                    backgroundColor: seg.color,
                  }}
                />
              ) : null
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {compSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[14px] text-tinta-lembut">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.label}
                </span>
                <span className="text-[16px] font-bold text-tinta tabular-nums">{seg.value}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-bold text-tinta">Tren 7 Hari Terakhir</h2>
              <p className="text-[13px] text-tinta-lembut">Hadir, terlambat, dan cuti harian</p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 text-[12px] text-tinta-lembut flex-wrap mb-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: '#0B4F4A' }} /> Hadir
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: '#FFC247' }} /> Terlambat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: '#FF7A45' }} /> Cuti
              </span>
            </div>
            <div className="h-[200px] w-full flex items-center gap-1.5">
              {data.trend7Days.map((day) => {
                const max = Math.max(
                  ...data.trend7Days.map((d) => d.present + d.late + d.onLeave),
                  1
                );
                const total = day.present + day.late + day.onLeave;
                const pct = Math.max(Math.round((total / max) * 100), 2);
                const presentPct = total > 0 ? (day.present / total) * pct : 0;
                const latePct = total > 0 ? (day.late / total) * pct : 0;
                return (
                  <div key={day.date} className="flex-1 flex flex-col justify-end items-center gap-1 h-full min-w-0">
                    <div
                      className="w-full max-w-[34px] rounded-t-[5px] overflow-hidden flex flex-col-reverse"
                      style={{ height: `${pct}%`, backgroundColor: '#D9E6E2' }}
                      title={`${day.label}: Hadir ${day.present} · Terlambat ${day.late} · Cuti ${day.onLeave}`}
                    >
                      {total > 0 && (
                        <>
                          <div style={{ height: `${presentPct}%`, backgroundColor: '#0B4F4A' }} />
                          <div style={{ height: `${latePct}%`, backgroundColor: '#FFC247' }} />
                        </>
                      )}
                    </div>
                    <span className="text-[11px] text-tinta-lembut truncate w-full text-center">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

      {/* Manager Team Board (by status) */}
      {isManager && data.teamBoard && (
        <Card padding="lg" className="space-y-4">
          <h2 className="text-[18px] font-bold text-tinta">Papan Kehadiran Tim</h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                key: 'PRESENT',
                title: 'Hadir',
                rows: data.teamBoard.filter((t) => t.status === 'PRESENT'),
              },
              {
                key: 'LATE',
                title: 'Terlambat',
                rows: data.teamBoard.filter((t) => t.status === 'LATE'),
              },
              {
                key: 'NOT_CHECKED_IN',
                title: 'Belum Absen',
                rows: data.teamBoard.filter((t) => t.status === 'NOT_CHECKED_IN'),
              },
              {
                key: 'OTHER',
                title: 'Offsite / Cuti / Alpa',
                rows: data.teamBoard.filter(
                  (t) =>
                    t.status === 'OFFSITE_EXCEPTION' ||
                    t.status === 'ON_LEAVE' ||
                    t.status === 'ABSENT' ||
                    t.status === 'PENDING_REVIEW'
                ),
              },
            ].map((col) => (
              <div key={col.key} className="bg-kanvas/70 border border-garis rounded-[14px] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-bold text-tinta">{col.title}</h3>
                  <span className="text-[12px] font-semibold text-tinta-lembut tabular-nums">
                    {col.rows.length}
                  </span>
                </div>
                {col.rows.length === 0 ? (
                  <p className="text-[12px] text-tinta-lembut py-3 text-center">Kosong</p>
                ) : (
                  <div className="space-y-2">
                    {col.rows.map((item) => (
                      <div
                        key={item.user.id}
                        className="bg-permukaan border border-garis rounded-[10px] p-2.5 flex items-center gap-2.5"
                      >
                        <Avatar name={item.user.name} size="sm" tone="soft" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-tinta truncate">
                            {item.user.name}
                          </p>
                          <p className="text-[11px] text-tinta-lembut tabular-nums">
                            {item.attendance?.checkInAt
                              ? `Masuk ${formatTime(item.attendance.checkInAt)}`
                              : item.user.jobTitle}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Department Summary & Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card padding="none">
          <div className="px-5 py-4 border-b border-garis">
            <h2 className="text-[18px] font-bold text-tinta">Ringkasan Departemen</h2>
          </div>
          {data.departmentSummary.length === 0 ? (
            <EmptyState
              title="Belum ada data departemen"
              description="Tambahkan departemen dan tetapkan karyawan untuk melihat ringkasan harian."
            />
          ) : (
            <div className="divide-y divide-garis">
              {data.departmentSummary.map((dept) => {
                const attended = dept.present + dept.late;
                const pct = dept.total > 0 ? Math.round((attended / dept.total) * 100) : 0;
                return (
                  <div key={dept.departmentId} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-tinta">
                        {dept.departmentName}
                      </span>
                      <span className="text-[13px] text-tinta-lembut tabular-nums">
                        {attended}/{dept.total} hadir ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-kanvas overflow-hidden">
                      <div
                        className="h-full bg-laut rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card padding="none">
          <div className="px-5 py-4 border-b border-garis flex items-center justify-between">
            <h2 className="text-[18px] font-bold text-tinta">Aktivitas Terbaru</h2>
            {!isManager && (
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-[13px] font-semibold text-laut hover:underline cursor-pointer"
              >
                Lihat log audit
              </button>
            )}
          </div>
          {data.recentActivities.length === 0 ? (
            <EmptyState
              title="Belum ada aktivitas"
              description="Catatan perubahan dan persetujuan akan tampil di sini."
            />
          ) : (
            <div className="divide-y divide-garis">
              {data.recentActivities.map((log) => (
                <div key={log.id} className="px-5 py-3.5 flex items-start gap-3">
                  <Avatar name={log.actorName} size="sm" tone="soft" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] text-tinta leading-snug">{log.summary}</p>
                    <p className="text-[12px] text-tinta-lembut mt-0.5 tabular-nums">
                      {log.actorName} · {formatDateShort(log.createdAt)} {formatTime(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Reject Reason Modal (Mandatory reason) */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak pengajuan"
        subtitle={rejectTarget?.label}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={Boolean(rejectTarget && busyId === rejectTarget.id)}
              onClick={handleConfirmReject}
              icon={<XCircle className="w-4 h-4" />}
            >
              Tolak pengajuan
            </Button>
          </>
        }
      >
        <Field
          label="Alasan penolakan"
          htmlFor="reject-reason"
          required
          error={rejectError || undefined}
          hint="Alasan ini akan terlihat oleh karyawan."
        >
          <Textarea
            id="reject-reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Tuliskan alasan penolakan..."
          />
        </Field>
      </Modal>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';
import type { AttendanceRecord } from '../../types';
import { apiFetch } from '../../lib/api';
import { formatDateLong, formatTime } from '../../lib/format';
import {
  AttendanceStatusBadge,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  PageHeader,
  RiskFlagBadge,
  Skeleton,
} from '../Primitives';

export const MyHistoryPage: React.FC = () => {
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AttendanceRecord | null>(null);

  const monthKey = `${monthCursor.getFullYear()}-${String(monthCursor.getMonth() + 1).padStart(
    2,
    '0'
  )}`;
  const monthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(monthCursor);

  const loadMonth = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ records: AttendanceRecord[] }>(`/api/attendance/mine?month=${monthKey}`)
      .then((res) => setRecords(res.records))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMonth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey]);

  const byDate = useMemo(() => {
    const m = new Map<string, AttendanceRecord>();
    records.forEach((r) => m.set(r.date, r));
    return m;
  }, [records]);

  const summary = useMemo(
    () => ({
      present: records.filter((r) => r.status === 'PRESENT').length,
      late: records.filter((r) => r.status === 'LATE').length,
      leave: records.filter((r) => r.status === 'ON_LEAVE').length,
      absent: records.filter((r) => r.status === 'ABSENT').length,
    }),
    [records]
  );

  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
    const offset = firstDay === 0 ? 6 : firstDay - 1; // Mon start
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr?: string }> = [];
    for (let i = 0; i < offset; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      });
    }
    return cells;
  }, [monthCursor]);

  const statusColorClass = (status: AttendanceRecord['status']) => {
    switch (status) {
      case 'PRESENT':
        return 'bg-sukses-lembut text-sukses border-sukses/30';
      case 'LATE':
        return 'bg-peringatan-lembut text-peringatan border-peringatan/30';
      case 'ON_LEAVE':
        return 'bg-laut-lembut text-laut border-laut/25';
      case 'ABSENT':
        return 'bg-bahaya-lembut text-bahaya border-bahaya/30';
      default:
        return 'bg-sapa-lembut text-[#B84314] border-sapa/35';
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Riwayat Kehadiran"
        subtitle="Pantau kalender bulanan dan bukti absensi Anda."
        action={
          <div className="flex items-center gap-1 bg-permukaan border border-garis rounded-[12px] p-1">
            <button
              type="button"
              onClick={() =>
                setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
              }
              aria-label="Bulan sebelumnya"
              className="p-2 rounded-[8px] hover:bg-kanvas cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-[14px] font-semibold text-tinta min-w-[136px] text-center">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() =>
                setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
              }
              aria-label="Bulan berikutnya"
              className="p-2 rounded-[8px] hover:bg-kanvas cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {/* Month summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Hadir', value: summary.present, cls: 'text-sukses' },
          { label: 'Terlambat', value: summary.late, cls: 'text-peringatan' },
          { label: 'Cuti', value: summary.leave, cls: 'text-laut' },
          { label: 'Alpa', value: summary.absent, cls: 'text-bahaya' },
        ].map((item) => (
          <Card key={item.label} padding="sm">
            <p className="text-[13px] text-tinta-lembut">{item.label}</p>
            <p className={`text-[28px] font-bold tabular-nums mt-0.5 ${item.cls}`}>{item.value}</p>
          </Card>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-[340px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadMonth} />
      ) : (
        <>
          {/* Monthly calendar */}
          <Card>
            <div className="grid grid-cols-7 gap-1.5 text-center text-[12px] font-semibold text-tinta-lembut mb-2">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.dateStr) {
                  return <div key={`empty-${idx}`} className="min-h-[54px]" />;
                }
                const rec = byDate.get(cell.dateStr);
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    disabled={!rec}
                    onClick={() => rec && setSelected(rec)}
                    className={`min-h-[54px] sm:min-h-[68px] p-1.5 rounded-[10px] border text-left flex flex-col justify-between transition-colors ${
                      rec
                        ? `${statusColorClass(rec.status)} cursor-pointer hover:opacity-90`
                        : 'border-garis/60 bg-kanvas/40 text-tinta-lembut cursor-default'
                    }`}
                  >
                    <span className="text-[13px] font-bold tabular-nums">{cell.day}</span>
                    {rec && (
                      <span className="text-[10px] font-semibold truncate tabular-nums">
                        {formatTime(rec.checkInAt)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* List view */}
          <Card padding="none">
            <div className="px-5 py-4 border-b border-garis">
              <h2 className="text-[16px] font-bold text-tinta">Daftar catatan bulan ini</h2>
            </div>
            {records.length === 0 ? (
              <EmptyState
                title="Belum ada catatan"
                description={`Tidak ada data absensi pada ${monthLabel}.`}
              />
            ) : (
              <div className="divide-y divide-garis">
                {records.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setSelected(rec)}
                    className="w-full px-5 py-3.5 text-left hover:bg-kanvas/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <p className="text-[15px] font-semibold text-tinta">
                        {formatDateLong(rec.date)}
                      </p>
                      <p className="text-[13px] text-tinta-lembut tabular-nums">
                        Masuk {formatTime(rec.checkInAt)} · Pulang {formatTime(rec.checkOutAt)} ·{' '}
                        {rec.officeName || '-'}
                      </p>
                    </div>
                    <AttendanceStatusBadge status={rec.status} />
                  </button>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Detail Kehadiran"
        subtitle={selected ? formatDateLong(selected.date) : ''}
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <AttendanceStatusBadge status={selected.status} />
              {selected.riskFlags.map((f) => (
                <RiskFlagBadge key={f} flag={f} />
              ))}
            </div>

            <dl className="divide-y divide-garis text-[14px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Kantor</dt>
                <dd className="font-semibold text-tinta">{selected.officeName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Shift</dt>
                <dd className="font-semibold text-tinta">{selected.shiftName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jam masuk</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {formatTime(selected.checkInAt)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jam pulang</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {formatTime(selected.checkOutAt)}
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
                  <dt className="text-tinta-lembut">Alasan offsite</dt>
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

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Foto masuk', url: selected.checkInPhotoUrl },
                { label: 'Foto pulang', url: selected.checkOutPhotoUrl },
              ].map((p) => (
                <div key={p.label} className="space-y-1.5">
                  <p className="text-[12px] font-semibold text-tinta-lembut">{p.label}</p>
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
          </div>
        )}
      </Drawer>
    </div>
  );
};

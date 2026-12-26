import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { AttendanceRecord } from '../../types';
import { apiFetch } from '../../lib/api';
import {
  exportAttendanceCSV,
  exportAttendanceXLSX,
  formatDateShort,
  formatTime,
  todayISO,
} from '../../lib/format';
import {
  AttendanceStatusBadge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterChip,
  Input,
  PageHeader,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export const ReportsPage: React.FC = () => {
  const toast = useToast();
  const [preset, setPreset] = useState<'7d' | '14d' | '30d' | 'custom'>('7d');
  const [startDate, setStartDate] = useState(daysAgoISO(6));
  const [endDate, setEndDate] = useState(todayISO());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (p: '7d' | '14d' | '30d') => {
    setPreset(p);
    const days = p === '7d' ? 6 : p === '14d' ? 13 : 29;
    setStartDate(daysAgoISO(days));
    setEndDate(todayISO());
  };

  const load = () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    // Ekspor & ringkasan memakai seluruh data (tanpa batas/paginasi).
    params.set('all', '1');
    apiFetch<{ records: AttendanceRecord[] }>(`/api/admin/attendance?${params.toString()}`)
      .then((res) => setRecords(res.records))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  const chartData = useMemo(() => {
    const counts = {
      Hadir: records.filter((r) => r.status === 'PRESENT').length,
      Terlambat: records.filter((r) => r.status === 'LATE').length,
      Offsite: records.filter((r) => r.status === 'OFFSITE_EXCEPTION').length,
      Cuti: records.filter((r) => r.status === 'ON_LEAVE').length,
      Alpa: records.filter((r) => r.status === 'ABSENT').length,
    };
    return Object.entries(counts).map(([name, jumlah]) => ({ name, jumlah }));
  }, [records]);

  const chartColors = [
    { name: 'Hadir', fill: '#0B4F4A' },
    { name: 'Terlambat', fill: '#FFC247' },
    { name: 'Offsite', fill: '#FF7A45' },
    { name: 'Cuti', fill: '#51645F' },
    { name: 'Alpa', fill: '#DC2626' },
  ];

  const rangeLabel = `${startDate}-sd-${endDate}`;

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Laporan & Ekspor"
        subtitle="Pilih rentang tanggal, tinjau ringkasan visual, lalu unduh laporan CSV atau XLSX."
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={records.length === 0}
              onClick={() => {
                exportAttendanceCSV(records, rangeLabel);
                toast.success('Laporan CSV berhasil diunduh');
              }}
              icon={<Download className="w-4 h-4" />}
            >
              Ekspor CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={records.length === 0}
              onClick={() => {
                exportAttendanceXLSX(records, rangeLabel);
                toast.success('Laporan XLSX berhasil diunduh');
              }}
              icon={<FileSpreadsheet className="w-4 h-4" />}
            >
              Ekspor XLSX
            </Button>
          </>
        }
      />

      {/* Quick range selector */}
      <Card padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <FilterChip active={preset === '7d'} onClick={() => applyPreset('7d')}>
            7 hari terakhir
          </FilterChip>
          <FilterChip active={preset === '14d'} onClick={() => applyPreset('14d')}>
            14 hari terakhir
          </FilterChip>
          <FilterChip active={preset === '30d'} onClick={() => applyPreset('30d')}>
            30 hari terakhir
          </FilterChip>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset('custom');
              setStartDate(e.target.value);
            }}
            aria-label="Tanggal mulai"
            className="w-auto min-w-[148px]"
          />
          <span className="text-tinta-lembut text-[13px]">s.d.</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset('custom');
              setEndDate(e.target.value);
            }}
            aria-label="Tanggal akhir"
            className="w-auto min-w-[148px]"
          />
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-[340px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : records.length === 0 ? (
        <Card>
          <EmptyState
            title="Tidak ada data dalam rentang ini"
            description="Pilih rentang tanggal lain untuk menampilkan pratinjau laporan."
          />
        </Card>
      ) : (
        <>
          <Card padding="lg" className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[18px] font-bold text-tinta">Ringkasan status</h2>
              <span className="text-[13px] text-tinta-lembut tabular-nums">
                {records.length} baris data
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 mb-3">
              <p className="text-[13px] text-tinta-lembut">
                Jumlah catatan per status dalam rentang yang dipilih.
              </p>
              <div className="flex items-center gap-3 text-[13px] text-tinta-lembut flex-wrap">
                {chartColors.map((c) => (
                  <span key={c.name} className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: c.fill }} />
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
            <div className="h-[220px] w-full">
              <div className="flex items-stretch gap-2 h-full">
                {chartData.map((item) => {
                  const max = Math.max(...chartData.map((d) => d.jumlah), 1);
                  const pct = Math.round((item.jumlah / max) * 100);
                  return (
                    <div key={item.name} className="flex-1 flex flex-col justify-end items-center gap-1.5 min-w-0">
                      <span className="text-[12px] font-bold text-tinta tabular-nums">
                        {item.jumlah}
                      </span>
                      <div
                        className="w-full max-w-[46px] rounded-t-[6px]"
                        style={{
                          height: `max(${pct}%, 4px)`,
                          backgroundColor: chartColors.find((c) => c.name === item.name)?.fill || '#0B4F4A',
                        }}
                        title={`${item.name}: ${item.jumlah}`}
                      />
                      <span className="text-[12px] text-tinta-lembut text-center truncate w-full">
                        {item.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          <Card padding="none" className="overflow-hidden">
            <div className="px-5 py-4 border-b border-garis">
              <h2 className="text-[16px] font-bold text-tinta">Pratinjau tabel</h2>
            </div>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-kanvas border-b border-garis text-[12px] font-bold text-tinta-lembut">
                  <tr>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Departemen</th>
                    <th className="py-3 px-4">Masuk</th>
                    <th className="py-3 px-4">Pulang</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-garis text-[14px]">
                  {records.slice(0, 80).map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
                        {formatDateShort(r.date)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-tinta">{r.userName}</td>
                      <td className="py-2.5 px-4 text-tinta-lembut">{r.departmentName || '—'}</td>
                      <td className="py-2.5 px-4 tabular-nums">{formatTime(r.checkInAt)}</td>
                      <td className="py-2.5 px-4 tabular-nums">{formatTime(r.checkOutAt)}</td>
                      <td className="py-2.5 px-4">
                        <AttendanceStatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Building2, CalendarDays, Clock } from 'lucide-react';
import type { OfficeLocation, Shift, ShiftOverride } from '../../types';
import { apiFetch } from '../../lib/api';
import { DAY_SHORT_ID, formatDateLong } from '../../lib/format';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../Primitives';

interface ScheduleData {
  primaryShift: Shift | null;
  office: OfficeLocation | null;
  overrides: Array<ShiftOverride & { shiftName: string; startTime: string; endTime: string }>;
}

export const MySchedulePage: React.FC = () => {
  const [data, setData] = useState<ScheduleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<ScheduleData>('/api/schedule/mine')
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Skeleton className="h-[320px] w-full rounded-[16px]" />;
  if (error || !data) {
    return <ErrorState message={error || 'Jadwal belum dapat dimuat.'} onRetry={load} />;
  }

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Jadwal Kerja"
        subtitle="Shift utama mingguan dan riwayat penggantian jadwal Anda."
      />

      {/* Primary shift week panel */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-tinta">
              {data.primaryShift?.name || 'Belum ada shift utama'}
            </h2>
            <p className="text-[14px] text-tinta-lembut flex items-center gap-2 mt-1">
              <Building2 className="w-4 h-4 text-laut" />
              {data.office?.name || 'Belum ada penugasan kantor'}
            </p>
          </div>
          {data.primaryShift && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-laut-lembut text-laut font-bold text-[15px] tabular-nums">
              <Clock className="w-4 h-4" />
              {data.primaryShift.startTime} – {data.primaryShift.endTime}
            </div>
          )}
        </div>

        {data.primaryShift ? (
          <>
            <div className="grid grid-cols-7 gap-2">
              {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                const works = data.primaryShift!.workDays.includes(dayNum);
                return (
                  <div
                    key={dayNum}
                    className={`rounded-[12px] border p-3 text-center ${
                      works
                        ? 'bg-permukaan border-laut/30 text-tinta'
                        : 'bg-kanvas/60 border-garis text-tinta-lembut'
                    }`}
                  >
                    <p className="text-[13px] font-bold">{DAY_SHORT_ID[dayNum]}</p>
                    <p className="text-[11px] mt-1 tabular-nums">
                      {works ? `${data.primaryShift!.startTime}` : 'Libur'}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-[13px] text-tinta-lembut tabular-nums">
              Masa toleransi keterlambatan:{' '}
              <strong className="text-tinta">{data.primaryShift.graceMinutes} menit</strong>
            </p>
          </>
        ) : (
          <EmptyState
            title="Shift belum ditetapkan"
            description="Hubungi Admin HR agar jadwal shift utama dapat ditambahkan ke akun Anda."
          />
        )}
      </Card>

      {/* Overrides timeline */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-garis">
          <h2 className="text-[18px] font-bold text-tinta">Penggantian jadwal</h2>
        </div>
        {data.overrides.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="w-6 h-6" />}
            title="Tidak ada penggantian jadwal"
            description="Jadwal kerja Anda saat ini mengikuti shift utama mingguan."
          />
        ) : (
          <div className="divide-y divide-garis">
            {data.overrides.map((ovr) => (
              <div key={ovr.id} className="px-5 py-4 flex items-start gap-4">
                <div className="w-3 h-3 rounded-full bg-sapa mt-2 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold text-tinta">
                    {formatDateLong(ovr.date)}
                  </p>
                  <p className="text-[14px] text-laut font-medium tabular-nums mt-0.5">
                    {ovr.shiftName} ({ovr.startTime}–{ovr.endTime})
                  </p>
                  {ovr.note && (
                    <p className="text-[13px] text-tinta-lembut mt-1">{ovr.note}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

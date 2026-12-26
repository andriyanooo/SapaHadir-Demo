import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  FilePenLine,
  Sun,
} from 'lucide-react';
import type { AttendanceRecord, OfficeLocation, Shift } from '../../types';
import type { PageId } from '../../config/navigation';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import {
  formatDateLong,
  formatDateShort,
  formatTime,
  getGreetingByHour,
} from '../../lib/format';
import {
  AttendanceStatusBadge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from '../Primitives';

interface EmployeeHomePageProps {
  onNavigate: (page: PageId) => void;
}

interface TodayPayload {
  date: string;
  office: OfficeLocation | null;
  shift: Shift | null;
  record: AttendanceRecord | null;
  recent: AttendanceRecord[];
}

export const EmployeeHomePage: React.FC<EmployeeHomePageProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<TodayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadData = () => {
    setLoading(true);
    setError(null);
    apiFetch<TodayPayload>('/api/attendance/today')
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(now)
  );
  const minute = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      minute: '2-digit',
      hour12: false,
    }).format(now)
  );
  const second = now.getSeconds();
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');

  const greeting = getGreetingByHour(hour);
  const firstName = user?.name.split(' ')[0] || 'Rekan';

  // Sun arc progress between shift start and shift end
  let arcProgress = 0.5;
  if (data?.shift) {
    const [sh, sm] = data.shift.startTime.split(':').map(Number);
    const [eh, em] = data.shift.endTime.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    const curMins = hour * 60 + minute;
    if (endMins > startMins) {
      arcProgress = Math.max(0, Math.min(1, (curMins - startMins) / (endMins - startMins)));
    }
  }
  const arcAngle = Math.PI * (1 - arcProgress); // PI (left) -> 0 (right)
  const sunX = 160 + Math.cos(arcAngle) * 116;
  const sunY = 128 - Math.sin(arcAngle) * 86;

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[260px] w-full rounded-[24px]" />
        <Skeleton className="h-[220px] w-full rounded-[16px]" />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Data beranda tidak tersedia.'} onRetry={loadData} />;
  }

  const checkedIn = Boolean(data.record?.checkInAt);
  const checkedOut = Boolean(data.record?.checkOutAt);

  return (
    <div className="space-y-6 animate-surface-in">
      {/* Greeting & Live Clock Hero Panel */}
      <section className="rounded-[24px] bg-laut text-white p-6 sm:p-8 shadow-[var(--shadow-kartu)] grid lg:grid-cols-[1.2fr_0.9fr] gap-8 items-center">
        <div className="space-y-5">
          <div>
            <p className="text-[15px] text-white/80 font-medium">
              {greeting}, {firstName}.
            </p>
            <div
              aria-label={`Jam saat ini ${hh}:${mm}:${ss}`}
              className="mt-2 text-[44px] sm:text-[56px] font-extrabold leading-none tracking-tight tabular-nums"
            >
              {hh}:{mm}
              <span className="text-white/55 text-[28px] sm:text-[34px] font-bold ml-1">
                {ss}
              </span>
            </div>
            <p className="text-[14px] text-white/75 mt-2">{formatDateLong(now)}</p>
          </div>

          {/* Today shift & office metadata */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-white/85 pt-2 border-t border-white/15">
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-mentari shrink-0" />
              {data.shift ? (
                <span className="tabular-nums">
                  {data.shift.name} · {data.shift.startTime}–{data.shift.endTime}
                </span>
              ) : (
                <span>Belum ada shift aktif</span>
              )}
            </span>
            <span className="inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-mentari shrink-0" />
              <span>{data.office?.name || 'Belum ada kantor aktif'}</span>
            </span>
          </div>

          {/* Primary Absen action */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!checkedOut ? (
              <Button
                variant="sapa"
                size="lg"
                onClick={() => onNavigate('attendance')}
                icon={<ArrowRight className="w-5 h-5" />}
                className="min-w-[200px]"
              >
                {checkedIn ? 'Absen Keluar' : 'Absen Masuk Sekarang'}
              </Button>
            ) : (
              <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-[12px] bg-white/12 text-white font-semibold text-[15px]">
                Absensi hari ini sudah lengkap ({formatTime(data.record?.checkInAt)}–
                {formatTime(data.record?.checkOutAt)})
              </div>
            )}
            <Button
              variant="ghost"
              size="lg"
              onClick={() => onNavigate('my-history')}
              className="text-white hover:text-white hover:bg-white/12"
            >
              Lihat Riwayat
            </Button>
          </div>
        </div>

        {/* Sun arc progress from shift start to shift end */}
        <div className="flex flex-col items-center justify-center bg-laut-dalam/70 border border-white/10 rounded-[20px] p-5">
          <svg
            viewBox="0 0 320 165"
            className="w-full max-w-[300px] h-auto"
            aria-label="Busur waktu shift kerja hari ini"
          >
            {/* Dashed horizon line */}
            <line
              x1="28"
              y1="128"
              x2="292"
              y2="128"
              stroke="#FFFFFF"
              strokeOpacity="0.2"
              strokeDasharray="4 4"
            />
            {/* Full shift arc track */}
            <path
              d="M 44 128 A 116 86 0 0 1 276 128"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.18"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Active sun arc up to current time */}
            <path
              d={`M 44 128 A 116 86 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
              fill="none"
              stroke="#FFC247"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Sun marker */}
            <circle cx={sunX} cy={sunY} r="12" fill="#FF7A45" fillOpacity="0.3" />
            <circle cx={sunX} cy={sunY} r="7" fill="#FFC247" stroke="#083B37" strokeWidth="2" />
            {/* Labels */}
            <text
              x="44"
              y="150"
              textAnchor="middle"
              fill="#FFFFFF"
              fillOpacity="0.85"
              fontSize="13"
              fontWeight="600"
              className="tabular-nums"
            >
              {data.shift?.startTime || '08:00'}
            </text>
            <text
              x="276"
              y="150"
              textAnchor="middle"
              fill="#FFFFFF"
              fillOpacity="0.85"
              fontSize="13"
              fontWeight="600"
              className="tabular-nums"
            >
              {data.shift?.endTime || '17:00'}
            </text>
          </svg>
          <div className="mt-1 flex items-center gap-2 text-[13px] text-white/80">
            <Sun className="w-4 h-4 text-mentari" />
            {data.record ? (
              <span className="tabular-nums">
                Masuk {formatTime(data.record.checkInAt)}
                {data.record.checkOutAt ? ` · Pulang ${formatTime(data.record.checkOutAt)}` : ' · Belum pulang'}
              </span>
            ) : (
              <span>Belum tercatat masuk hari ini</span>
            )}
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <div className="grid sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('my-schedule')}
          className="text-left bg-permukaan border border-garis rounded-[16px] p-4 shadow-[var(--shadow-kartu)] hover:border-laut/40 transition-colors flex items-center gap-3.5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-[10px] bg-laut-lembut text-laut inline-flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-tinta">Jadwal Saya</p>
            <p className="text-[13px] text-tinta-lembut truncate">
              {data.shift ? `${data.shift.startTime}–${data.shift.endTime}` : 'Lihat shift'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('my-leaves')}
          className="text-left bg-permukaan border border-garis rounded-[16px] p-4 shadow-[var(--shadow-kartu)] hover:border-laut/40 transition-colors flex items-center gap-3.5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-[10px] bg-mentari-lembut text-peringatan inline-flex items-center justify-center shrink-0">
            <Sun className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-tinta">Ajukan Cuti</p>
            <p className="text-[13px] text-tinta-lembut truncate">Tahunan, sakit, atau pribadi</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('my-corrections')}
          className="text-left bg-permukaan border border-garis rounded-[16px] p-4 shadow-[var(--shadow-kartu)] hover:border-laut/40 transition-colors flex items-center gap-3.5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-[10px] bg-sapa-lembut text-[#B84314] inline-flex items-center justify-center shrink-0">
            <FilePenLine className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-tinta">Koreksi Jam</p>
            <p className="text-[13px] text-tinta-lembut truncate">Perbaiki catatan yang kurang tepat</p>
          </div>
        </button>
      </div>

      {/* Recent attendance */}
      <Card padding="none">
        <div className="px-5 py-4 border-b border-garis flex items-center justify-between gap-4">
          <h2 className="text-[18px] font-bold text-tinta">Absensi Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('my-history')}
            className="text-[13px] font-semibold text-laut hover:underline cursor-pointer"
          >
            Semua riwayat
          </button>
        </div>

        {data.recent.length === 0 ? (
          <EmptyState
            title="Belum ada catatan absensi"
            description="Riwayat masuk dan keluar Anda akan muncul di sini setelah melakukan absensi pertama."
          />
        ) : (
          <div className="divide-y divide-garis">
            {data.recent.map((row) => (
              <div
                key={row.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-tinta">
                    {formatDateShort(row.date)}
                  </p>
                  <p className="text-[13px] text-tinta-lembut truncate">
                    {row.officeName || 'Kantor'} ·{' '}
                    <span className="tabular-nums">
                      Masuk {formatTime(row.checkInAt)} / Pulang {formatTime(row.checkOutAt)}
                    </span>
                  </p>
                </div>
                <div className="shrink-0">
                  <AttendanceStatusBadge status={row.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type {
  AttendanceRecord,
  OfficeLocation,
  OrganizationSettings,
  Shift,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiFetch } from '../../lib/api';
import { formatTime } from '../../lib/format';
import {
  AttendanceStatusBadge,
  Button,
  Card,
  ErrorState,
  Field,
  PageHeader,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

const GeofenceMap = lazy(() => import('../maps/GeofenceMap'));

interface TodayData {
  date: string;
  office: OfficeLocation | null;
  shift: Shift | null;
  record: AttendanceRecord | null;
  settings: OrganizationSettings;
  privacyConsentAt: string | null;
}

function calcDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const AttendancePage: React.FC = () => {
  const { isOnline, refreshSession } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TodayData | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [consentLoading, setConsentLoading] = useState(false);

  // Location state
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);

  // Offsite exception state
  const [offsiteReason, setOffsiteReason] = useState('');
  const [useOffsite, setUseOffsite] = useState(false);

  // Camera selfie state
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  // Submission & success state
  const [submitting, setSubmitting] = useState(false);
  const [completedRecord, setCompletedRecord] = useState<AttendanceRecord | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  };

  const loadToday = () => {
    setLoading(true);
    setError(null);
    apiFetch<TodayData>('/api/attendance/today')
      .then((res) => setData(res))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadToday();
    return () => stopCamera();
  }, []);

  const requestLocation = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Peramban Anda tidak mendukung fitur lokasi GPS.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Izin lokasi ditolak. Buka ikon gembok/setelan di bilah alamat browser, ubah izin Lokasi menjadi Izinkan, lalu muat ulang posisi.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('Sinyal lokasi tidak tersedia. Pastikan GPS perangkat dalam keadaan aktif.');
        } else {
          setGpsError('Permintaan lokasi melewati batas waktu. Silakan coba lagi di ruang terbuka.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const startCamera = async () => {
    setCamError(null);
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Peramban Anda tidak mendukung akses kamera langsung.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCamActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 30);
    } catch (err) {
      const name = (err as Error).name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCamError(
          'Izin kamera ditolak. Buka ikon gembok/setelan di bilah alamat browser, izinkan akses Kamera untuk situs ini, lalu tekan Aktifkan Kamera.'
        );
      } else {
        setCamError('Kamera tidak ditemukan atau sedang dipakai aplikasi lain.');
      }
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setPhotoDataUrl(dataUrl);
    stopCamera();
  };

  const handleGiveConsent = async () => {
    setConsentLoading(true);
    try {
      await apiFetch('/api/me/privacy-consent', { method: 'POST' });
      toast.success('Persetujuan privasi disimpan');
      await refreshSession();
      loadToday();
    } catch (err) {
      toast.error('Gagal menyimpan persetujuan', (err as Error).message);
    } finally {
      setConsentLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!data || !coords || !isOnline) return;
    const isCheckOut = Boolean(data.record?.checkInAt && !data.record?.checkOutAt);

    if (!isCheckOut && !insideRadius && data.settings.allowOffsiteException && useOffsite) {
      if (offsiteReason.trim().length < 8) {
        toast.error('Alasan offsite minimal 8 karakter');
        return;
      }
    }
    if (data.settings.requireSelfie && !photoDataUrl) {
      toast.error('Ambil foto swafoto terlebih dahulu');
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isCheckOut ? '/api/attendance/check-out' : '/api/attendance/check-in';
      const body = isCheckOut
        ? {
            latitude: coords.lat,
            longitude: coords.lng,
            accuracy: coords.accuracy,
            photoDataUrl,
          }
        : {
            latitude: coords.lat,
            longitude: coords.lng,
            accuracy: coords.accuracy,
            photoDataUrl,
            isOffsiteRequest: !insideRadius && useOffsite,
            offsiteReason: !insideRadius && useOffsite ? offsiteReason.trim() : '',
          };

      const res = await apiFetch<{ record: AttendanceRecord }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setCompletedRecord(res.record);
      stopCamera();
      toast.success(isCheckOut ? 'Absen keluar tercatat' : 'Absen masuk tercatat');
      loadToday();
    } catch (err) {
      const msg = (err as Error).message;
      if (err instanceof ApiError && err.payload?.needsOffsite) {
        setUseOffsite(true);
        setStep(1);
      }
      toast.error('Absensi belum berhasil', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[420px] w-full rounded-[16px]" />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Gagal memuat halaman absensi.'} onRetry={loadToday} />;
  }

  // Success confirmation screen with single-drawn checkmark
  if (completedRecord) {
    const isOut = Boolean(completedRecord.checkOutAt);
    return (
      <Card padding="lg" className="max-w-lg mx-auto text-center animate-surface-in">
        <div className="w-20 h-20 rounded-full bg-sukses-lembut mx-auto flex items-center justify-center mb-5">
          <svg viewBox="0 0 52 52" className="w-12 h-12" aria-hidden="true">
            <path
              d="M14 27L22.5 35.5L39 17.5"
              fill="none"
              stroke="#15803D"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-check-draw"
            />
          </svg>
        </div>
        <h1 className="text-[24px] font-bold text-tinta">
          {isOut ? 'Absen keluar berhasil' : 'Absen masuk berhasil'}
        </h1>
        <p className="text-[15px] text-tinta-lembut mt-1.5">
          Tercatat pukul{' '}
          <strong className="text-tinta tabular-nums">
            {formatTime(isOut ? completedRecord.checkOutAt : completedRecord.checkInAt)}
          </strong>
        </p>
        <div className="mt-4 flex justify-center">
          <AttendanceStatusBadge status={completedRecord.status} />
        </div>
        <p className="text-[13px] text-tinta-lembut mt-4 tabular-nums">
          {completedRecord.officeName} · Jarak{' '}
          {isOut ? completedRecord.checkOutDistance ?? '-' : completedRecord.checkInDistance ?? '-'} m
        </p>
        <Button
          variant="primary"
          size="lg"
          className="mt-7 w-full"
          onClick={() => {
            setCompletedRecord(null);
            setStep(1);
            setPhotoDataUrl(null);
            setCoords(null);
          }}
        >
          Selesai
        </Button>
      </Card>
    );
  }

  // Already checked in & checked out today
  if (data.record?.checkInAt && data.record?.checkOutAt) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Absensi Hari Ini"
          subtitle="Anda sudah menyelesaikan absen masuk dan absen keluar hari ini."
        />
        <Card padding="lg" className="max-w-xl">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[14px] bg-sukses-lembut text-sukses flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-[18px] font-bold text-tinta">Kehadiran lengkap</h2>
                <AttendanceStatusBadge status={data.record.status} />
              </div>
              <p className="text-[15px] text-tinta-lembut tabular-nums">
                Masuk <strong className="text-tinta">{formatTime(data.record.checkInAt)}</strong> ·
                Pulang <strong className="text-tinta">{formatTime(data.record.checkOutAt)}</strong>
              </p>
              <p className="text-[13px] text-tinta-lembut">
                Lokasi: {data.office?.name || '-'} · Shift: {data.shift?.name || '-'}
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // Missing office or shift assignment
  if (!data.office || !data.shift) {
    return (
      <div className="space-y-6">
        <PageHeader title="Absensi" />
        <Card padding="lg" className="max-w-xl">
          <div className="flex items-start gap-3.5 text-peringatan">
            <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[18px] font-bold text-tinta">Penugasan belum lengkap</h2>
              <p className="text-[14px] text-tinta-lembut mt-1">
                Akun Anda harus memiliki lokasi kantor aktif dan shift kerja aktif sebelum melakukan absensi. Hubungi Admin HR untuk melengkapi penugasan.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // Privacy consent gate
  if (data.settings.requirePrivacyConsent && !data.privacyConsentAt) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Persetujuan Privasi"
          subtitle="Diperlukan satu kali sebelum mencatat absensi."
        />
        <Card padding="lg" className="max-w-xl space-y-4">
          <div className="w-12 h-12 rounded-[14px] bg-laut-lembut text-laut flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="text-[18px] font-bold text-tinta">
            Penggunaan lokasi dan foto swafoto
          </h2>
          <p className="text-[15px] text-tinta-lembut leading-relaxed">
            Untuk memverifikasi kehadiran Anda, SapaHadir mengambil koordinat lokasi saat Anda menekan tombol absen serta foto swafoto langsung dari kamera. Data foto disimpan secara privat dan dihapus sesuai kebijakan retensi organisasi ({data.settings.photoRetentionDays} hari).
          </p>
          <Button
            variant="primary"
            size="lg"
            loading={consentLoading}
            onClick={handleGiveConsent}
          >
            Saya setuju dan lanjutkan
          </Button>
        </Card>
      </div>
    );
  }

  const isCheckOut = Boolean(data.record?.checkInAt && !data.record?.checkOutAt);
  const distanceMeters = coords
    ? calcDistanceMeters(coords.lat, coords.lng, data.office.latitude, data.office.longitude)
    : null;
  const insideRadius = distanceMeters !== null && distanceMeters <= data.office.radiusMeters;
  const accuracyGood =
    coords !== null && coords.accuracy <= Math.min(data.office.maxAccuracyMeters, data.settings.maxGpsAccuracyMeters);

  const canProceedLocation =
    coords !== null &&
    (isCheckOut ||
      insideRadius ||
      (data.settings.allowOffsiteException && useOffsite && offsiteReason.trim().length >= 8));

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title={isCheckOut ? 'Absen Keluar' : 'Absen Masuk'}
        subtitle={`${data.office.name} · Shift ${data.shift.name} (${data.shift.startTime}–${data.shift.endTime})`}
      />

      {!isOnline && (
        <div
          role="alert"
          className="p-4 rounded-[14px] bg-peringatan-lembut border border-peringatan/30 flex items-center gap-3 text-[14px] text-peringatan font-medium"
        >
          <WifiOff className="w-5 h-5 shrink-0" />
          Anda sedang luring. Sambungkan kembali ke internet untuk mengirim absensi.
        </div>
      )}

      {/* 3-Step Stepper */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { num: 1 as const, label: 'Lokasi', icon: MapPin },
          { num: 2 as const, label: 'Swafoto', icon: Camera },
          { num: 3 as const, label: 'Kirim', icon: CheckCircle2 },
        ].map((s) => {
          const Icon = s.icon;
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) setStep(s.num);
              }}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-3.5 py-3 rounded-[14px] border text-[14px] font-semibold min-h-[48px] transition-colors ${
                active
                  ? 'bg-laut text-white border-laut'
                  : done
                  ? 'bg-sukses-lembut text-sukses border-sukses/25 cursor-pointer'
                  : 'bg-permukaan text-tinta-lembut border-garis cursor-default'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {s.num}. {s.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Step 1: Location */}
      {step === 1 && (
        <Card className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-bold text-tinta">Periksa lokasi kantor</h2>
              <p className="text-[14px] text-tinta-lembut">
                Radius absensi {data.office.name} adalah{' '}
                <strong className="text-tinta tabular-nums">{data.office.radiusMeters} m</strong>.
              </p>
            </div>
            <Button
              variant="secondary"
              loading={gpsLoading}
              onClick={requestLocation}
              icon={<LocateFixed className="w-4 h-4" />}
            >
              {coords ? 'Perbarui Lokasi' : 'Ambil Lokasi GPS'}
            </Button>
          </div>

          <Suspense fallback={<Skeleton className="h-[300px] w-full rounded-[14px]" />}>
            <GeofenceMap
              offices={[
                {
                  id: data.office.id,
                  name: data.office.name,
                  latitude: data.office.latitude,
                  longitude: data.office.longitude,
                  radiusMeters: data.office.radiusMeters,
                  isSelected: true,
                },
              ]}
              userPosition={coords}
              heightClass="h-[290px]"
            />
          </Suspense>

          {gpsError && (
            <div
              role="alert"
              className="p-3.5 rounded-[12px] bg-bahaya-lembut border border-bahaya/25 text-[14px] text-bahaya"
            >
              {gpsError}
            </div>
          )}

          {coords && distanceMeters !== null && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div
                className={`p-4 rounded-[12px] border ${
                  insideRadius
                    ? 'bg-sukses-lembut/70 border-sukses/25'
                    : 'bg-peringatan-lembut/80 border-peringatan/25'
                }`}
              >
                <p className="text-[12px] font-medium text-tinta-lembut">Jarak dari kantor</p>
                <p className="text-[22px] font-bold text-tinta tabular-nums mt-0.5">
                  {distanceMeters} m
                </p>
                <p className="text-[13px] font-semibold mt-0.5">
                  {insideRadius ? (
                    <span className="text-sukses">Di dalam radius kantor</span>
                  ) : (
                    <span className="text-peringatan">Di luar radius ({data.office.radiusMeters} m)</span>
                  )}
                </p>
              </div>
              <div className="p-4 rounded-[12px] border border-garis bg-kanvas/60">
                <p className="text-[12px] font-medium text-tinta-lembut">Akurasi GPS</p>
                <p className="text-[22px] font-bold text-tinta tabular-nums mt-0.5">
                  ±{coords.accuracy} m
                </p>
                <p className="text-[13px] mt-0.5 text-tinta-lembut">
                  {accuracyGood ? 'Sinyal GPS baik' : 'Akurasi GPS rendah — hasil tetap akan ditandai'}
                </p>
              </div>
            </div>
          )}

          {/* Offsite exception panel only shown when relevant (outside radius & check-in) */}
          {!isCheckOut && coords && !insideRadius && (
            <div className="p-4 rounded-[14px] border border-sapa/40 bg-sapa-lembut/60 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#B84314] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-[15px] font-bold text-tinta">
                    Anda berada di luar radius kantor
                  </h3>
                  <p className="text-[13px] text-tinta-lembut mt-0.5">
                    {data.settings.allowOffsiteException
                      ? 'Jika Anda sedang bertugas di luar kantor, ajukan pengecualian offsite dengan alasan yang jelas.'
                      : 'Kebijakan organisasi saat ini tidak mengizinkan pengecualian offsite.'}
                  </p>
                </div>
              </div>
              {data.settings.allowOffsiteException && (
                <>
                  <label className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-tinta cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={useOffsite}
                      onChange={(e) => setUseOffsite(e.target.checked)}
                      className="w-4 h-4 accent-laut"
                    />
                    Ajukan pengecualian offsite untuk absensi ini
                  </label>
                  {useOffsite && (
                    <Field
                      label="Alasan tugas di luar kantor"
                      htmlFor="offsite-reason"
                      required
                      hint="Minimal 8 karakter. Akan ditinjau oleh Manajer atau Admin HR."
                    >
                      <Textarea
                        id="offsite-reason"
                        value={offsiteReason}
                        onChange={(e) => setOffsiteReason(e.target.value)}
                        placeholder="Contoh: Kunjungan pemeliharaan perangkat di lokasi mitra..."
                      />
                    </Field>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-garis">
            <Button
              variant="primary"
              size="lg"
              disabled={!canProceedLocation}
              onClick={() => {
                setStep(2);
                if (!photoDataUrl) startCamera();
              }}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Lanjut ke Swafoto
            </Button>
          </div>
        </Card>
      )}

      {/* Step 2: Camera Selfie */}
      {step === 2 && (
        <Card className="space-y-5">
          <div>
            <h2 className="text-[18px] font-bold text-tinta">Ambil swafoto langsung</h2>
            <p className="text-[14px] text-tinta-lembut">
              Posisikan wajah Anda di dalam bingkai oval dan pastikan pencahayaan cukup.
            </p>
          </div>

          <div className="relative w-full max-w-[460px] mx-auto aspect-[4/3] rounded-[18px] overflow-hidden bg-laut-dalam flex items-center justify-center border border-garis">
            {photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt="Pratinjau swafoto absensi"
                className="w-full h-full object-cover"
              />
            ) : camActive ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                {/* Face guide frame */}
                <svg
                  viewBox="0 0 400 300"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="200"
                    cy="145"
                    rx="76"
                    ry="98"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    strokeDasharray="8 6"
                  />
                </svg>
              </>
            ) : (
              <div className="text-center px-6 text-white/80 space-y-3">
                <Camera className="w-10 h-10 mx-auto text-mentari" />
                <p className="text-[14px]">Kamera belum aktif.</p>
                <Button variant="sapa" onClick={startCamera}>
                  Aktifkan Kamera
                </Button>
              </div>
            )}
          </div>

          {camError && (
            <div
              role="alert"
              className="p-3.5 rounded-[12px] bg-bahaya-lembut border border-bahaya/25 text-[14px] text-bahaya"
            >
              {camError}
            </div>
          )}

          <div className="flex items-center justify-center gap-3 flex-wrap">
            {!photoDataUrl && camActive && (
              <Button variant="sapa" size="lg" onClick={capturePhoto} icon={<Camera className="w-5 h-5" />}>
                Ambil Foto
              </Button>
            )}
            {photoDataUrl && (
              <Button
                variant="secondary"
                onClick={() => {
                  setPhotoDataUrl(null);
                  startCamera();
                }}
                icon={<RefreshCw className="w-4 h-4" />}
              >
                Foto Ulang
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-garis">
            <Button
              variant="secondary"
              onClick={() => {
                stopCamera();
                setStep(1);
              }}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={data.settings.requireSelfie && !photoDataUrl}
              onClick={() => {
                stopCamera();
                setStep(3);
              }}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Lanjut ke Konfirmasi
            </Button>
          </div>
        </Card>
      )}

      {/* Step 3: Review & Submit */}
      {step === 3 && (
        <Card className="space-y-5">
          <div>
            <h2 className="text-[18px] font-bold text-tinta">Konfirmasi absensi</h2>
            <p className="text-[14px] text-tinta-lembut">
              Periksa kembali data sebelum mengirim catatan kehadiran.
            </p>
          </div>

          <div className="grid md:grid-cols-[200px_1fr] gap-5 items-start">
            <div className="aspect-[4/3] rounded-[14px] overflow-hidden bg-kanvas border border-garis flex items-center justify-center">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="Bukti swafoto"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[13px] text-tinta-lembut">Tanpa foto</span>
              )}
            </div>

            <dl className="divide-y divide-garis text-[14px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jenis absensi</dt>
                <dd className="font-semibold text-tinta">
                  {isCheckOut ? 'Absen Keluar' : 'Absen Masuk'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Kantor</dt>
                <dd className="font-semibold text-tinta text-right">{data.office.name}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-tinta-lembut">Jarak / akurasi</dt>
                <dd className="font-semibold text-tinta tabular-nums">
                  {distanceMeters ?? '-'} m / ±{coords?.accuracy ?? '-'} m
                </dd>
              </div>
              {!isCheckOut && !insideRadius && useOffsite && (
                <div className="py-2.5 space-y-1">
                  <dt className="text-peringatan font-semibold">Alasan pengecualian offsite</dt>
                  <dd className="text-tinta">{offsiteReason}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-garis">
            <Button
              variant="secondary"
              onClick={() => setStep(2)}
              disabled={submitting}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali
            </Button>
            <Button
              variant="sapa"
              size="lg"
              loading={submitting}
              disabled={!isOnline}
              onClick={handleSubmit}
              icon={<CheckCircle2 className="w-5 h-5" />}
            >
              {isCheckOut ? 'Kirim Absen Keluar' : 'Kirim Absen Masuk'}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};

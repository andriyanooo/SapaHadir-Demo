import React, { useEffect, useState } from 'react';
import { FilePenLine, Send } from 'lucide-react';
import type { CorrectionRequest } from '../../types';
import { apiFetch } from '../../lib/api';
import { formatDateShort, todayISO } from '../../lib/format';
import {
  ApprovalStatusBadge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Textarea,
} from '../Primitives';
import { useToast } from '../Toaster';

export const MyCorrectionsPage: React.FC = () => {
  const toast = useToast();
  const [items, setItems] = useState<CorrectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [date, setDate] = useState(todayISO());
  const [requestedCheckIn, setRequestedCheckIn] = useState('08:00');
  const [requestedCheckOut, setRequestedCheckOut] = useState('17:00');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ corrections: CorrectionRequest[] }>('/api/corrections/mine')
      .then((res) => setItems(res.corrections))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!requestedCheckIn && !requestedCheckOut) {
      setFormError('Isi minimal salah satu jam masuk atau jam keluar.');
      return;
    }
    if (reason.trim().length < 6) {
      setFormError('Alasan koreksi minimal 6 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/corrections', {
        method: 'POST',
        body: JSON.stringify({
          date,
          requestedCheckIn: requestedCheckIn || null,
          requestedCheckOut: requestedCheckOut || null,
          reason: reason.trim(),
        }),
      });
      toast.success('Pengajuan koreksi dikirim');
      setReason('');
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Koreksi Absensi"
        subtitle="Ajukan penyesuaian jam masuk atau pulang bila terjadi kendala pencatatan."
      />

      <div className="grid lg:grid-cols-[0.95fr_1.15fr] gap-6 items-start">
        <Card padding="lg">
          <h2 className="text-[18px] font-bold text-tinta mb-4">Form koreksi jam</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                {formError}
              </p>
            )}

            <Field label="Tanggal absensi" htmlFor="cor-date" required>
              <Input
                id="cor-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Jam masuk diminta" htmlFor="cor-in">
                <Input
                  id="cor-in"
                  type="time"
                  value={requestedCheckIn}
                  onChange={(e) => setRequestedCheckIn(e.target.value)}
                  className="tabular-nums"
                />
              </Field>
              <Field label="Jam pulang diminta" htmlFor="cor-out">
                <Input
                  id="cor-out"
                  type="time"
                  value={requestedCheckOut}
                  onChange={(e) => setRequestedCheckOut(e.target.value)}
                  className="tabular-nums"
                />
              </Field>
            </div>

            <Field label="Alasan koreksi" htmlFor="cor-reason" required>
              <Textarea
                id="cor-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Jelaskan secara singkat alasan penyesuaian jam..."
              />
            </Field>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              icon={<Send className="w-4 h-4" />}
              className="w-full"
            >
              Kirim Koreksi
            </Button>
          </form>
        </Card>

        <Card padding="none">
          <div className="px-5 py-4 border-b border-garis">
            <h2 className="text-[18px] font-bold text-tinta">Daftar pengajuan</h2>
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
          ) : items.length === 0 ? (
            <EmptyState
              icon={<FilePenLine className="w-6 h-6" />}
              title="Belum ada pengajuan koreksi"
              description="Pengajuan perbaikan jam absensi Anda akan muncul di sini."
            />
          ) : (
            <div className="divide-y divide-garis">
              {items.map((item) => (
                <div key={item.id} className="px-5 py-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[15px] font-bold text-tinta">
                        {formatDateShort(item.date)}
                      </p>
                      <p className="text-[13px] text-tinta-lembut tabular-nums">
                        Diminta: {item.requestedCheckIn || '—'} – {item.requestedCheckOut || '—'}
                      </p>
                    </div>
                    <ApprovalStatusBadge status={item.status} />
                  </div>
                  <p className="text-[14px] text-tinta">{item.reason}</p>
                  {item.reviewNote && (
                    <p className="text-[13px] text-tinta-lembut bg-kanvas px-3 py-2 rounded-[8px]">
                      Catatan peninjau ({item.reviewerName || 'Peninjau'}): {item.reviewNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

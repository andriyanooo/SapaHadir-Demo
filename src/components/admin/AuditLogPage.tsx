import React, { useEffect, useMemo, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import type { AuditLog } from '../../types';
import { apiFetch } from '../../lib/api';
import { formatDateLong, formatTime } from '../../lib/format';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../Primitives';

export const AuditLogPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    const params = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    apiFetch<{ logs: AuditLog[] }>(`/api/admin/audit${params}`)
      .then((res) => setLogs(res.logs))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, AuditLog[]>();
    for (const log of logs) {
      const dateKey = log.createdAt.slice(0, 10);
      const arr = map.get(dateKey) || [];
      arr.push(log);
      map.set(dateKey, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [logs]);

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Log Audit"
        subtitle="Jejak perubahan data, persetujuan, dan pengaturan sistem."
      />

      <Card padding="sm">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-tinta-lembut absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Cari pelaku, jenis aksi, atau ringkasan..."
              className="pl-10"
            />
          </div>
          <Button variant="primary" onClick={load}>
            Cari
          </Button>
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-[300px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ScrollText className="w-6 h-6" />}
            title="Tidak ada catatan audit"
            description="Coba ubah kata kunci pencarian untuk melihat log aktivitas lain."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dateKey, items]) => (
            <section key={dateKey} className="space-y-2">
              <h2 className="text-[14px] font-bold text-tinta-lembut px-1">
                {formatDateLong(dateKey)}
              </h2>
              <Card padding="none">
                <div className="divide-y divide-garis">
                  {items.map((log) => (
                    <div key={log.id} className="px-5 py-4 flex items-start gap-3.5">
                      <Avatar name={log.actorName} size="sm" tone="soft" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] text-tinta leading-snug">{log.summary}</p>
                        <p className="text-[12px] text-tinta-lembut mt-1 tabular-nums">
                          {log.actorName} · {formatTime(log.createdAt)} · {log.action}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

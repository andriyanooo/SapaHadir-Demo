import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Building2, Plus, Save } from 'lucide-react';
import type { OfficeLocation } from '../../types';
import { apiFetch } from '../../lib/api';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

const GeofenceMap = lazy(() => import('../maps/GeofenceMap'));

interface OfficesGeofencePageProps {
  mode: 'offices' | 'geofence';
}

export const OfficesGeofencePage: React.FC<OfficesGeofencePageProps> = ({ mode }) => {
  const toast = useToast();
  const [offices, setOffices] = useState<OfficeLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    address: '',
    latitude: -1.6410166,
    longitude: 103.5790353,
    radiusMeters: 1000,
    maxAccuracyMeters: 80,
    isActive: true,
  });

  const load = () => {
    setLoading(true);
    setError(null);
    apiFetch<{ offices: OfficeLocation[] }>('/api/offices')
      .then((res) => {
        setOffices(res.offices);
        if (!selectedId && res.offices.length > 0 && !isCreating) {
          const first = res.offices[0];
          setSelectedId(first.id);
          setForm({
            code: first.code,
            name: first.name,
            address: first.address,
            latitude: first.latitude,
            longitude: first.longitude,
            radiusMeters: first.radiusMeters,
            maxAccuracyMeters: first.maxAccuracyMeters,
            isActive: first.isActive,
          });
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectOffice = (office: OfficeLocation) => {
    setIsCreating(false);
    setSelectedId(office.id);
    setFormError(null);
    setForm({
      code: office.code,
      name: office.name,
      address: office.address,
      latitude: office.latitude,
      longitude: office.longitude,
      radiusMeters: office.radiusMeters,
      maxAccuracyMeters: office.maxAccuracyMeters,
      isActive: office.isActive,
    });
  };

  const startCreate = () => {
    setIsCreating(true);
    setSelectedId(null);
    setFormError(null);
    setForm({
      code: '',
      name: '',
      address: '',
      latitude: -1.6410166,
      longitude: 103.5790353,
      radiusMeters: 1000,
      maxAccuracyMeters: 80,
      isActive: true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.code.trim().length < 2 || form.name.trim().length < 2) {
      setFormError('Kode dan nama kantor minimal 2 karakter.');
      return;
    }
    if (form.address.trim().length < 4) {
      setFormError('Alamat kantor minimal 4 karakter.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        radiusMeters: Number(form.radiusMeters),
        maxAccuracyMeters: Number(form.maxAccuracyMeters),
      };
      if (isCreating) {
        const res = await apiFetch<{ office: OfficeLocation }>('/api/admin/offices', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Lokasi kantor ditambahkan');
        setIsCreating(false);
        setSelectedId(res.office.id);
      } else if (selectedId) {
        await apiFetch(`/api/admin/offices/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success(
          mode === 'geofence' ? 'Parameter geofence disimpan' : 'Lokasi kantor diperbarui'
        );
      }
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Live preview markers: selected office reflects form values immediately!
  const mapOffices = offices.map((o) =>
    !isCreating && o.id === selectedId
      ? {
          id: o.id,
          name: form.name || o.name,
          latitude: Number(form.latitude) || o.latitude,
          longitude: Number(form.longitude) || o.longitude,
          radiusMeters: Number(form.radiusMeters) || o.radiusMeters,
          isSelected: true,
        }
      : {
          id: o.id,
          name: o.name,
          latitude: o.latitude,
          longitude: o.longitude,
          radiusMeters: o.radiusMeters,
          isSelected: false,
        }
  );
  if (isCreating) {
    mapOffices.push({
      id: '__new__',
      name: form.name || 'Kantor Baru',
      latitude: Number(form.latitude) || -6.2088,
      longitude: Number(form.longitude) || 106.8229,
      radiusMeters: Number(form.radiusMeters) || 150,
      isSelected: true,
    });
  }

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Lokasi Kantor & Geofence"
        subtitle="Kelola titik lokasi kantor sekaligus radius dan batas akurasi geofence dalam satu tampilan."
        action={
          <Button variant="primary" onClick={startCreate} icon={<Plus className="w-4 h-4" />}>
            Tambah Kantor
          </Button>
        }
      />

      {loading ? (
        <Skeleton className="h-[460px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : offices.length === 0 && !isCreating ? (
        <Card>
          <EmptyState
            icon={<Building2 className="w-6 h-6" />}
            title="Belum ada lokasi kantor"
            description="Tambahkan kantor pertama agar karyawan dapat melakukan absensi berbasis lokasi."
            action={
              <Button variant="primary" onClick={startCreate}>
                Tambah kantor pertama
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid lg:grid-cols-[1.3fr_0.9fr] gap-6 items-start">
          {/* Wide Interactive Map + Office List */}
          <div className="space-y-4">
            <Card padding="sm">
              <Suspense fallback={<Skeleton className="h-[380px] rounded-[14px]" />}>
                <GeofenceMap
                  offices={mapOffices}
                  heightClass="h-[380px]"
                  onSelectOffice={(id) => {
                    const found = offices.find((o) => o.id === id);
                    if (found) selectOffice(found);
                  }}
                  onMapClick={(lat, lng) =>
                    setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))
                  }
                />
              </Suspense>
              <p className="text-[12px] text-tinta-lembut mt-2 px-1">
                Klik pada peta untuk memindahkan titik pusat kantor yang sedang dipilih.
              </p>
            </Card>

            <div className="grid sm:grid-cols-2 gap-3">
              {offices.map((o) => {
                const active = !isCreating && o.id === selectedId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => selectOffice(o)}
                    className={`text-left p-4 rounded-[14px] border transition-colors cursor-pointer ${
                      active
                        ? 'bg-permukaan border-sapa shadow-[var(--shadow-kartu)]'
                        : 'bg-permukaan border-garis hover:border-laut/40'
                    }`}
                  >
                    <p className="text-[15px] font-bold text-tinta">{o.name}</p>
                    <p className="text-[12px] text-tinta-lembut mt-0.5 truncate">{o.address}</p>
                    <p className="text-[12px] font-semibold text-laut mt-2 tabular-nums">
                      Radius {o.radiusMeters} m · Akurasi maks {o.maxAccuracyMeters} m
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Form Panel */}
          <Card padding="lg">
            <h2 className="text-[18px] font-bold text-tinta mb-4">
              {isCreating ? 'Kantor baru' : 'Parameter wilayah kantor'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              {formError && (
                <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-[120px_1fr] gap-3">
                <Field label="Kode" htmlFor="off-code" required>
                  <Input
                    id="off-code"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="JKT-01"
                  />
                </Field>
                <Field label="Nama kantor" htmlFor="off-name" required>
                  <Input
                    id="off-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Kantor Pusat"
                  />
                </Field>
              </div>

              <Field label="Alamat" htmlFor="off-addr" required>
                <Input
                  id="off-addr"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Lintang" htmlFor="off-lat" required>
                  <Input
                    id="off-lat"
                    type="number"
                    step="0.000001"
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: parseFloat(e.target.value) || 0 })
                    }
                    className="tabular-nums"
                  />
                </Field>
                <Field label="Bujur" htmlFor="off-lng" required>
                  <Input
                    id="off-lng"
                    type="number"
                    step="0.000001"
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: parseFloat(e.target.value) || 0 })
                    }
                    className="tabular-nums"
                  />
                </Field>
              </div>

              <Field
                label={`Radius absensi (${form.radiusMeters} meter)`}
                htmlFor="off-radius"
                required
              >
                <input
                  id="off-radius"
                  type="range"
                  min={20}
                  max={1000}
                  step={10}
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: Number(e.target.value) })}
                  className="w-full accent-sapa"
                />
                <Input
                  type="number"
                  min={20}
                  max={5000}
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: Number(e.target.value) })}
                  className="tabular-nums mt-2"
                />
              </Field>

              <Field label="Batas akurasi GPS (meter)" htmlFor="off-acc" required>
                <Input
                  id="off-acc"
                  type="number"
                  min={10}
                  max={1000}
                  value={form.maxAccuracyMeters}
                  onChange={(e) =>
                    setForm({ ...form, maxAccuracyMeters: Number(e.target.value) })
                  }
                  className="tabular-nums"
                />
              </Field>

              <label className="inline-flex items-center gap-2 text-[14px] font-medium text-tinta cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4 accent-laut"
                />
                Lokasi kantor aktif
              </label>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={saving}
                icon={<Save className="w-4 h-4" />}
                className="w-full"
              >
                {isCreating ? 'Tambahkan kantor' : 'Simpan perubahan'}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};

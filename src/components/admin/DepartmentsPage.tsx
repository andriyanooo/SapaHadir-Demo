import React, { useEffect, useState } from 'react';
import { Network, Pencil, Plus, Users } from 'lucide-react';
import type { Department, PublicUser } from '../../types';
import { apiFetch } from '../../lib/api';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

interface DeptItem extends Department {
  managerName?: string | null;
  memberCount?: number;
}

export const DepartmentsPage: React.FC = () => {
  const toast = useToast();
  const [departments, setDepartments] = useState<DeptItem[]>([]);
  const [employees, setEmployees] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<DeptItem | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [managerId, setManagerId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [deptRes, empRes] = await Promise.all([
        apiFetch<{ departments: DeptItem[] }>('/api/departments'),
        apiFetch<{ employees: PublicUser[] }>('/api/admin/employees'),
      ]);
      setDepartments(deptRes.departments);
      setEmployees(empRes.employees);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setManagerId('');
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (dept: DeptItem) => {
    setEditing(dept);
    setCode(dept.code);
    setName(dept.name);
    setManagerId(dept.managerId || '');
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (code.trim().length < 2 || name.trim().length < 2) {
      setFormError('Kode dan nama departemen minimal 2 karakter.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/admin/departments/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            code: code.trim(),
            name: name.trim(),
            managerId: managerId || null,
          }),
        });
        toast.success('Departemen diperbarui');
      } else {
        await apiFetch('/api/admin/departments', {
          method: 'POST',
          body: JSON.stringify({
            code: code.trim(),
            name: name.trim(),
            managerId: managerId || null,
          }),
        });
        toast.success('Departemen ditambahkan');
      }
      setDrawerOpen(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Departemen"
        subtitle="Struktur departemen beserta manajer dan jumlah anggota aktif."
        action={
          <Button variant="primary" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            Tambah Departemen
          </Button>
        }
      />

      {loading ? (
        <Skeleton className="h-[260px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : departments.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Network className="w-6 h-6" />}
            title="Belum ada departemen"
            description="Tambahkan departemen untuk mengelompokkan karyawan dan ringkasan kehadiran."
          />
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((dept) => (
            <Card key={dept.id} padding="lg" className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="w-10 h-10 rounded-[12px] bg-laut-lembut text-laut flex items-center justify-center shrink-0">
                    <Network className="w-5 h-5" />
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(dept)}
                    icon={<Pencil className="w-3.5 h-3.5" />}
                  >
                    Ubah
                  </Button>
                </div>
                <h2 className="text-[18px] font-bold text-tinta mt-3">{dept.name}</h2>
                <p className="text-[13px] text-tinta-lembut mt-0.5">
                  Kode {dept.code} · Pimpinan: {dept.managerName || 'Belum ditetapkan'}
                </p>
              </div>
              <div className="pt-3 border-t border-garis flex items-center gap-2 text-[14px] text-tinta font-semibold tabular-nums">
                <Users className="w-4 h-4 text-laut" />
                {dept.memberCount ?? 0} anggota aktif
              </div>
            </Card>
          ))}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Ubah ${editing.name}` : 'Tambah Departemen'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              Simpan
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
              {formError}
            </p>
          )}
          <Field label="Kode departemen" htmlFor="dept-code" required>
            <Input
              id="dept-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Contoh: OPS"
            />
          </Field>
          <Field label="Nama departemen" htmlFor="dept-name" required>
            <Input
              id="dept-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Operasional"
            />
          </Field>
          <Field label="Manajer departemen" htmlFor="dept-mgr">
            <Select
              id="dept-mgr"
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
            >
              <option value="">— Belum ditetapkan —</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </Field>
        </form>
      </Drawer>
    </div>
  );
};

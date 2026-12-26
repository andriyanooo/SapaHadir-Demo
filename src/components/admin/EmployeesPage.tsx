import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Users } from 'lucide-react';
import type {
  Department,
  OfficeLocation,
  PublicUser,
  Shift,
  UserRole,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { ROLE_LABEL } from '../../lib/format';
import {
  Avatar,
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  FilterChip,
  Input,
  PageHeader,
  Select,
  Skeleton,
} from '../Primitives';
import { useToast } from '../Toaster';

interface EmployeeForm {
  employeeCode: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  jobTitle: string;
  departmentId: string;
  managerId: string;
  officeId: string;
  shiftId: string;
  phone: string;
  isActive: boolean;
}

const emptyForm: EmployeeForm = {
  employeeCode: '',
  name: '',
  email: '',
  password: '',
  role: 'EMPLOYEE',
  jobTitle: '',
  departmentId: '',
  managerId: '',
  officeId: '',
  shiftId: '',
  phone: '',
  isActive: true,
};

export const EmployeesPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = user?.role === 'SUPER_ADMIN' || user?.role === 'HR_ADMIN';
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [employees, setEmployees] = useState<PublicUser[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [offices, setOffices] = useState<OfficeLocation[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [empRes, deptRes, offRes, shiftRes] = await Promise.all([
        apiFetch<{ employees: PublicUser[] }>('/api/admin/employees'),
        apiFetch<{ departments: Department[] }>('/api/departments'),
        apiFetch<{ offices: OfficeLocation[] }>('/api/offices'),
        apiFetch<{ shifts: Shift[] }>('/api/shifts'),
      ]);
      setEmployees(empRes.employees);
      setDepartments(deptRes.departments);
      setOffices(offRes.offices);
      setShifts(shiftRes.shifts);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (roleFilter !== 'ALL' && e.role !== roleFilter) return false;
      if (!q) return true;
      return `${e.name} ${e.employeeCode} ${e.email} ${e.departmentName || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [employees, search, roleFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      officeId: offices[0]?.id || '',
      shiftId: shifts[0]?.id || '',
      departmentId: departments[0]?.id || '',
    });
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (emp: PublicUser) => {
    setEditing(emp);
    setForm({
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: emp.email,
      password: '',
      role: emp.role,
      jobTitle: emp.jobTitle,
      departmentId: emp.departmentId || '',
      managerId: emp.managerId || '',
      officeId: emp.officeId || '',
      shiftId: emp.shiftId || '',
      phone: emp.phone || '',
      isActive: emp.isActive,
    });
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.employeeCode.trim() || !form.name.trim() || !form.email.trim()) {
      setFormError('Kode karyawan, nama, dan email wajib diisi.');
      return;
    }
    if (!editing && form.password.length < 8) {
      setFormError('Kata sandi awal minimal 8 karakter.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        departmentId: form.departmentId || null,
        managerId: form.managerId || null,
        officeId: form.officeId || null,
        shiftId: form.shiftId || null,
      };
      if (editing) {
        await apiFetch(`/api/admin/employees/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Data karyawan diperbarui');
      } else {
        await apiFetch('/api/admin/employees', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Karyawan baru ditambahkan');
      }
      setDrawerOpen(false);
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const potentialManagers = employees.filter((e) => e.id !== editing?.id);

  return (
    <div className="space-y-6 animate-surface-in">
      <PageHeader
        title="Karyawan"
        subtitle={
          canManage
            ? 'Kelola akun, peran, dan penugasan kantor serta shift karyawan.'
            : 'Daftar anggota tim yang berada dalam cakupan Anda.'
        }
        action={
          canManage && (
            <Button variant="primary" onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
              Tambah Karyawan
            </Button>
          )
        }
      />

      <Card padding="sm" className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-tinta-lembut absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, kode karyawan, email, atau departemen..."
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(['ALL', 'EMPLOYEE', 'MANAGER', 'HR_ADMIN', 'SUPER_ADMIN'] as const).map((r) => (
            <FilterChip
              key={r}
              active={roleFilter === r}
              onClick={() => setRoleFilter(r)}
            >
              {r === 'ALL' ? 'Semua peran' : ROLE_LABEL[r]}
            </FilterChip>
          ))}
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-[340px] w-full rounded-[16px]" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="Tidak ada karyawan ditemukan"
            description="Coba ubah filter peran atau kata kunci pencarian."
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-kanvas border-b border-garis text-[12px] font-bold text-tinta-lembut">
                <tr>
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Departemen</th>
                  <th className="py-3 px-4">Kantor & Shift</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Tindakan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-garis text-[14px]">
                {filtered.map((emp) => {
                  const canEditRow =
                    isSuperAdmin || (canManage && emp.role !== 'SUPER_ADMIN' && emp.role !== 'HR_ADMIN');
                  return (
                    <tr key={emp.id} className="hover:bg-kanvas/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={emp.name} size="sm" tone="soft" />
                          <div className="min-w-0">
                            <p className="font-semibold text-tinta truncate">{emp.name}</p>
                            <p className="text-[12px] text-tinta-lembut truncate tabular-nums">
                              {emp.employeeCode} · {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-tinta">{ROLE_LABEL[emp.role]}</td>
                      <td className="py-3 px-4 text-tinta-lembut">{emp.departmentName || '—'}</td>
                      <td className="py-3 px-4">
                        <p className="text-tinta truncate">{emp.officeName || '—'}</p>
                        <p className="text-[12px] text-tinta-lembut truncate">{emp.shiftName || '—'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-[12px] font-semibold px-2.5 py-1 rounded-[7px] ${
                            emp.isActive
                              ? 'bg-sukses-lembut text-sukses'
                              : 'bg-kanvas text-tinta-lembut'
                          }`}
                        >
                          {emp.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          {canEditRow ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(emp)}
                              icon={<Pencil className="w-3.5 h-3.5" />}
                            >
                              Ubah
                            </Button>
                          ) : (
                            <span className="text-[12px] text-tinta-lembut">Terbatas</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-garis">
            {filtered.map((emp) => (
              <div key={emp.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={emp.name} size="md" tone="soft" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-tinta truncate">{emp.name}</p>
                    <p className="text-[12px] text-tinta-lembut truncate">
                      {ROLE_LABEL[emp.role]} · {emp.departmentName || '—'}
                    </p>
                  </div>
                </div>
                {canManage &&
                  (isSuperAdmin || (emp.role !== 'SUPER_ADMIN' && emp.role !== 'HR_ADMIN')) && (
                    <Button variant="secondary" size="sm" onClick={() => openEdit(emp)}>
                      Ubah
                    </Button>
                  )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Create / Edit Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Ubah ${editing.name}` : 'Tambah Karyawan Baru'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              Simpan data
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-6">
          {formError && (
            <p role="alert" className="p-3 rounded-[10px] bg-bahaya-lembut text-[13px] text-bahaya">
              {formError}
            </p>
          )}

          {/* Section: Akun */}
          <div className="space-y-3">
            <h3 className="text-[14px] font-bold text-laut border-b border-garis pb-1.5">Akun</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Kode karyawan" htmlFor="emp-code" required>
                <Input
                  id="emp-code"
                  value={form.employeeCode}
                  onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                  placeholder="SH-008"
                />
              </Field>
              <Field label="Peran" htmlFor="emp-role" required>
                <Select
                  id="emp-role"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                >
                  <option value="EMPLOYEE">Karyawan</option>
                  <option value="MANAGER">Manajer</option>
                  {isSuperAdmin && <option value="HR_ADMIN">Admin HR</option>}
                  {isSuperAdmin && <option value="SUPER_ADMIN">Super Admin</option>}
                </Select>
              </Field>
            </div>
            <Field label="Email kerja" htmlFor="emp-email" required>
              <Input
                id="emp-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field
              label={editing ? 'Kata sandi baru (opsional)' : 'Kata sandi awal'}
              htmlFor="emp-pass"
              required={!editing}
              hint="Minimal 8 karakter."
            >
              <Input
                id="emp-pass"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editing ? 'Kosongkan jika tidak diubah' : 'Minimal 8 karakter'}
              />
            </Field>
          </div>

          {/* Section: Pekerjaan */}
          <div className="space-y-3">
            <h3 className="text-[14px] font-bold text-laut border-b border-garis pb-1.5">
              Pekerjaan
            </h3>
            <Field label="Nama lengkap" htmlFor="emp-name" required>
              <Input
                id="emp-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Jabatan" htmlFor="emp-title" required>
                <Input
                  id="emp-title"
                  value={form.jobTitle}
                  onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                />
              </Field>
              <Field label="Nomor telepon" htmlFor="emp-phone">
                <Input
                  id="emp-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
            </div>
          </div>

          {/* Section: Penugasan */}
          <div className="space-y-3">
            <h3 className="text-[14px] font-bold text-laut border-b border-garis pb-1.5">
              Penugasan
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Departemen" htmlFor="emp-dept">
                <Select
                  id="emp-dept"
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                >
                  <option value="">— Pilih —</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Atasan langsung" htmlFor="emp-mgr">
                <Select
                  id="emp-mgr"
                  value={form.managerId}
                  onChange={(e) => setForm({ ...form, managerId: e.target.value })}
                >
                  <option value="">— Tidak ada —</option>
                  {potentialManagers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Lokasi kantor" htmlFor="emp-office">
                <Select
                  id="emp-office"
                  value={form.officeId}
                  onChange={(e) => setForm({ ...form, officeId: e.target.value })}
                >
                  <option value="">— Pilih —</option>
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Shift utama" htmlFor="emp-shift">
                <Select
                  id="emp-shift"
                  value={form.shiftId}
                  onChange={(e) => setForm({ ...form, shiftId: e.target.value })}
                >
                  <option value="">— Pilih —</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <label className="inline-flex items-center gap-2 text-[14px] font-medium text-tinta pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="w-4 h-4 accent-laut"
              />
              Akun karyawan aktif
            </label>
          </div>
        </form>
      </Drawer>
    </div>
  );
};

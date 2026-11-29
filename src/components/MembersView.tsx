import {useState, type FormEvent} from 'react';
import {CheckCircle2, Clock, Pencil, Plus, Search, Trash2, X, XCircle} from 'lucide-react';
import type {MemberPaymentSummary, MemberStatus} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {formatDateId, formatPeriodId} from '../utils/format.ts';

interface MembersViewProps {
  token: string;
  members: MemberPaymentSummary[];
  currentPeriod: string;
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function MembersView({
  token,
  members,
  currentPeriod,
  loading,
  onRefresh,
}: MembersViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberPaymentSummary | null>(null);
  const [deletingMember, setDeletingMember] = useState<MemberPaymentSummary | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [division, setDivision] = useState('Divisi Kreatif & Desain');
  const [status, setStatus] = useState<MemberStatus>('aktif');
  const [password, setPassword] = useState('casper123');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function openCreateModal() {
    setEditingMember(null);
    setName('');
    setEmail('');
    setPhone('');
    setDivision('Anggota Umum');
    setStatus('aktif');
    setPassword('casper123');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(member: MemberPaymentSummary) {
    setEditingMember(member);
    setName(member.name);
    setEmail(member.email);
    setPhone(member.phone);
    setDivision(member.division);
    setStatus(member.status);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingMember) {
        await apiRequest(`/api/members/${editingMember.id}`, {
          method: 'PUT',
          token,
          body: {name, email, phone, division, status},
        });
      } else {
        await apiRequest('/api/members', {
          method: 'POST',
          token,
          body: {name, email, phone, division, status, password},
        });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data anggota.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingMember) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest(`/api/members/${deletingMember.id}`, {
        method: 'DELETE',
        token,
      });
      setDeletingMember(null);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus anggota.');
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = members.filter((m) => {
    if (statusFilter === 'paid' && !m.hasPaidCurrentMonth) return false;
    if (statusFilter === 'unpaid' && m.hasPaidCurrentMonth) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.division.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, email, atau divisi..."
              className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 pr-3 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Semua ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('paid')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'paid'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sudah Bayar
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('unpaid')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'unpaid'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Belum Bayar
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Anggota</span>
        </button>
      </div>

      {/* Member Table / Cards */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
        {loading && members.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">Memuat daftar anggota...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-400">
            Tidak ada anggota yang sesuai dengan pencarian.
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold text-zinc-400">
                    <th className="px-5 py-3">Nama &amp; Divisi</th>
                    <th className="px-5 py-3">Kontak</th>
                    <th className="px-5 py-3">Status Anggota</th>
                    <th className="px-5 py-3">Kas {formatPeriodId(currentPeriod)}</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {filtered.map((member) => (
                    <tr key={member.id} className="transition-colors hover:bg-zinc-800/40">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-zinc-100">{member.name}</p>
                        <p className="text-xs text-zinc-400">
                          {member.division} · Gabung {formatDateId(member.joinedAt)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-zinc-300">
                        <p>{member.email}</p>
                        <p className="font-mono text-zinc-500">{member.phone}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium">
                        {member.status === 'aktif' ? (
                          <span className="text-zinc-200">Aktif</span>
                        ) : (
                          <span className="text-zinc-500">Nonaktif</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {member.hasPaidCurrentMonth ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Sudah Bayar</span>
                          </span>
                        ) : member.hasPendingCurrentMonth ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                            <Clock className="h-4 w-4" />
                            <span>Menunggu Verifikasi</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                            <XCircle className="h-4 w-4" />
                            <span>Belum Bayar</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                            title="Edit anggota"
                            aria-label="Edit anggota"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormError(null);
                              setDeletingMember(member);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/15 hover:text-red-400"
                            title="Hapus anggota"
                            aria-label="Hapus anggota"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-zinc-800/70 md:hidden">
              {filtered.map((member) => (
                <div key={member.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-100">{member.name}</p>
                      <p className="text-xs text-zinc-400">
                        {member.division} · {member.email}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {member.hasPaidCurrentMonth ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Lunas</span>
                        </span>
                      ) : member.hasPendingCurrentMonth ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          <span>Menunggu</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Belum</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-xs text-zinc-400">
                    <span className="font-mono">{member.phone}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-700 px-2.5 text-xs font-medium text-zinc-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setDeletingMember(member);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-500/40 px-2.5 text-xs font-medium text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add/Edit Member Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="m-name" className="block text-xs font-semibold text-zinc-300">
                  Nama Lengkap
                </label>
                <input
                  id="m-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Reza Mahendra"
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="m-email" className="block text-xs font-semibold text-zinc-300">
                  Email Login
                </label>
                <input
                  id="m-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="reza@casper.id"
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="m-phone" className="block text-xs font-semibold text-zinc-300">
                    No. WhatsApp / HP
                  </label>
                  <input
                    id="m-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="m-status" className="block text-xs font-semibold text-zinc-300">
                    Status
                  </label>
                  <select
                    id="m-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MemberStatus)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="m-division" className="block text-xs font-semibold text-zinc-300">
                  Divisi / Bidang
                </label>
                <input
                  id="m-division"
                  type="text"
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  placeholder="Contoh: Divisi Acara"
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              {!editingMember && (
                <div>
                  <label htmlFor="m-pass" className="block text-xs font-semibold text-zinc-300">
                    Kata Sandi Awal Anggota
                  </label>
                  <input
                    id="m-pass"
                    type="text"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Anggota dapat masuk dengan email dan kata sandi ini (min. 6 karakter).
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[40px] rounded-lg bg-orange-500 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-orange-400 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : editingMember ? 'Simpan' : 'Tambah Anggota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Hapus Anggota?</h3>
            {formError && (
              <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {formError}
              </div>
            )}
            <p className="mt-2 text-sm text-zinc-400">
              Data anggota <strong className="text-zinc-100">{deletingMember.name}</strong> dan akses
              login-nya akan dihapus dari sistem Kas Casper.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingMember(null)}
                className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="min-h-[40px] rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {submitting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

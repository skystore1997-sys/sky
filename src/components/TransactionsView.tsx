import {useEffect, useState, type FormEvent} from 'react';
import {Check, Eye, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload, X} from 'lucide-react';
import type {Member, PublicUser, Transaction, TransactionType} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {exportTransactionsToExcel} from '../utils/exportExcel.ts';
import {fileToCompressedDataUrl, formatDateId, formatRupiah} from '../utils/format.ts';

interface TransactionsViewProps {
  user: PublicUser;
  token: string;
  transactions: Transaction[];
  members: Member[];
  communityName?: string;
  loading: boolean;
  externalCreateTrigger?: number;
  onRefresh: () => Promise<void>;
  onOpenReceipt: (src: string, title: string, subtitle?: string) => void;
}

const INCOME_CATEGORIES = ['Iuran Kas', 'Sponsor & Donasi', 'Saldo Awal', 'Pemasukan Lainnya'];
const EXPENSE_CATEGORIES = [
  'Konsumsi Rapat',
  'Sewa Tempat',
  'Perlengkapan Acara',
  'Transport & Logistik',
  'Operasional Lainnya',
];

export function TransactionsView({
  user,
  token,
  transactions,
  members,
  communityName,
  loading,
  externalCreateTrigger = 0,
  onRefresh,
  onOpenReceipt,
}: TransactionsViewProps) {
  const isAdmin = user.role === 'admin';
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [exportedNotice, setExportedNotice] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  const [txType, setTxType] = useState<TransactionType>('income');
  const [category, setCategory] = useState('Iuran Kas');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [memberId, setMemberId] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAdmin && externalCreateTrigger > 0) {
      openCreateModal();
    }
  }, [externalCreateTrigger, isAdmin]);

  function openCreateModal() {
    if (!isAdmin) return;
    setEditingTx(null);
    setTxType('income');
    setCategory('Iuran Kas');
    setAmount('');
    setDate(new Date().toISOString().slice(0, 10));
    setDescription('');
    setMemberId('');
    setReceiptImage(null);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(trx: Transaction) {
    if (!isAdmin) return;
    setEditingTx(trx);
    setTxType(trx.type);
    setCategory(trx.category);
    setAmount(String(trx.amount));
    setDate(trx.date);
    setDescription(trx.description);
    setMemberId(trx.memberId || '');
    setReceiptImage(trx.receiptImage);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setFormError(null);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setReceiptImage(dataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses gambar nota.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setFormError(null);
    setSubmitting(true);

    try {
      const payload = {
        type: txType,
        category,
        amount: Number(amount),
        date,
        description,
        memberId: memberId || null,
        receiptImage,
      };

      if (editingTx) {
        await apiRequest(`/api/transactions/${editingTx.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
      } else {
        await apiRequest('/api/transactions', {
          method: 'POST',
          token,
          body: payload,
        });
      }

      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!isAdmin || !deletingTx) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/transactions/${deletingTx.id}`, {
        method: 'DELETE',
        token,
      });
      setDeletingTx(null);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    } finally {
      setSubmitting(false);
    }
  }

  const availableMonths = Array.from(new Set(transactions.map((t) => t.date.slice(0, 7)))).sort((a, b) =>
    b.localeCompare(a),
  );

  const filtered = transactions.filter((trx) => {
    if (filterType !== 'all' && trx.type !== filterType) return false;
    if (monthFilter !== 'all' && !trx.date.startsWith(monthFilter)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchDesc = trx.description.toLowerCase().includes(q);
      const matchCat = trx.category.toLowerCase().includes(q);
      const matchMember = (trx.memberName || '').toLowerCase().includes(q);
      if (!matchDesc && !matchCat && !matchMember) return false;
    }
    return true;
  });

  const filteredIncome = filtered
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const filteredExpense = filtered
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);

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
              placeholder="Cari keterangan atau kategori..."
              className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 pr-3 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
            {(['all', 'income', 'expense'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterType === t
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t === 'all' ? 'Semua' : t === 'income' ? 'Pemasukan' : 'Pengeluaran'}
              </button>
            ))}
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter bulan"
            className="h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 focus:border-orange-500 focus:outline-none"
          >
            <option value="all">Semua Bulan</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => {
                const filterLabel =
                  filterType === 'all'
                    ? 'Semua Transaksi'
                    : filterType === 'income'
                      ? 'Pemasukan'
                      : 'Pengeluaran';
                const periodLabel = monthFilter === 'all' ? 'Semua Periode' : monthFilter;
                exportTransactionsToExcel(filtered, {
                  communityName: communityName || 'Kas Casper',
                  periodLabel,
                  filterLabel,
                });
                setExportedNotice(true);
                setTimeout(() => setExportedNotice(false), 2500);
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {exportedNotice ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Excel Diunduh</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Export Excel</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Kas Masuk / Keluar</span>
            </button>
          </div>
        ) : (
          <span className="text-xs font-medium text-zinc-400">
            Mode Baca (Transparansi Kas Komunitas)
          </span>
        )}
      </div>

      {/* Totals Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-3 text-xs">
        <span className="text-zinc-400 tabular-nums">
          Menampilkan <strong className="text-zinc-100">{filtered.length}</strong> transaksi
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          <span className="text-emerald-400">Masuk: +{formatRupiah(filteredIncome)}</span>
          <span className="text-red-400">Keluar: -{formatRupiah(filteredExpense)}</span>
        </div>
      </div>

      {/* Desktop Table & Mobile List */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
        {loading && transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">Memuat data transaksi...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">Tidak ada transaksi ditemukan</p>
            <p className="mt-1 text-xs text-zinc-500">
              Coba ubah filter pencarian atau periode bulan di atas.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold text-zinc-400">
                    <th className="px-5 py-3">Tanggal</th>
                    <th className="px-5 py-3">Kategori</th>
                    <th className="px-5 py-3">Keterangan</th>
                    <th className="px-5 py-3">Bukti / Nota</th>
                    <th className="px-5 py-3 text-right">Nominal</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {filtered.map((trx) => {
                    const isIncome = trx.type === 'income';
                    return (
                      <tr key={trx.id} className="transition-colors hover:bg-zinc-800/40">
                        <td className="px-5 py-3.5 font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                          {formatDateId(trx.date)}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-zinc-300 whitespace-nowrap">
                          {trx.category}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-zinc-100">
                          <p>{trx.description}</p>
                          <p className="mt-0.5 text-xs text-zinc-500">Dicatat oleh {trx.createdBy}</p>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {trx.receiptImage ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenReceipt(
                                  trx.receiptImage!,
                                  trx.category,
                                  `${formatDateId(trx.date)} · ${formatRupiah(trx.amount)}`,
                                )
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Lihat Nota</span>
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-600">Tidak ada</span>
                          )}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-mono text-sm font-semibold whitespace-nowrap tabular-nums ${
                            isIncome ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {isIncome ? '+' : '-'} {formatRupiah(trx.amount)}
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(trx)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                                title="Edit transaksi"
                                aria-label="Edit transaksi"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTx(trx)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/15 hover:text-red-400"
                                title="Hapus transaksi"
                                aria-label="Hapus transaksi"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-zinc-800/70 md:hidden">
              {filtered.map((trx) => {
                const isIncome = trx.type === 'income';
                return (
                  <div key={trx.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-100">{trx.description}</p>
                        <p className="mt-1 text-xs text-zinc-400">
                          <span className="font-mono tabular-nums">{formatDateId(trx.date)}</span>
                          {' · '}
                          {trx.category}
                        </p>
                      </div>
                      <p
                        className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                          isIncome ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'} {formatRupiah(trx.amount)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div>
                        {trx.receiptImage ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenReceipt(
                                trx.receiptImage!,
                                trx.category,
                                `${formatDateId(trx.date)} · ${formatRupiah(trx.amount)}`,
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-orange-400"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Lihat Nota</span>
                          </button>
                        ) : (
                          <span className="text-xs text-zinc-600">Tanpa lampiran</span>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(trx)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-700 px-2.5 text-xs font-medium text-zinc-200"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(trx)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-500/40 px-2.5 text-xs font-medium text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Admin Create/Edit Modal */}
      {isAdmin && modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingTx ? 'Edit Transaksi Kas' : 'Catat Kas Masuk / Keluar'}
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
                <label className="block text-xs font-semibold text-zinc-300">Jenis Transaksi</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('income');
                      setCategory(INCOME_CATEGORIES[0]);
                    }}
                    className={`min-h-[42px] rounded-lg border text-sm font-semibold transition-colors ${
                      txType === 'income'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:bg-zinc-800'
                    }`}
                  >
                    Kas Masuk (Pemasukan)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('expense');
                      setCategory(EXPENSE_CATEGORIES[0]);
                    }}
                    className={`min-h-[42px] rounded-lg border text-sm font-semibold transition-colors ${
                      txType === 'expense'
                        ? 'border-red-500 bg-red-500/15 text-red-300'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:bg-zinc-800'
                    }`}
                  >
                    Kas Keluar (Pengeluaran)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tx-category" className="block text-xs font-semibold text-zinc-300">
                    Kategori
                  </label>
                  <select
                    id="tx-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  >
                    {(txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tx-date" className="block text-xs font-semibold text-zinc-300">
                    Tanggal
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tx-amount" className="block text-xs font-semibold text-zinc-300">
                  Nominal (Rp)
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Contoh: 50000"
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              {txType === 'income' && members.length > 0 && (
                <div>
                  <label htmlFor="tx-member" className="block text-xs font-semibold text-zinc-300">
                    Anggota Terkait (Opsional)
                  </label>
                  <select
                    id="tx-member"
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="">— Tidak ditautkan ke 1 anggota —</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.division})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="tx-desc" className="block text-xs font-semibold text-zinc-300">
                  Keterangan
                </label>
                <textarea
                  id="tx-desc"
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan keperluan atau sumber transaksi..."
                  className="mt-1.5 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300">
                  Foto Bukti / Nota (Opsional)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                    <Upload className="h-4 w-4" />
                    <span>{receiptImage ? 'Ganti Gambar' : 'Unggah Nota / Bukti'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                    />
                  </label>
                  {receiptImage && (
                    <div className="flex items-center gap-2">
                      <img
                        src={receiptImage}
                        alt="Pratinjau nota"
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded border border-zinc-700 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setReceiptImage(null)}
                        className="text-xs font-medium text-red-400 hover:underline"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[40px] rounded-lg bg-orange-500 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-orange-400 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : editingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Delete Confirmation Modal */}
      {isAdmin && deletingTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Hapus Transaksi?</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Transaksi <strong className="text-zinc-100">{deletingTx.description}</strong> senilai{' '}
              <span className="font-mono font-semibold text-zinc-100">
                {formatRupiah(deletingTx.amount)}
              </span>{' '}
              akan dihapus permanen dan saldo kas akan disesuaikan otomatis.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingTx(null)}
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

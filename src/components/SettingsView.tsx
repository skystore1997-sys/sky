import {useEffect, useState, type FormEvent} from 'react';
import {
  Building2,
  Eye,
  Pencil,
  Plus,
  QrCode,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {PaymentMethod, PaymentMethodType, TreasurySettings} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {fileToCompressedDataUrl, formatPeriodId, formatRupiah} from '../utils/format.ts';

interface SettingsViewProps {
  token: string;
  adminCode: string;
  adminInviteCode: string;
  settings: TreasurySettings | null;
  paymentMethods: PaymentMethod[];
  onRefresh: () => Promise<void>;
  onRotateCode: () => Promise<void>;
  onRotateInviteCode: () => Promise<void>;
  onOpenImage: (src: string, title: string, subtitle?: string) => void;
}

export function SettingsView({
  token,
  adminCode,
  adminInviteCode,
  settings,
  paymentMethods,
  onRefresh,
  onRotateCode,
  onRotateInviteCode,
  onOpenImage,
}: SettingsViewProps) {
  const [communityName, setCommunityName] = useState(settings?.communityName || 'Casper');
  const [monthlyDueAmount, setMonthlyDueAmount] = useState(
    String(settings?.monthlyDueAmount || 50000),
  );
  const [currentPeriod, setCurrentPeriod] = useState(settings?.currentPeriod || '2026-11');
  const [dueDayOfMonth, setDueDayOfMonth] = useState(String(settings?.dueDayOfMonth || 10));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [methodModalOpen, setMethodModalOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);
  const [deletingMethod, setDeletingMethod] = useState<PaymentMethod | null>(null);

  const [pmName, setPmName] = useState('');
  const [pmType, setPmType] = useState<PaymentMethodType>('bank');
  const [pmAccountNumber, setPmAccountNumber] = useState('');
  const [pmAccountHolder, setPmAccountHolder] = useState('');
  const [pmInstructions, setPmInstructions] = useState('');
  const [pmQrisImage, setPmQrisImage] = useState<string | null>(null);
  const [pmActive, setPmActive] = useState(true);
  const [pmError, setPmError] = useState<string | null>(null);
  const [savingMethod, setSavingMethod] = useState(false);

  useEffect(() => {
    if (settings) {
      setCommunityName(settings.communityName);
      setMonthlyDueAmount(String(settings.monthlyDueAmount));
      setCurrentPeriod(settings.currentPeriod);
      setDueDayOfMonth(String(settings.dueDayOfMonth));
    }
  }, [settings]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSettingsFeedback(null);
    setSavingSettings(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        token,
        body: {
          communityName,
          monthlyDueAmount: Number(monthlyDueAmount),
          currentPeriod,
          dueDayOfMonth: Number(dueDayOfMonth),
        },
      });
      setSettingsFeedback({
        type: 'success',
        message: 'Pengaturan nominal iuran dan periode kas berhasil disimpan.',
      });
      await onRefresh();
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  function openCreateMethod() {
    setEditingMethod(null);
    setPmName('');
    setPmType('bank');
    setPmAccountNumber('');
    setPmAccountHolder('');
    setPmInstructions('');
    setPmQrisImage(null);
    setPmActive(true);
    setPmError(null);
    setMethodModalOpen(true);
  }

  function openEditMethod(method: PaymentMethod) {
    setEditingMethod(method);
    setPmName(method.name);
    setPmType(method.type);
    setPmAccountNumber(method.accountNumber);
    setPmAccountHolder(method.accountHolder);
    setPmInstructions(method.instructions);
    setPmQrisImage(method.qrisImage);
    setPmActive(method.isActive);
    setPmError(null);
    setMethodModalOpen(true);
  }

  async function handleQrisUpload(file: File | null) {
    if (!file) return;
    setPmError(null);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setPmQrisImage(dataUrl);
    } catch (err) {
      setPmError(err instanceof Error ? err.message : 'Gagal mengunggah gambar QRIS.');
    }
  }

  async function handleSaveMethod(e: FormEvent) {
    e.preventDefault();
    setPmError(null);
    setSavingMethod(true);
    try {
      const payload = {
        name: pmName,
        type: pmType,
        accountNumber: pmAccountNumber,
        accountHolder: pmAccountHolder,
        instructions: pmInstructions,
        qrisImage: pmType === 'qris' ? pmQrisImage : null,
        isActive: pmActive,
      };
      if (editingMethod) {
        await apiRequest(`/api/payment-methods/${editingMethod.id}`, {
          method: 'PUT',
          token,
          body: payload,
        });
      } else {
        await apiRequest('/api/payment-methods', {
          method: 'POST',
          token,
          body: payload,
        });
      }
      setMethodModalOpen(false);
      await onRefresh();
    } catch (err) {
      setPmError(err instanceof Error ? err.message : 'Gagal menyimpan metode pembayaran.');
    } finally {
      setSavingMethod(false);
    }
  }

  async function handleToggleActive(method: PaymentMethod) {
    try {
      await apiRequest(`/api/payment-methods/${method.id}`, {
        method: 'PUT',
        token,
        body: {isActive: !method.isActive},
      });
      await onRefresh();
    } catch {
      // handled silently on refresh
    }
  }

  async function handleConfirmDeleteMethod() {
    if (!deletingMethod) return;
    setSavingMethod(true);
    try {
      await apiRequest(`/api/payment-methods/${deletingMethod.id}`, {
        method: 'DELETE',
        token,
      });
      setDeletingMethod(null);
      await onRefresh();
    } catch (err) {
      setPmError(err instanceof Error ? err.message : 'Gagal menghapus metode pembayaran.');
    } finally {
      setSavingMethod(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KodeAdmin Real-Time & Kode Undangan Admin */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <div>
            <h2 className="text-base font-bold text-white">KodeAdmin Koneksi Real-Time</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Bagikan kode ini kepada anggota saat mereka masuk agar data selalu tersinkronisasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg border border-orange-500/40 bg-zinc-950 px-4 py-2 font-mono text-lg font-bold tracking-wider text-orange-400">
              {adminCode}
            </span>
            <button
              type="button"
              onClick={onRotateCode}
              className="min-h-[40px] rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              Buat KodeAdmin Baru
            </button>
          </div>
        </section>

        <section className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <div>
            <h2 className="text-base font-bold text-white">Kode Undangan Daftar Admin</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Digunakan saat pengurus baru memilih &ldquo;Saya Admin&rdquo; setelah masuk dengan
              akun Google mereka.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 font-mono text-lg font-bold tracking-wider text-zinc-100">
              {adminInviteCode || '-'}
            </span>
            <button
              type="button"
              onClick={onRotateInviteCode}
              className="min-h-[40px] rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              Perbarui Kode Undangan
            </button>
          </div>
        </section>
      </div>

      {/* Nominal Kas & Periode */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="border-b border-zinc-800 pb-4">
          <h2 className="text-base font-bold text-white">Nominal Kas Wajib &amp; Periode</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Atur besaran iuran kas bulanan yang tampil otomatis di halaman pembayaran anggota.
          </p>
        </div>

        {settingsFeedback && (
          <div
            role="status"
            className={`mt-4 rounded-lg border px-4 py-2.5 text-sm ${
              settingsFeedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            {settingsFeedback.message}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="set-community" className="block text-xs font-semibold text-zinc-300">
              Nama Komunitas
            </label>
            <input
              id="set-community"
              type="text"
              required
              value={communityName}
              onChange={(e) => setCommunityName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-due" className="block text-xs font-semibold text-zinc-300">
              Nominal Iuran Wajib (Rp)
            </label>
            <input
              id="set-due"
              type="number"
              min={1000}
              step={1000}
              required
              value={monthlyDueAmount}
              onChange={(e) => setMonthlyDueAmount(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Pratinjau: {formatRupiah(Number(monthlyDueAmount) || 0)}
            </p>
          </div>

          <div>
            <label htmlFor="set-period" className="block text-xs font-semibold text-zinc-300">
              Periode Kas Aktif
            </label>
            <input
              id="set-period"
              type="month"
              required
              value={currentPeriod}
              onChange={(e) => setCurrentPeriod(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-zinc-500">{formatPeriodId(currentPeriod)}</p>
          </div>

          <div>
            <label htmlFor="set-day" className="block text-xs font-semibold text-zinc-300">
              Jatuh Tempo (Tanggal)
            </label>
            <input
              id="set-day"
              type="number"
              min={1}
              max={28}
              required
              value={dueDayOfMonth}
              onChange={(e) => setDueDayOfMonth(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-zinc-500">Setiap tanggal {dueDayOfMonth} tiap bulan</p>
          </div>

          <div className="flex justify-end sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[42px] rounded-lg bg-orange-500 px-5 py-2 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
            >
              {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Kas'}
            </button>
          </div>
        </form>
      </section>

      {/* Metode Pembayaran */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900">
        <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-white">Daftar Metode Pembayaran</h2>
            <p className="text-xs text-zinc-400">
              Kelola nomor rekening bank, e-wallet (DANA/OVO/GoPay), atau unggah gambar QRIS.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateMethod}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Metode</span>
          </button>
        </div>

        <div className="divide-y divide-zinc-800/70">
          {paymentMethods.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              Belum ada metode pembayaran yang dikonfigurasi.
            </div>
          ) : (
            paymentMethods.map((method) => {
              const Icon =
                method.type === 'qris' ? QrCode : method.type === 'ewallet' ? Smartphone : Building2;
              return (
                <div
                  key={method.id}
                  className="flex flex-col justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-orange-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-white">{method.name}</p>
                        <span className="text-xs text-zinc-600">·</span>
                        <span className="text-xs font-medium text-zinc-400">
                          {method.type === 'bank'
                            ? 'Transfer Bank'
                            : method.type === 'ewallet'
                              ? 'E-Wallet'
                              : 'QRIS'}
                        </span>
                        <span className="text-xs text-zinc-600">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            method.isActive ? 'text-emerald-400' : 'text-zinc-500'
                          }`}
                        >
                          {method.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-sm text-zinc-200">
                        {method.accountNumber}{' '}
                        <span className="font-sans text-xs text-zinc-400">
                          a.n. {method.accountHolder}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-zinc-400">{method.instructions}</p>
                      {method.qrisImage && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenImage(
                              method.qrisImage!,
                              method.name,
                              `a.n. ${method.accountHolder}`,
                            )
                          }
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat Gambar QRIS</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(method)}
                      className="min-h-[36px] rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      {method.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditMethod(method)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      aria-label="Edit metode pembayaran"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingMethod(method)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-zinc-950 text-red-400 hover:bg-red-500/15"
                      aria-label="Hapus metode pembayaran"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Add/Edit Payment Method Modal */}
      {methodModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingMethod ? 'Edit Metode Pembayaran' : 'Tambah Metode Pembayaran'}
              </h3>
              <button
                type="button"
                onClick={() => setMethodModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pmError && (
              <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300">
                {pmError}
              </div>
            )}

            <form onSubmit={handleSaveMethod} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pm-type" className="block text-xs font-semibold text-zinc-300">
                    Jenis Metode
                  </label>
                  <select
                    id="pm-type"
                    value={pmType}
                    onChange={(e) => setPmType(e.target.value as PaymentMethodType)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="bank">Transfer Bank</option>
                    <option value="ewallet">E-Wallet (DANA / OVO / GoPay)</option>
                    <option value="qris">QRIS</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pm-name" className="block text-xs font-semibold text-zinc-300">
                    Nama Bank / Kanal
                  </label>
                  <input
                    id="pm-name"
                    type="text"
                    required
                    value={pmName}
                    onChange={(e) => setPmName(e.target.value)}
                    placeholder={pmType === 'qris' ? 'QRIS Casper' : 'Contoh: Bank BRI / OVO'}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pm-num" className="block text-xs font-semibold text-zinc-300">
                    {pmType === 'qris'
                      ? 'NMID / ID Merchant (Opsional)'
                      : pmType === 'ewallet'
                        ? 'Nomor E-Wallet'
                        : 'Nomor Rekening'}
                  </label>
                  <input
                    id="pm-num"
                    type="text"
                    required={pmType !== 'qris'}
                    value={pmAccountNumber}
                    onChange={(e) => setPmAccountNumber(e.target.value)}
                    placeholder={pmType === 'qris' ? 'ID102026...' : '0812... / 123456...'}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="pm-holder" className="block text-xs font-semibold text-zinc-300">
                    Atas Nama
                  </label>
                  <input
                    id="pm-holder"
                    type="text"
                    required
                    value={pmAccountHolder}
                    onChange={(e) => setPmAccountHolder(e.target.value)}
                    placeholder="Contoh: Komunitas Casper"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              {pmType === 'qris' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-300">
                    Gambar QRIS (Wajib untuk QRIS)
                  </label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                      <Upload className="h-4 w-4" />
                      <span>{pmQrisImage ? 'Ganti Gambar QRIS' : 'Unggah Gambar QRIS'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleQrisUpload(e.target.files?.[0] || null)}
                      />
                    </label>
                    {pmQrisImage && (
                      <img
                        src={pmQrisImage}
                        alt="Pratinjau QRIS"
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded border border-zinc-700 object-cover"
                      />
                    )}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="pm-inst" className="block text-xs font-semibold text-zinc-300">
                  Instruksi untuk Anggota
                </label>
                <textarea
                  id="pm-inst"
                  rows={2}
                  value={pmInstructions}
                  onChange={(e) => setPmInstructions(e.target.value)}
                  placeholder="Contoh: Transfer sesuai nominal iuran lalu unggah bukti transfer."
                  className="mt-1.5 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={pmActive}
                  onChange={(e) => setPmActive(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 text-orange-500 focus:ring-orange-500"
                />
                <span>Tampilkan metode ini kepada anggota</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setMethodModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMethod}
                  className="min-h-[40px] rounded-lg bg-orange-500 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-orange-400 disabled:opacity-60"
                >
                  {savingMethod ? 'Menyimpan...' : 'Simpan Metode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Payment Method Modal */}
      {deletingMethod && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Hapus Metode Pembayaran?</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Metode <strong className="text-zinc-100">{deletingMethod.name}</strong> akan dihapus
              dari daftar pilihan pembayaran anggota.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingMethod(null)}
                className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingMethod}
                onClick={handleConfirmDeleteMethod}
                className="min-h-[40px] rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {savingMethod ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

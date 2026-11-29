import {useEffect, useState, type FormEvent} from 'react';
import {Building2, Check, Copy, Eye, QrCode, Smartphone, Upload} from 'lucide-react';
import type {PaymentMethod} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {fileToCompressedDataUrl, formatPeriodId, formatRupiah} from '../utils/format.ts';

interface PayDuesViewProps {
  token: string;
  paymentMethods: PaymentMethod[];
  monthlyDueAmount: number;
  currentPeriod: string;
  onSuccess: () => Promise<void>;
  onOpenImage: (src: string, title: string, subtitle?: string) => void;
}

export function PayDuesView({
  token,
  paymentMethods,
  monthlyDueAmount,
  currentPeriod,
  onSuccess,
  onOpenImage,
}: PayDuesViewProps) {
  const [selectedMethodId, setSelectedMethodId] = useState<string>(paymentMethods[0]?.id || '');
  const [amount, setAmount] = useState(String(monthlyDueAmount || 50000));
  const [period, setPeriod] = useState(currentPeriod || '2026-11');
  const [note, setNote] = useState('');
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedMethodId && paymentMethods.length > 0) {
      setSelectedMethodId(paymentMethods[0].id);
    }
  }, [paymentMethods, selectedMethodId]);

  useEffect(() => {
    if (monthlyDueAmount > 0) {
      setAmount(String(monthlyDueAmount));
    }
  }, [monthlyDueAmount]);

  const selectedMethod = paymentMethods.find((m) => m.id === selectedMethodId) || null;

  async function handleCopyAccount(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard fallback not needed
    }
  }

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      setProofImage(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file bukti transfer.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedMethodId) {
      setError('Silakan pilih metode pembayaran terlebih dahulu.');
      return;
    }
    if (!proofImage) {
      setError('Bukti transfer wajib diunggah sebelum mengirim pengajuan.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        token,
        body: {
          methodId: selectedMethodId,
          amount: Number(amount),
          period,
          note,
          proofImage,
        },
      });
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan pembayaran.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Metode Pembayaran & Detail Rekening / QRIS */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-orange-500/30 bg-zinc-900 p-5">
          <p className="text-xs font-medium text-orange-400">Iuran Kas Wajib</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {formatRupiah(monthlyDueAmount)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Periode aktif: {formatPeriodId(currentPeriod)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-sm font-bold text-white">1. Pilih Tujuan Pembayaran</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Metode berikut dikelola resmi oleh Bendahara Kas Casper.
          </p>

          {paymentMethods.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-400">
              Belum ada metode pembayaran aktif yang tersedia. Hubungi Admin.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {paymentMethods.map((method) => {
                const selected = method.id === selectedMethodId;
                const Icon =
                  method.type === 'qris'
                    ? QrCode
                    : method.type === 'ewallet'
                      ? Smartphone
                      : Building2;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedMethodId(method.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-orange-500 bg-orange-500/10'
                        : 'border-zinc-800 bg-zinc-950 hover:bg-zinc-800/60'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        selected ? 'bg-orange-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white">{method.name}</p>
                      <p className="font-mono text-xs text-zinc-300">{method.accountNumber}</p>
                      <p className="text-xs text-zinc-400">a.n. {method.accountHolder}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedMethod && (
            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-300">Detail Transfer</p>
                {selectedMethod.type !== 'qris' && (
                  <button
                    type="button"
                    onClick={() => handleCopyAccount(selectedMethod.accountNumber, selectedMethod.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    {copiedId === selectedMethod.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Nomor</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <p className="mt-2 font-mono text-base font-bold text-orange-400">
                {selectedMethod.accountNumber}
              </p>
              <p className="text-xs text-zinc-300">Atas nama: {selectedMethod.accountHolder}</p>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                {selectedMethod.instructions}
              </p>

              {selectedMethod.qrisImage && (
                <div className="mt-3 space-y-2">
                  <img
                    src={selectedMethod.qrisImage}
                    alt={selectedMethod.name}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-60 w-auto rounded-lg border border-zinc-700 bg-white object-contain"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onOpenImage(
                        selectedMethod.qrisImage!,
                        selectedMethod.name,
                        `a.n. ${selectedMethod.accountHolder}`,
                      )
                    }
                    className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Perbesar Kode QRIS</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Form Konfirmasi & Upload Bukti Transfer */}
      <div className="lg:col-span-7">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h2 className="text-base font-bold text-white">2. Kirim Bukti Pembayaran</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Setelah melakukan transfer, isi rincian pembayaran dan unggah bukti agar dapat
            diverifikasi Admin.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pay-amount" className="block text-xs font-semibold text-zinc-300">
                  Nominal Transfer (Rp)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min={1000}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pay-period" className="block text-xs font-semibold text-zinc-300">
                  Untuk Periode Bulan
                </label>
                <input
                  id="pay-period"
                  type="month"
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pay-note" className="block text-xs font-semibold text-zinc-300">
                Catatan Pembayaran (Opsional)
              </label>
              <input
                id="pay-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Transfer dari BCA a.n. Andi Saputra"
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300">
                Bukti Transfer (Wajib)
              </label>
              <label className="mt-1.5 flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-950 px-4 py-6 text-center transition-colors hover:border-orange-500 hover:bg-zinc-900">
                {proofImage ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={proofImage}
                      alt="Pratinjau bukti transfer"
                      referrerPolicy="no-referrer"
                      className="max-h-44 w-auto rounded-lg border border-zinc-700 object-contain"
                    />
                    <span className="text-xs font-semibold text-orange-400">
                      Klik untuk mengganti gambar bukti transfer
                    </span>
                  </div>
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-zinc-500" />
                    <p className="mt-2 text-sm font-medium text-zinc-200">
                      Unggah foto atau tangkapan layar bukti transfer
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">Format PNG, JPG, atau WEBP</p>
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting || paymentMethods.length === 0}
                className="min-h-[44px] w-full rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Mengirim Pengajuan...' : 'Ajukan Pembayaran Kas'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

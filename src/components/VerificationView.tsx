import {useState} from 'react';
import {Check, CheckCircle2, Clock, Eye, X, XCircle} from 'lucide-react';
import type {PaymentSubmission, PaymentSubmissionStatus} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {formatDateTimeId, formatPeriodId, formatRupiah} from '../utils/format.ts';

interface VerificationViewProps {
  token: string;
  payments: PaymentSubmission[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenReceipt: (src: string, title: string, subtitle?: string) => void;
}

export function VerificationView({
  token,
  payments,
  loading,
  onRefresh,
  onOpenReceipt,
}: VerificationViewProps) {
  const [filter, setFilter] = useState<'all' | PaymentSubmissionStatus>('pending');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{type: 'success' | 'error'; message: string} | null>(null);

  async function handleVerify(payment: PaymentSubmission, action: 'approve' | 'reject') {
    setFeedback(null);
    setProcessingId(payment.id);
    try {
      await apiRequest(`/api/payments/${payment.id}/verify`, {
        method: 'POST',
        token,
        body: {
          action,
          adminNote: notesById[payment.id]?.trim() || undefined,
        },
      });
      setFeedback({
        type: 'success',
        message:
          action === 'approve'
            ? `Pembayaran ${payment.memberName} (${formatRupiah(payment.amount)}) disetujui. Saldo kas otomatis bertambah.`
            : `Pembayaran ${payment.memberName} telah ditolak.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memproses verifikasi.',
      });
    } finally {
      setProcessingId(null);
    }
  }

  const pendingCount = payments.filter((p) => p.status === 'pending').length;
  const filtered = payments.filter((p) => (filter === 'all' ? true : p.status === filter));

  return (
    <div className="space-y-5">
      {/* Filter Header */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-white">Verifikasi Pembayaran Anggota</h2>
          <p className="text-xs text-zinc-400">
            Menyetujui pembayaran akan otomatis menambahkan pemasukan ke saldo kas komunitas.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
          {(
            [
              {key: 'pending', label: `Menunggu (${pendingCount})`},
              {key: 'approved', label: 'Disetujui'},
              {key: 'rejected', label: 'Ditolak'},
              {key: 'all', label: 'Semua'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.key
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* List */}
      <div className="space-y-4">
        {loading && payments.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-center text-sm text-zinc-400">
            Memuat antrean verifikasi...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              Tidak ada pengajuan pembayaran pada kategori ini
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Pengajuan baru dari anggota akan muncul di sini untuk ditinjau.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isPending = item.status === 'pending';
            const isBusy = processingId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-5 rounded-xl border border-zinc-800 bg-zinc-900 p-5 lg:flex-row lg:items-center"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-start">
                  {/* Thumbnail preview */}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReceipt(
                        item.proofImage,
                        `Bukti Transfer · ${item.memberName}`,
                        `${item.methodName} · ${formatRupiah(item.amount)}`,
                      )
                    }
                    className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950"
                    title="Klik untuk memperbesar bukti transfer"
                  >
                    <img
                      src={item.proofImage}
                      alt={`Bukti transfer ${item.memberName}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/75 py-1 text-[10px] font-medium text-zinc-100">
                      <Eye className="h-3 w-3" />
                      <span>Perbesar</span>
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">{item.memberName}</h3>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="font-mono text-sm font-semibold text-orange-400 tabular-nums">
                        {formatRupiah(item.amount)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400">
                      Periode {formatPeriodId(item.period)} · {item.methodName} · Dikirim{' '}
                      <span className="font-mono">{formatDateTimeId(item.submittedAt)}</span>
                    </p>

                    {item.note && (
                      <p className="text-sm text-zinc-300">Catatan anggota: &ldquo;{item.note}&rdquo;</p>
                    )}

                    <div className="pt-1">
                      {item.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                          <Clock className="h-4 w-4" />
                          <span>Menunggu Verifikasi</span>
                        </span>
                      )}
                      {item.status === 'approved' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            Disetujui oleh {item.verifiedBy}
                            {item.adminNote ? ` · ${item.adminNote}` : ''}
                          </span>
                        </span>
                      )}
                      {item.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                          <XCircle className="h-4 w-4" />
                          <span>
                            Ditolak oleh {item.verifiedBy}
                            {item.adminNote ? ` · ${item.adminNote}` : ''}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isPending && (
                  <div className="flex w-full shrink-0 flex-col gap-2.5 border-t border-zinc-800 pt-4 lg:w-72 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                    <input
                      type="text"
                      value={notesById[item.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({...prev, [item.id]: e.target.value}))
                      }
                      placeholder="Catatan verifikasi (opsional)..."
                      className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleVerify(item, 'reject')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-zinc-950 px-3 py-2 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/15 disabled:opacity-60"
                      >
                        <X className="h-4 w-4" />
                        <span>Tolak</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleVerify(item, 'approve')}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" />
                        <span>{isBusy ? 'Proses...' : 'Setujui'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

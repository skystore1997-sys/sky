import {useState} from 'react';
import {CheckCircle2, Clock, Eye, Plus, XCircle} from 'lucide-react';
import type {PaymentSubmission, PaymentSubmissionStatus} from '../types.ts';
import {formatDateTimeId, formatPeriodId, formatRupiah} from '../utils/format.ts';

interface MyHistoryViewProps {
  payments: PaymentSubmission[];
  loading: boolean;
  justSubmitted: boolean;
  onGoToPay: () => void;
  onOpenReceipt: (src: string, title: string, subtitle?: string) => void;
}

export function MyHistoryView({
  payments,
  loading,
  justSubmitted,
  onGoToPay,
  onOpenReceipt,
}: MyHistoryViewProps) {
  const [filter, setFilter] = useState<'all' | PaymentSubmissionStatus>('all');

  const filtered = payments.filter((p) => (filter === 'all' ? true : p.status === filter));

  return (
    <div className="space-y-5">
      {justSubmitted && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          Bukti pembayaran berhasil dikirim. Status saat ini: <strong>Menunggu Verifikasi</strong>{' '}
          oleh Admin.
        </div>
      )}

      {/* Header & Filter */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-950 p-1">
          {(
            [
              {key: 'all', label: `Semua (${payments.length})`},
              {key: 'pending', label: 'Menunggu Verifikasi'},
              {key: 'approved', label: 'Disetujui'},
              {key: 'rejected', label: 'Ditolak'},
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

        <button
          type="button"
          onClick={onGoToPay}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Bayar Kas Baru</span>
        </button>
      </div>

      {/* History List */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
        {loading && payments.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">Memuat riwayat pembayaran...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">Belum ada riwayat pembayaran</p>
            <p className="mt-1 text-xs text-zinc-500">
              Ajukan pembayaran uang kas melalui menu Bayar Kas untuk melihat statusnya di sini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/70">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-white">
                      Kas {formatPeriodId(item.period)}
                    </p>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="font-mono text-sm font-semibold text-orange-400 tabular-nums">
                      {formatRupiah(item.amount)}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400">
                    {item.methodName} · Dikirim{' '}
                    <span className="font-mono">{formatDateTimeId(item.submittedAt)}</span>
                  </p>

                  {item.note && <p className="text-xs text-zinc-300">Catatan: {item.note}</p>}

                  {item.adminNote && (
                    <p className="pt-1 text-xs text-zinc-300">
                      Catatan Admin: <span className="font-medium text-zinc-100">{item.adminNote}</span>
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenReceipt(
                        item.proofImage,
                        `Bukti Transfer · ${formatPeriodId(item.period)}`,
                        `${item.methodName} · ${formatRupiah(item.amount)}`,
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Lihat Bukti</span>
                  </button>

                  {item.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                      <Clock className="h-4 w-4" />
                      <span>Menunggu Verifikasi</span>
                    </span>
                  )}
                  {item.status === 'approved' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Disetujui</span>
                    </span>
                  )}
                  {item.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                      <XCircle className="h-4 w-4" />
                      <span>Ditolak</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

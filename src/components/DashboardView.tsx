import {useState} from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  XCircle,
} from 'lucide-react';
import type {DashboardSummary, PaymentSubmission, PublicUser} from '../types.ts';
import {formatDateId, formatPeriodId, formatRupiah} from '../utils/format.ts';
import type {AppRoute} from './SidebarLayout.tsx';

interface DashboardViewProps {
  user: PublicUser;
  summary: DashboardSummary | null;
  myPayments: PaymentSubmission[];
  loading: boolean;
  onNavigate: (path: AppRoute) => void;
  onOpenReceipt: (src: string, title: string, subtitle?: string) => void;
  onOpenNewTransaction?: () => void;
}

export function DashboardView({
  user,
  summary,
  myPayments,
  loading,
  onNavigate,
  onOpenReceipt,
  onOpenNewTransaction,
}: DashboardViewProps) {
  const [memberFilter, setMemberFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const isAdmin = user.role === 'admin';

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900 p-5" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900 p-5" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-center">
        <p className="text-sm text-zinc-400">Data ringkasan belum dapat dimuat.</p>
      </div>
    );
  }

  const periodLabel = formatPeriodId(summary.currentPeriod);
  const filteredMembers = (summary.memberStatuses || []).filter((m) => {
    if (m.status !== 'aktif' && memberFilter !== 'all') return false;
    if (memberFilter === 'paid') return m.hasPaidCurrentMonth;
    if (memberFilter === 'unpaid') return !m.hasPaidCurrentMonth;
    return true;
  });

  const myCurrentPayment = myPayments.find((p) => p.period === summary.currentPeriod);

  const totalFlow = summary.totalIncome + summary.totalExpense;
  const incomePct = totalFlow > 0 ? Math.round((summary.totalIncome / totalFlow) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <section aria-label="Ringkasan saldo kas" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-orange-500/30 bg-zinc-900 p-5">
          <p className="text-xs font-medium text-orange-400">Total Saldo Kas Saat Ini</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {formatRupiah(summary.balance)}
          </p>
          <p className="mt-2 text-xs text-zinc-400">
            {summary.activeMemberCount} anggota aktif · Periode {periodLabel}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Total Pemasukan</p>
            <ArrowDownLeft className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-400 tabular-nums">
            {formatRupiah(summary.totalIncome)}
          </p>
          <p className="mt-2 text-xs text-zinc-500">Akumulasi seluruh kas masuk</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Total Pengeluaran</p>
            <ArrowUpRight className="h-4 w-4 text-red-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-red-400 tabular-nums">
            {formatRupiah(summary.totalExpense)}
          </p>
          <p className="mt-2 text-xs text-zinc-500">Operasional &amp; kegiatan komunitas</p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
          <p className="text-xs font-medium text-zinc-400">Iuran Wajib · {periodLabel}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {formatRupiah(summary.monthlyDueAmount)}
          </p>
          <p className="mt-2 text-xs text-zinc-400 tabular-nums">
            {summary.paidCount} sudah bayar · {summary.unpaidCount} belum lunas
          </p>
        </div>
      </section>

      {/* Role-specific action banner */}
      {isAdmin && summary.pendingPaymentsCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-amber-200">
              Ada {summary.pendingPaymentsCount} pembayaran kas menunggu verifikasi Anda
            </p>
            <p className="mt-0.5 text-xs text-zinc-300">
              Periksa bukti transfer anggota dan setujui agar saldo kas otomatis bertambah.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/verifikasi')}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
          >
            <span>Tinjau Pembayaran</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!isAdmin && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-white">
              Status Kas Anda ({periodLabel})
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {myCurrentPayment?.status === 'approved' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Sudah Disetujui · {formatRupiah(myCurrentPayment.amount)}</span>
                </span>
              ) : myCurrentPayment?.status === 'pending' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                  <Clock className="h-4 w-4" />
                  <span>Menunggu Verifikasi Admin · {formatRupiah(myCurrentPayment.amount)}</span>
                </span>
              ) : myCurrentPayment?.status === 'rejected' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
                  <XCircle className="h-4 w-4" />
                  <span>Pembayaran Ditolak — silakan ajukan ulang bukti transfer</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-400">
                  <Clock className="h-4 w-4 text-zinc-500" />
                  <span>Belum ada pembayaran tercatat untuk periode {periodLabel}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/riwayat-saya')}
              className="min-h-[40px] rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap"
            >
              Riwayat Saya
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/bayar-kas')}
              className="min-h-[40px] rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
            >
              Bayar Kas
            </button>
          </div>
        </div>
      )}

      {/* Main Content Split */}
      <div className={`grid grid-cols-1 gap-6 ${isAdmin ? 'lg:grid-cols-12' : ''}`}>
        {/* Admin: Daftar Anggota Sudah / Belum Bayar Bulan Ini */}
        {isAdmin && (
          <section className="rounded-xl border border-zinc-800 bg-zinc-900 lg:col-span-6">
            <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold text-white">
                  Iuran Anggota · {periodLabel}
                </h2>
                <p className="text-xs text-zinc-400">
                  {summary.paidCount} dari {summary.activeMemberCount} anggota aktif telah melunasi
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
                <button
                  type="button"
                  onClick={() => setMemberFilter('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    memberFilter === 'all'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setMemberFilter('paid')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    memberFilter === 'paid'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Sudah Bayar
                </button>
                <button
                  type="button"
                  onClick={() => setMemberFilter('unpaid')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    memberFilter === 'unpaid'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Belum Bayar
                </button>
              </div>
            </div>

            <div className="divide-y divide-zinc-800/70">
              {filteredMembers.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-zinc-500">
                  Tidak ada anggota pada filter ini.
                </div>
              ) : (
                filteredMembers.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-zinc-800/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">{member.name}</p>
                      <p className="truncate text-xs text-zinc-400">
                        {member.division} · {member.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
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
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-zinc-800 px-5 py-3 text-right">
              <button
                type="button"
                onClick={() => onNavigate('/anggota')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300"
              >
                <span>Kelola Data Anggota</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* Recent Transactions */}
        <section
          className={`rounded-xl border border-zinc-800 bg-zinc-900 ${
            isAdmin ? 'lg:col-span-6' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-white">
                {isAdmin ? 'Transaksi Kas Terbaru' : 'Transparansi Alur Uang Kas'}
              </h2>
              <p className="text-xs text-zinc-400">
                Rasio arus masuk {incomePct}% terhadap total perputaran kas
              </p>
            </div>
            {isAdmin && onOpenNewTransaction && (
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Catat Kas</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-800/70">
            {summary.recentTransactions.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-zinc-500">
                Belum ada riwayat transaksi kas.
              </div>
            ) : (
              summary.recentTransactions.map((trx) => {
                const isIncome = trx.type === 'income';
                return (
                  <div
                    key={trx.id}
                    className="flex items-start justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-zinc-800/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-zinc-100">{trx.description}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                        <span className="font-mono tabular-nums">{formatDateId(trx.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{trx.category}</span>
                        {trx.receiptImage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenReceipt(
                                  trx.receiptImage!,
                                  trx.category,
                                  `${formatDateId(trx.date)} · ${formatRupiah(trx.amount)}`,
                                )
                              }
                              className="inline-flex items-center gap-1 font-medium text-orange-400 hover:text-orange-300"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Lihat Nota</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isIncome ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'} {formatRupiah(trx.amount)}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {isIncome ? 'Pemasukan' : 'Pengeluaran'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-zinc-800 px-5 py-3 text-right">
            <button
              type="button"
              onClick={() => onNavigate('/transaksi')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300"
            >
              <span>Lihat Seluruh Riwayat Kas</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

import {ArrowLeft, ShieldAlert} from 'lucide-react';

interface AccessDeniedViewProps {
  attemptedPath: string;
  onGoHome: () => void;
}

export function AccessDeniedView({attemptedPath, onGoHome}: AccessDeniedViewProps) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-white">Akses Ditolak (403)</h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">
        Halaman <span className="font-mono text-zinc-200">{attemptedPath}</span> hanya dapat diakses
        oleh akun <span className="font-semibold text-white">Admin</span> Kas Casper. Akun Anggota
        hanya memiliki akses melihat laporan kas, mengajukan pembayaran, dan memantau riwayat
        pribadi.
      </p>
      <button
        type="button"
        onClick={onGoHome}
        className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 focus-visible:outline-2 focus-visible:outline-orange-500"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Kembali ke Ringkasan</span>
      </button>
    </div>
  );
}

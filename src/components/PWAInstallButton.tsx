import {useState} from 'react';
import {Download, Smartphone, X} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus.ts';
import {usePWAInstall} from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({compact = false}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/15 font-semibold text-orange-300 transition-colors hover:bg-orange-500/25 whitespace-nowrap ${
          compact ? 'min-h-[36px] px-3 py-1.5 text-xs' : 'min-h-[42px] px-4 py-2 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install Aplikasi</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 font-semibold text-zinc-200 transition-colors hover:border-orange-500/50 hover:text-orange-300 whitespace-nowrap ${
          compact ? 'min-h-[36px] px-3 py-1.5 text-xs' : 'min-h-[42px] px-4 py-2 text-xs'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0 text-orange-400" />
        <span>{compact ? 'Install App' : 'Pasang di Layar HP'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white">Pasang Aplikasi Kas Casper</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2 text-sm text-zinc-300">
                <p>Untuk memasang di iPhone / iPad (Safari):</p>
                <ol className="list-decimal space-y-1.5 pl-5 text-xs text-zinc-400">
                  <li>
                    Ketuk ikon <strong className="text-zinc-100">Share</strong> (kotak panah ke
                    atas) di bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih{' '}
                    <strong className="text-zinc-100">Add to Home Screen / Tambah ke Layar Utama</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-2 text-sm text-zinc-300">
                <p>Untuk memasang di HP Android (Chrome) atau Desktop:</p>
                <ol className="list-decimal space-y-1.5 pl-5 text-xs text-zinc-400">
                  <li>
                    Buka alamat web aplikasi di browser <strong className="text-zinc-100">Chrome</strong>{' '}
                    atau <strong className="text-zinc-100">Edge</strong>.
                  </li>
                  <li>
                    Ketuk menu titik tiga (⋮) di kanan atas lalu pilih{' '}
                    <strong className="text-zinc-100">Install App / Tambahkan ke Layar Utama</strong>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[40px] w-full rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-orange-400"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-zinc-900 px-3 py-2 text-xs font-medium text-amber-300 shadow-lg lg:bottom-4">
      <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
      <span>Mode Offline — Menampilkan data tersimpan.</span>
    </div>
  );
}

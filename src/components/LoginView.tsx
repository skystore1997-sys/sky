import {useState} from 'react';
import {ArrowRight, MessageCircle, ShieldCheck, User} from 'lucide-react';
import {loginWithDemo, loginWithGoogle} from '../services/treasuryStore.ts';
import type {PublicUser, UserRole} from '../types.ts';
import {OfflineIndicator, PWAInstallButton} from './PWAInstallButton.tsx';

interface LoginViewProps {
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

const CASPER_LOGO = `${import.meta.env.BASE_URL}assets/aistudio/logo_6a64496a.jpg`;
const SKYSTORE_WA_URL =
  'https://wa.me/6281804363894?text=Halo%20skystore%2C%20saya%20ingin%20bertanya%20tentang%20aplikasi%20Kas%20Casper.';

export function LoginView({onLoginSuccess}: LoginViewProps) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleLogin() {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await loginWithGoogle();
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      let friendly = rawMsg;

      if (rawMsg.startsWith('{')) {
        try {
          const parsed = JSON.parse(rawMsg) as {error?: string; path?: string};
          friendly = parsed.error
            ? `Gagal mengakses database (${parsed.path || 'Firestore'}): ${parsed.error}`
            : rawMsg;
        } catch {
          friendly = rawMsg;
        }
      }

      if (rawMsg.includes('popup-closed-by-user') || rawMsg.includes('cancelled-popup-request')) {
        setError('Login Google dibatalkan. Silakan coba lagi.');
      } else if (rawMsg.includes('popup-blocked')) {
        setError(
          'Pop-up login Google diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.',
        );
      } else if (rawMsg.includes('unauthorized-domain')) {
        setError(
          'Domain belum diizinkan di Firebase Authentication. Tambahkan domain GitHub Pages Anda di Firebase Console → Authentication → Settings → Authorized domains.',
        );
      } else {
        setError(friendly);
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  function handleDemoLogin(role: UserRole) {
    setError(null);
    setDemoLoadingRole(role);
    try {
      const res = loginWithDemo(role);
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk menggunakan akun demo.');
    } finally {
      setDemoLoadingRole(null);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-10 px-5 py-10 lg:grid-cols-12 lg:px-8">
        {/* Left editorial overview */}
        <div className="lg:col-span-6 lg:pr-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src={CASPER_LOGO}
                alt="Logo Kas Casper"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl border border-orange-500/40 bg-black object-cover"
              />
              <div>
                <span className="font-display text-2xl font-bold tracking-tight text-white">
                  Kas Casper
                </span>
                <p className="text-xs font-medium text-orange-400">
                  Manajemen Uang Kas Komunitas
                </p>
              </div>
            </div>

            <PWAInstallButton />
          </div>

          <h1 className="mt-7 max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
            Transparansi keuangan komunitas Casper dalam satu kendali.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-zinc-400">
            Catat pemasukan dan pengeluaran operasional, pantau iuran anggota bulanan, dan
            verifikasi bukti transfer secara real-time antara Admin dan seluruh Anggota.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-5 border-t border-zinc-800 pt-7 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-orange-400">Cara Daftar &amp; Masuk Admin</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Masuk dengan akun Google Anda, pilih <strong>Saya Admin</strong> (pakai Kode
                Undangan untuk pengurus baru), lalu bagikan <strong>KodeAdmin</strong> ke anggota.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                Cara Daftar &amp; Masuk Anggota
              </p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Masuk dengan akun Google Anda, pilih <strong>Saya Anggota</strong>, lalu masukkan{' '}
                <strong>KodeAdmin</strong> dari bendahara agar data langsung sinkron.
              </p>
            </div>
          </div>
        </div>

        {/* Right sign-in card */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-white">Masuk ke Kas Casper</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Masuk dengan Google untuk sinkronisasi real-time antar HP Admin dan Anggota.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 break-words [overflow-wrap:anywhere] rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {/* Primary Google Login / Register */}
            <div className="mt-6">
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                disabled={googleLoading || demoLoadingRole !== null}
                className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-lg bg-orange-500 px-4 py-3 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.47-1.69 4.3-5.27 4.3-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.44l2.53-2.44C16.8 4.16 14.7 3.25 12.18 3.25 7.21 3.25 3.18 7.28 3.18 12.25s4.03 9 9 9c5.19 0 8.64-3.65 8.64-8.79 0-.59-.07-1.05-.17-1.36Z"
                  />
                </svg>
                <span>{googleLoading ? 'Menghubungkan Google...' : 'Masuk / Daftar dengan Google'}</span>
              </button>
              <p className="mt-2 text-center text-xs text-zinc-500">
                Otomatis mendaftarkan akun baru jika Anda baru pertama kali masuk.
              </p>
            </div>

            {/* Demo accounts */}
            <div className="mt-7 border-t border-zinc-800 pt-6">
              <p className="text-xs font-semibold tracking-wide text-zinc-400">
                Akun Uji Coba Instan (Demo)
              </p>

              <div className="mt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('admin')}
                  disabled={googleLoading || demoLoadingRole !== null}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-left transition-colors hover:border-orange-500/50 hover:bg-zinc-800/60 focus-visible:outline-2 focus-visible:outline-orange-500 disabled:opacity-60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-400">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {demoLoadingRole === 'admin'
                          ? 'Membuka sesi Admin...'
                          : 'Masuk sebagai Admin Demo'}
                      </p>
                      <p className="truncate font-mono text-xs text-zinc-400">
                        admin@casper.id · KodeAdmin CSPR-7492
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin('anggota')}
                  disabled={googleLoading || demoLoadingRole !== null}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-left transition-colors hover:border-orange-500/50 hover:bg-zinc-800/60 focus-visible:outline-2 focus-visible:outline-orange-500 disabled:opacity-60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
                      <User className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {demoLoadingRole === 'anggota'
                          ? 'Membuka sesi Anggota...'
                          : 'Masuk sebagai Anggota Demo'}
                      </p>
                      <p className="truncate font-mono text-xs text-zinc-400">
                        andi@casper.id · KodeAdmin CSPR-7492
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>
              </div>

              {/* Skystore Credit & WhatsApp Contact */}
              <div className="mt-6 flex flex-col items-center gap-2.5 border-t border-zinc-800 pt-5 text-center">
                <p className="text-xs font-medium text-zinc-400">Aplikasi by skystore</p>
                <a
                  href={SKYSTORE_WA_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>Hubungi skystore (+6281804363894)</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
}

import {useState, type FormEvent} from 'react';
import {ArrowRight, Lock, MessageCircle, ShieldCheck, User} from 'lucide-react';
import {apiRequest} from '../utils/api.ts';
import type {PublicUser, UserRole} from '../types.ts';

interface LoginViewProps {
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

const CASPER_LOGO = '/assets/aistudio/logo_6a64496a.jpg';
const SKYSTORE_WA_URL =
  'https://wa.me/6281804363894?text=Halo%20skystore%2C%20saya%20ingin%20bertanya%20tentang%20aplikasi%20Kas%20Casper.';

export function LoginView({onLoginSuccess}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{token: string; user: PublicUser}>('/api/auth/login', {
        method: 'POST',
        body: {email, password},
      });
      onLoginSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(role: UserRole) {
    setError(null);
    setDemoLoadingRole(role);
    try {
      const data = await apiRequest<{token: string; user: PublicUser}>('/api/auth/demo', {
        method: 'POST',
        body: {role},
      });
      onLoginSuccess(data.token, data.user);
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

          <h1 className="mt-7 max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
            Transparansi keuangan komunitas Casper dalam satu kendali.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-zinc-400">
            Catat pemasukan dan pengeluaran operasional, pantau iuran anggota bulanan, dan
            verifikasi bukti transfer secara real-time antara Admin dan seluruh Anggota.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-5 border-t border-zinc-800 pt-7 sm:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-orange-400">Akses Admin / Bendahara</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Dapatkan KodeAdmin real-time, kelola anggota, catat kas masuk &amp; keluar, setujui
                pembayaran, dan atur metode transfer atau QRIS.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-100">Akses Anggota</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Terhubung lewat KodeAdmin, pantau saldo dan riwayat kas secara transparan, serta
                kirim bukti transfer iuran.
              </p>
            </div>
          </div>
        </div>

        {/* Right sign-in card */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-white">Masuk ke Kas Casper</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Gunakan akun terdaftar atau pilih salah satu akun uji coba di bawah.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-zinc-300">
                  Email Anggota
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@casper.id"
                  autoComplete="email"
                  className="mt-1.5 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-zinc-300">
                  Kata Sandi
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  className="mt-1.5 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading || demoLoadingRole !== null}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Memproses...' : 'Masuk'}</span>
              </button>
            </form>

            {/* Demo accounts */}
            <div className="mt-7 border-t border-zinc-800 pt-6">
              <p className="text-xs font-semibold tracking-wide text-zinc-400">
                Akun Uji Coba (Demo)
              </p>

              <div className="mt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('admin')}
                  disabled={loading || demoLoadingRole !== null}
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
                        admin@casper.id · casperadmin
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin('anggota')}
                  disabled={loading || demoLoadingRole !== null}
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
                        andi@casper.id · casperanggota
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
    </div>
  );
}

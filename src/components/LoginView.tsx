import {useEffect, useState, type FormEvent} from 'react';
import {
  ArrowRight,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import {apiRequest} from '../utils/api.ts';
import type {PublicUser, UserRole} from '../types.ts';

interface LoginViewProps {
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

const CASPER_LOGO = '/assets/aistudio/logo_6a64496a.jpg';
const SKYSTORE_WA_URL =
  'https://wa.me/6281804363894?text=Halo%20skystore%2C%20saya%20ingin%20bertanya%20tentang%20aplikasi%20Kas%20Casper.';

export function LoginView({onLoginSuccess}: LoginViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Login states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register states
  const [regRole, setRegRole] = useState<UserRole>('anggota');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDivision, setRegDivision] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regInviteCode, setRegInviteCode] = useState('');
  const [adminRequiresInviteCode, setAdminRequiresInviteCode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{adminRequiresInviteCode: boolean}>('/api/auth/registration-status')
      .then((res) => {
        if (active) setAdminRequiresInviteCode(res.adminRequiresInviteCode);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLoginSubmit(e: FormEvent) {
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

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{token: string; user: PublicUser}>('/api/auth/register', {
        method: 'POST',
        body: {
          role: regRole,
          name: regName,
          email: regEmail,
          phone: regPhone,
          division: regDivision,
          password: regPassword,
          inviteCode: regRole === 'admin' ? regInviteCode : undefined,
        },
      });
      onLoginSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun.');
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
              <p className="text-sm font-semibold text-orange-400">Cara Daftar Admin</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Pilih tab Daftar Akun lalu pilih Admin untuk mendaftar sebagai pengurus. Setelah
                masuk, Admin memperoleh KodeAdmin untuk dibagikan ke anggota.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-100">Cara Daftar Anggota</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Pilih tab Daftar Akun lalu pilih Anggota. Setelah mendaftar, masukkan KodeAdmin
                dari bendahara agar langsung terhubung secara real-time.
              </p>
            </div>
          </div>
        </div>

        {/* Right sign-in / sign-up card */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
            {/* Mode Switcher: Masuk / Daftar Akun */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
                  authMode === 'login'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
                  authMode === 'register'
                    ? 'bg-orange-500 text-zinc-950 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {authMode === 'login' ? (
              <>
                <h2 className="mt-5 text-xl font-bold text-white">Masuk ke Kas Casper</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Gunakan akun terdaftar atau pilih salah satu akun uji coba di bawah.
                </p>

                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-sm font-medium text-zinc-300">
                      Email Anggota / Admin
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
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-zinc-300"
                    >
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
              </>
            ) : (
              <>
                <h2 className="mt-5 text-xl font-bold text-white">Daftar Akun Kas Casper</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Pilih peran pendaftaran Anda terlebih dahulu.
                </p>

                {/* Role selector for Registration */}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRegRole('anggota');
                      setError(null);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      regRole === 'anggota'
                        ? 'border-orange-500 bg-orange-500/15 text-orange-300'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    <span>Daftar Anggota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegRole('admin');
                      setError(null);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      regRole === 'admin'
                        ? 'border-orange-500 bg-orange-500/15 text-orange-300'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Daftar Admin</span>
                  </button>
                </div>

                {regRole === 'admin' && !adminRequiresInviteCode && (
                  <div className="mt-3 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-200">
                    Pendaftaran Admin utama terbuka. Setelah Admin pertama terdaftar, pendaftaran
                    Admin tambahan memerlukan Kode Undangan Admin dari menu Pengaturan.
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-semibold text-zinc-300">
                      Nama Lengkap
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Contoh: Hendra Kusuma"
                      className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-semibold text-zinc-300">
                      Email Aktif
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="hendra@casper.id"
                      autoComplete="email"
                      className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-semibold text-zinc-300">
                        No. WhatsApp
                      </label>
                      <input
                        id="reg-phone"
                        type="text"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-div" className="block text-xs font-semibold text-zinc-300">
                        Wilayah / Divisi
                      </label>
                      <input
                        id="reg-div"
                        type="text"
                        value={regDivision}
                        onChange={(e) => setRegDivision(e.target.value)}
                        placeholder={regRole === 'admin' ? 'Pengurus Inti' : 'Driver Cilacap'}
                        className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-pass" className="block text-xs font-semibold text-zinc-300">
                      Kata Sandi (min. 6 karakter)
                    </label>
                    <input
                      id="reg-pass"
                      type="password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Buat kata sandi"
                      autoComplete="new-password"
                      className="mt-1 h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  {regRole === 'admin' && adminRequiresInviteCode && (
                    <div>
                      <label
                        htmlFor="reg-invite"
                        className="block text-xs font-semibold text-zinc-300"
                      >
                        Kode Undangan Admin
                      </label>
                      <div className="relative mt-1">
                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                        <input
                          id="reg-invite"
                          type="text"
                          required
                          value={regInviteCode}
                          onChange={(e) => setRegInviteCode(e.target.value.toUpperCase())}
                          placeholder="Contoh: ADM-XXXXXX"
                          className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 pr-3 pl-9 font-mono text-sm uppercase text-zinc-100 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Kode Undangan Admin dapat dilihat oleh Admin aktif di menu Pengaturan.
                      </p>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || demoLoadingRole !== null}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>
                      {loading
                        ? 'Mendaftarkan...'
                        : regRole === 'admin'
                          ? 'Daftar sebagai Admin'
                          : 'Daftar sebagai Anggota'}
                    </span>
                  </button>
                </form>
              </>
            )}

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

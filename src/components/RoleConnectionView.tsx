import {useState, type FormEvent} from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {PublicUser, RoomConnection} from '../types.ts';
import {apiRequest} from '../utils/api.ts';
import {OfflineIndicator, PWAInstallButton} from './PWAInstallButton.tsx';

interface RoleConnectionViewProps {
  user: PublicUser;
  token: string;
  disconnectNotice?: string | null;
  onConnected: (freshToken: string, connection: RoomConnection) => void;
  onLogout: () => void;
}

const CASPER_LOGO = `${import.meta.env.BASE_URL}assets/aistudio/logo_6a64496a.jpg`;

export function RoleConnectionView({
  user,
  token,
  disconnectNotice,
  onConnected,
  onLogout,
}: RoleConnectionViewProps) {
  const [selectedChoice, setSelectedChoice] = useState<'admin' | 'anggota' | null>(null);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [needsInviteInput, setNeedsInviteInput] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(disconnectNotice || null);

  const [issuedAdminSession, setIssuedAdminSession] = useState<{
    token: string;
    connection: RoomConnection;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSelectAdmin(submittedInvite?: string) {
    setSelectedChoice('admin');
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{token: string; connection: RoomConnection}>(
        '/api/room/select-role',
        {
          method: 'POST',
          token,
          body: {
            selection: 'admin',
            ...(submittedInvite ? {inviteCode: submittedInvite.trim().toUpperCase()} : {}),
          },
        },
      );
      setNeedsInviteInput(false);
      setIssuedAdminSession(res);
    } catch (err) {
      setIssuedAdminSession(null);
      const message = err instanceof Error ? err.message : 'Gagal memilih peran Admin.';
      if (token.startsWith('firebase:') && user.role !== 'admin') {
        setNeedsInviteInput(true);
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimAdminSubmit(e: FormEvent) {
    e.preventDefault();
    await handleSelectAdmin(inviteCodeInput);
  }

  async function handleJoinAsMember(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{token: string; connection: RoomConnection}>(
        '/api/room/select-role',
        {
          method: 'POST',
          token,
          body: {
            selection: 'anggota',
            adminCode: adminCodeInput.trim().toUpperCase(),
          },
        },
      );
      onConnected(res.token, res.connection);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'KodeAdmin tidak valid.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-5 py-10 sm:px-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <img
              src={CASPER_LOGO}
              alt="Logo Kas Casper"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-orange-500/40 bg-black object-cover"
            />
            <div>
              <p className="font-display text-base font-bold text-white">Kas Casper</p>
              <p className="text-xs text-zinc-400">
                Masuk sebagai <strong className="text-zinc-200">{user.name}</strong> · {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-red-500/40 hover:text-red-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Ganti Akun</span>
            </button>
          </div>
        </div>

        {/* Prompt Title */}
        <div className="mt-8">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            Pilih peran Anda untuk sinkronisasi real-time
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Admin menerima KodeAdmin unik untuk dibagikan kepada anggota. Anggota memasukkan
            KodeAdmin tersebut agar seluruh data kas, saldo, dan pembayaran selalu sinkron tanpa
            selisih.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* Two Choice Cards: Saya Admin / Saya Anggota */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Card 1: Saya Admin */}
          <div
            className={`flex flex-col justify-between rounded-xl border bg-zinc-900 p-6 transition-colors ${
              selectedChoice === 'admin' ? 'border-orange-500' : 'border-zinc-800'
            }`}
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-white">Saya Admin</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                Dapatkan KodeAdmin aktif untuk menghubungkan anggota secara langsung ke ruang Kas
                Casper.
              </p>
            </div>

            {issuedAdminSession ? (
              <div className="mt-6 space-y-4 border-t border-zinc-800 pt-5">
                <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-4">
                  <p className="text-xs font-semibold text-orange-300">
                    KodeAdmin Ruang Kas Aktif
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="font-mono text-2xl font-bold tracking-wider text-white">
                      {issuedAdminSession.connection.adminCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(issuedAdminSession.connection.adminCode)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Salin Kode</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-zinc-300">
                    Bagikan kode ini ke anggota agar mereka terhubung secara real-time.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onConnected(issuedAdminSession.token, issuedAdminSession.connection)
                  }
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400"
                >
                  <span>Masuk ke Dashboard Admin</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : needsInviteInput ? (
              <form
                onSubmit={handleClaimAdminSubmit}
                className="mt-6 space-y-3 border-t border-zinc-800 pt-5"
              >
                <div>
                  <label
                    htmlFor="kode-invite-input"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    Kode Undangan Admin
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="kode-invite-input"
                      type="text"
                      required
                      value={inviteCodeInput}
                      onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: ADM-884210"
                      className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 pr-3 pl-9 font-mono text-sm font-semibold uppercase tracking-wider text-zinc-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
                >
                  <span>{loading ? 'Memverifikasi...' : 'Daftar & Masuk sebagai Admin'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="mt-6 pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSelectAdmin()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
                >
                  <span>
                    {loading && selectedChoice === 'admin' ? 'Membuat Sesi...' : 'Pilih Saya Admin'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Card 2: Saya Anggota */}
          <div
            className={`flex flex-col justify-between rounded-xl border bg-zinc-900 p-6 transition-colors ${
              selectedChoice === 'anggota' ? 'border-orange-500' : 'border-zinc-800'
            }`}
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200">
                <User className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-white">Saya Anggota</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                Masukkan KodeAdmin dari bendahara untuk memantau saldo kas secara real-time dan
                mengajukan pembayaran iuran.
              </p>
            </div>

            {selectedChoice === 'anggota' ? (
              <form
                onSubmit={handleJoinAsMember}
                className="mt-6 space-y-3 border-t border-zinc-800 pt-5"
              >
                <div>
                  <label
                    htmlFor="kode-admin-input"
                    className="block text-xs font-semibold text-zinc-300"
                  >
                    Masukkan KodeAdmin
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="kode-admin-input"
                      type="text"
                      required
                      autoFocus
                      value={adminCodeInput}
                      onChange={(e) => setAdminCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: CSPR-7492"
                      className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 pr-3 pl-9 font-mono text-sm font-semibold uppercase tracking-wider text-zinc-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-orange-400 disabled:opacity-60"
                >
                  <span>{loading ? 'Menghubungkan...' : 'Hubungkan & Masuk'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="mt-6 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChoice('anggota');
                    setIssuedAdminSession(null);
                    setError(null);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-orange-500/50 hover:bg-zinc-800"
                >
                  <span>Pilih Saya Anggota</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
}

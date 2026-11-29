import {useState, type ReactNode} from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckSquare,
  Copy,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Settings,
  Users,
  Wifi,
} from 'lucide-react';
import type {WsConnectionStatus} from '../hooks/useRealtimeSync.ts';
import type {PresenceInfo, PublicUser, UserRole} from '../types.ts';
import {OfflineIndicator, PWAInstallButton} from './PWAInstallButton.tsx';

export type AppRoute =
  | '/dashboard'
  | '/transaksi'
  | '/verifikasi'
  | '/anggota'
  | '/pengaturan'
  | '/bayar-kas'
  | '/riwayat-saya';

interface NavItem {
  path: AppRoute;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
  badgeCount?: number;
}

interface SidebarLayoutProps {
  user: PublicUser;
  activeRole: UserRole;
  adminCode: string;
  wsStatus: WsConnectionStatus;
  presence: PresenceInfo;
  liveNotice: string | null;
  currentPath: string;
  pendingPaymentsCount: number;
  pageTitle: string;
  onNavigate: (path: AppRoute) => void;
  onSwitchRole: () => void;
  onRotateCode?: () => Promise<void>;
  onLogout: () => void;
  primaryAction?: ReactNode;
  children: ReactNode;
}

const CASPER_LOGO = `${import.meta.env.BASE_URL}assets/aistudio/logo_6a64496a.jpg`;

export function SidebarLayout({
  user,
  activeRole,
  adminCode,
  wsStatus,
  presence,
  liveNotice,
  currentPath,
  pendingPaymentsCount,
  pageTitle,
  onNavigate,
  onSwitchRole,
  onRotateCode,
  onLogout,
  primaryAction,
  children,
}: SidebarLayoutProps) {
  const isAdmin = activeRole === 'admin';
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);

  const navItems: NavItem[] = isAdmin
    ? [
        {path: '/dashboard', label: 'Ringkasan', mobileLabel: 'Ringkasan', icon: LayoutDashboard},
        {path: '/transaksi', label: 'Kas Masuk & Keluar', mobileLabel: 'Alur Kas', icon: ArrowLeftRight},
        {
          path: '/verifikasi',
          label: 'Verifikasi Bayar',
          mobileLabel: 'Verifikasi',
          icon: CheckSquare,
          badgeCount: pendingPaymentsCount,
        },
        {path: '/anggota', label: 'Anggota', mobileLabel: 'Anggota', icon: Users},
        {path: '/pengaturan', label: 'Pengaturan', mobileLabel: 'Atur', icon: Settings},
      ]
    : [
        {path: '/dashboard', label: 'Ringkasan', mobileLabel: 'Ringkasan', icon: LayoutDashboard},
        {path: '/transaksi', label: 'Alur Uang Kas', mobileLabel: 'Alur Kas', icon: ArrowLeftRight},
        {path: '/bayar-kas', label: 'Bayar Kas', mobileLabel: 'Bayar', icon: CreditCard},
        {path: '/riwayat-saya', label: 'Riwayat Pribadi', mobileLabel: 'Riwayat', icon: History},
      ];

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(adminCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleRotate() {
    if (!onRotateCode || rotating) return;
    setRotating(true);
    try {
      await onRotateCode();
    } finally {
      setRotating(false);
    }
  }

  const syncLabel =
    wsStatus === 'connected'
      ? `Sinkron real-time · ${presence.onlineCount} aktif`
      : wsStatus === 'reconnecting'
        ? 'Menghubungkan ulang...'
        : 'Menghubungkan...';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-zinc-800 lg:bg-zinc-900">
        <div className="flex h-16 items-center gap-3 border-b border-zinc-800 px-5">
          <img
            src={CASPER_LOGO}
            alt="Logo Kas Casper"
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-lg border border-orange-500/40 bg-black object-cover"
          />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Kas Casper
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Menu utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-orange-500 ${
                  active
                    ? 'bg-orange-500/15 text-orange-400'
                    : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-orange-400' : 'text-zinc-500'}`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badgeCount !== undefined && item.badgeCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mx-3 mb-3 flex flex-col gap-2">
          <PWAInstallButton />
        </div>

        {/* KodeAdmin & Live Sync Box */}
        <div className="mx-3 mb-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-400">
              {isAdmin ? 'KodeAdmin Ruang Kas' : 'Terhubung ke KodeAdmin'}
            </span>
            <Wifi
              className={`h-3.5 w-3.5 ${
                wsStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-sm font-bold tracking-wider text-orange-400">
              {adminCode}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                title="Salin KodeAdmin"
                aria-label="Salin KodeAdmin"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              {isAdmin && onRotateCode && (
                <button
                  type="button"
                  disabled={rotating}
                  onClick={handleRotate}
                  title="Buat KodeAdmin Baru"
                  aria-label="Buat KodeAdmin Baru"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rotating ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <p className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">{syncLabel}</p>
        </div>

        <div className="border-t border-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-100">{user.name}</p>
              <p className="truncate text-xs text-zinc-400">
                {isAdmin ? 'Admin' : 'Anggota'} ·{' '}
                <button
                  type="button"
                  onClick={onSwitchRole}
                  className="font-medium text-orange-400 hover:underline"
                >
                  Ganti Peran
                </button>
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900/95 px-4 backdrop-blur-xs sm:px-6 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={CASPER_LOGO}
              alt="Logo Kas Casper"
              referrerPolicy="no-referrer"
              className="h-8 w-8 shrink-0 rounded-lg border border-orange-500/40 bg-black object-cover lg:hidden"
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white sm:text-lg">{pageTitle}</h1>
              <p className="hidden text-xs text-zinc-400 sm:block">
                Kas Casper · {isAdmin ? 'Mode Admin' : 'Mode Anggota'} · Kode{' '}
                <span className="font-mono font-semibold text-orange-400">{adminCode}</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="lg:hidden">
              <PWAInstallButton compact />
            </div>
            {primaryAction}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 font-mono text-xs font-semibold text-orange-400 lg:hidden"
              aria-label="Salin KodeAdmin"
            >
              <span>{adminCode}</span>
              {copied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3 text-zinc-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 transition-colors hover:border-red-500/40 hover:text-red-400 lg:hidden"
              aria-label="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Live Sync Notification Strip */}
        {liveNotice && (
          <div className="border-b border-orange-500/30 bg-orange-500/10 px-4 py-2 text-xs font-medium text-orange-300 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
              <span>Sinkronisasi real-time: {liveNotice}</span>
              <span className="font-mono text-[11px] text-orange-400 tabular-nums">
                {presence.onlineCount} terhubung
              </span>
            </div>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:py-8 lg:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Navigasi seluler"
          className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-zinc-800 bg-zinc-900 px-1 lg:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-orange-400' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-orange-400' : 'text-zinc-500'}`} />
                <span>{item.mobileLabel}</span>
                {item.badgeCount !== undefined && item.badgeCount > 0 && (
                  <span className="absolute top-1 right-2 font-mono text-[10px] font-bold text-amber-400 tabular-nums">
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
      <OfflineIndicator />
    </div>
  );
}

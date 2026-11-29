import {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {Plus} from 'lucide-react';
import {AccessDeniedView} from './components/AccessDeniedView.tsx';
import {DashboardView} from './components/DashboardView.tsx';
import {ImageModal} from './components/ImageModal.tsx';
import {LoginView} from './components/LoginView.tsx';
import {MembersView} from './components/MembersView.tsx';
import {MyHistoryView} from './components/MyHistoryView.tsx';
import {PayDuesView} from './components/PayDuesView.tsx';
import {RoleConnectionView} from './components/RoleConnectionView.tsx';
import {SettingsView} from './components/SettingsView.tsx';
import {SidebarLayout, type AppRoute} from './components/SidebarLayout.tsx';
import {TransactionsView} from './components/TransactionsView.tsx';
import {VerificationView} from './components/VerificationView.tsx';
import {useRealtimeSync} from './hooks/useRealtimeSync.ts';
import {auth} from './services/firebase.ts';
import {
  clearActiveRoomRole,
  logoutSession,
  restoreFirebaseSession,
  setDemoActiveRole,
} from './services/treasuryStore.ts';
import type {
  DashboardSummary,
  MemberPaymentSummary,
  PaymentMethod,
  PaymentSubmission,
  PublicUser,
  RoomConnection,
  Transaction,
  TreasurySettings,
} from './types.ts';
import {apiRequest} from './utils/api.ts';

const VALID_PATHS: AppRoute[] = [
  '/dashboard',
  '/transaksi',
  '/verifikasi',
  '/anggota',
  '/pengaturan',
  '/bayar-kas',
  '/riwayat-saya',
];

const ADMIN_ONLY_PATHS: AppRoute[] = ['/verifikasi', '/anggota', '/pengaturan'];
const SESSION_STORAGE_KEY = 'kas_casper_session_v1';

interface StoredSession {
  token: string;
  user: PublicUser;
  roomConnection: RoomConnection | null;
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (parsed && typeof parsed.token === 'string' && parsed.user?.id) {
      return {
        token: parsed.token,
        user: parsed.user,
        roomConnection: parsed.roomConnection ?? null,
      };
    }
  } catch {
    // ignore corrupted localStorage data
  }
  return null;
}

function saveStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

function readCurrentRoute(): AppRoute | string {
  const hash = window.location.hash.replace(/^#/, '').trim();
  if (hash) {
    const cleanHash = hash.replace(/\/+$/, '') || '/dashboard';
    return cleanHash === '/' ? '/dashboard' : cleanHash;
  }

  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  let pathname = window.location.pathname;
  if (base && base !== '/' && pathname.startsWith(base)) {
    pathname = pathname.slice(base.length) || '/';
  }
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return '/dashboard';
  return clean;
}

export default function App() {
  const [initialSession] = useState<StoredSession | null>(() => loadStoredSession());
  const [token, setToken] = useState<string | null>(() =>
    initialSession?.token?.startsWith('demo:') ? initialSession.token : null,
  );
  const [user, setUser] = useState<PublicUser | null>(() =>
    initialSession?.token?.startsWith('demo:') ? initialSession.user : null,
  );
  const [roomConnection, setRoomConnection] = useState<RoomConnection | null>(() => {
    if (initialSession?.token?.startsWith('demo:')) {
      setDemoActiveRole(initialSession.roomConnection?.activeRole ?? null);
      return initialSession.roomConnection ?? null;
    }
    return null;
  });
  const [authChecking, setAuthChecking] = useState<boolean>(
    () => !initialSession?.token?.startsWith('demo:'),
  );
  const [disconnectNotice, setDisconnectNotice] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState<string>(() => readCurrentRoute());

  // App data states
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [members, setMembers] = useState<MemberPaymentSummary[]>([]);
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [settings, setSettings] = useState<TreasurySettings | null>(null);
  const [adminInviteCode, setAdminInviteCode] = useState<string>('');

  const [justSubmittedPayment, setJustSubmittedPayment] = useState(false);
  const [createTxTrigger, setCreateTxTrigger] = useState(0);
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Restore Firebase session on reload
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      const latestCached = loadStoredSession();
      if (latestCached?.token?.startsWith('demo:')) {
        setAuthChecking(false);
        return;
      }

      if (fbUser) {
        try {
          const restored = await restoreFirebaseSession(fbUser, latestCached ?? undefined);
          if (!active) return;
          setToken(restored.token);
          setUser(restored.user);
          setRoomConnection(restored.roomConnection);
          setDisconnectNotice(restored.disconnectNotice);
          saveStoredSession({
            token: restored.token,
            user: restored.user,
            roomConnection: restored.roomConnection,
          });
        } catch {
          // Keep current state if restoration fails unexpectedly
        } finally {
          if (active) setAuthChecking(false);
        }
      } else {
        setToken((prev) => (prev?.startsWith('demo:') ? prev : null));
        setUser((prev) => (latestCached?.token?.startsWith('demo:') ? prev : null));
        setRoomConnection((prev) => (latestCached?.token?.startsWith('demo:') ? prev : null));
        saveStoredSession(null);
        if (active) setAuthChecking(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onRouteChange = () => {
      setCurrentPath(readCurrentRoute());
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const navigate = useCallback((path: AppRoute) => {
    setJustSubmittedPayment(false);
    if (window.location.hash !== `#${path}`) {
      window.location.hash = `#${path}`;
    }
    setCurrentPath(path);
  }, []);

  const loadAllData = useCallback(
    async (authToken: string, connection: RoomConnection) => {
      setLoading(true);
      try {
        const [dashRes, txRes, payRes, pmRes] = await Promise.all([
          apiRequest<DashboardSummary>('/api/dashboard', {token: authToken}),
          apiRequest<{transactions: Transaction[]}>('/api/transactions', {token: authToken}),
          apiRequest<{payments: PaymentSubmission[]}>('/api/payments', {token: authToken}),
          apiRequest<{
            paymentMethods: PaymentMethod[];
            monthlyDueAmount: number;
            currentPeriod: string;
          }>('/api/payment-methods', {token: authToken}),
        ]);

        setSummary(dashRes);
        setTransactions(txRes.transactions);
        setPayments(payRes.payments);

        if (connection.activeRole === 'admin') {
          const [memRes, setRes] = await Promise.all([
            apiRequest<{members: MemberPaymentSummary[]}>('/api/members', {token: authToken}),
            apiRequest<{
              settings: TreasurySettings;
              paymentMethods: PaymentMethod[];
              adminCode: string;
              adminInviteCode: string;
            }>('/api/settings', {token: authToken}),
          ]);
          setMembers(memRes.members);
          setSettings(setRes.settings);
          setPaymentMethods(setRes.paymentMethods);
          setAdminInviteCode(setRes.adminInviteCode || '');
        } else {
          setMembers([]);
          setSettings(null);
          setAdminInviteCode('');
          setPaymentMethods(pmRes.paymentMethods);
        }
      } catch {
        // Keep current state on transient errors
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (token && roomConnection) {
      void loadAllData(token, roomConnection);
    }
  }, [token, roomConnection, loadAllData]);

  const handleSyncRequired = useCallback(async () => {
    if (token && roomConnection) {
      await loadAllData(token, roomConnection);
    }
  }, [token, roomConnection, loadAllData]);

  const handleCodeRotatedForMember = useCallback((message: string) => {
    setRoomConnection(null);
    setDisconnectNotice(message);
    setUser((currUser) => {
      setToken((currToken) => {
        if (currToken && currUser) {
          saveStoredSession({token: currToken, user: currUser, roomConnection: null});
        }
        return currToken;
      });
      return currUser;
    });
  }, []);

  const handleAdminCodeUpdated = useCallback((newCode: string) => {
    setRoomConnection((prev) => {
      const next = prev ? {...prev, adminCode: newCode} : prev;
      const cached = loadStoredSession();
      if (cached && next) {
        saveStoredSession({...cached, roomConnection: next});
      }
      return next;
    });
  }, []);

  const {wsStatus, presence, liveNotice} = useRealtimeSync({
    token,
    roomConnection,
    onSyncRequired: handleSyncRequired,
    onCodeRotatedForMember: handleCodeRotatedForMember,
    onAdminCodeUpdated: handleAdminCodeUpdated,
  });

  function handleLoginSuccess(newToken: string, loggedInUser: PublicUser) {
    setToken(newToken);
    setUser(loggedInUser);
    setRoomConnection(null);
    setDisconnectNotice(null);
    setAuthChecking(false);
    saveStoredSession({token: newToken, user: loggedInUser, roomConnection: null});
  }

  function handleRoomConnected(freshToken: string, connection: RoomConnection) {
    setToken(freshToken);
    setRoomConnection(connection);
    setDisconnectNotice(null);
    if (user) {
      saveStoredSession({token: freshToken, user, roomConnection: connection});
    }

    const target = readCurrentRoute();
    if (!VALID_PATHS.includes(target as AppRoute)) {
      window.location.hash = '#/dashboard';
      setCurrentPath('/dashboard');
    } else {
      setCurrentPath(target);
    }
  }

  function handleSwitchRole() {
    void clearActiveRoomRole(token);
    setRoomConnection(null);
    setDisconnectNotice(null);
    if (token && user) {
      saveStoredSession({token, user, roomConnection: null});
    }
  }

  async function handleRotateAdminCode() {
    if (!token || roomConnection?.activeRole !== 'admin') return;
    const res = await apiRequest<{token: string; adminCode: string; revision: number}>(
      '/api/room/rotate-code',
      {
        method: 'POST',
        token,
      },
    );
    setToken(res.token);
    const updatedConn: RoomConnection | null = roomConnection
      ? {...roomConnection, adminCode: res.adminCode, revision: res.revision}
      : null;
    setRoomConnection(updatedConn);
    if (user) {
      saveStoredSession({token: res.token, user, roomConnection: updatedConn});
    }
  }

  async function handleRotateInviteCode() {
    if (!token || roomConnection?.activeRole !== 'admin') return;
    const res = await apiRequest<{adminInviteCode: string}>('/api/room/rotate-invite-code', {
      method: 'POST',
      token,
    });
    setAdminInviteCode(res.adminInviteCode);
  }

  function handleLogout() {
    const activeTok = token;
    saveStoredSession(null);
    void logoutSession(activeTok);
    setToken(null);
    setUser(null);
    setRoomConnection(null);
    setDisconnectNotice(null);
    setSummary(null);
    setTransactions([]);
    setMembers([]);
    setPayments([]);
    setPaymentMethods([]);
    setSettings(null);
    setAdminInviteCode('');
    setJustSubmittedPayment(false);
    window.location.hash = '#/dashboard';
    setCurrentPath('/dashboard');
  }

  // Step 0: Restoring session on page reload
  if (authChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-950 px-6 text-zinc-100">
        <img
          src={`${import.meta.env.BASE_URL}assets/aistudio/logo_6a64496a.jpg`}
          alt="Logo Kas Casper"
          referrerPolicy="no-referrer"
          className="h-14 w-14 animate-pulse rounded-xl border border-orange-500/40 bg-black object-cover"
        />
        <p className="text-sm font-medium text-zinc-300">Memulihkan sesi Kas Casper...</p>
      </div>
    );
  }

  // Step 1: Login
  if (!token || !user) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  // Step 2: Post-Login Role Choice (Saya Admin / Saya Anggota + KodeAdmin)
  if (!roomConnection) {
    return (
      <RoleConnectionView
        user={user}
        token={token}
        disconnectNotice={disconnectNotice}
        onConnected={handleRoomConnected}
        onLogout={handleLogout}
      />
    );
  }

  // Step 3: Connected Real-Time Workspace
  const activeRole = roomConnection.activeRole;
  const isAdmin = activeRole === 'admin';
  const effectiveUser: PublicUser = {...user, role: activeRole};
  const isAdminOnlyRoute = ADMIN_ONLY_PATHS.includes(currentPath as AppRoute);
  const isBlockedForMember = !isAdmin && isAdminOnlyRoute;

  const pageTitles: Record<string, string> = {
    '/dashboard': 'Ringkasan Kas Casper',
    '/transaksi': isAdmin ? 'Kas Masuk & Keluar' : 'Alur Uang Kas',
    '/verifikasi': 'Verifikasi Pembayaran',
    '/anggota': 'Manajemen Anggota',
    '/pengaturan': 'Pengaturan Kas & Pembayaran',
    '/bayar-kas': 'Pembayaran Uang Kas',
    '/riwayat-saya': 'Riwayat Pembayaran Pribadi',
  };

  const pageTitle = isBlockedForMember
    ? 'Akses Terbatas'
    : pageTitles[currentPath] || 'Ringkasan Kas Casper';

  const primaryAction =
    isAdmin && (currentPath === '/dashboard' || currentPath === '/transaksi') ? (
      <button
        type="button"
        onClick={() => {
          if (currentPath !== '/transaksi') {
            navigate('/transaksi');
          }
          setCreateTxTrigger((n) => n + 1);
        }}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap shrink-0"
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">Catat Kas</span>
        <span className="sm:hidden">Catat</span>
      </button>
    ) : !isAdmin && currentPath !== '/bayar-kas' && !isBlockedForMember ? (
      <button
        type="button"
        onClick={() => navigate('/bayar-kas')}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap shrink-0"
      >
        <span>Bayar Kas</span>
      </button>
    ) : undefined;

  const handleOpenImage = (src: string, title: string, subtitle?: string) => {
    setPreviewImage({src, title, subtitle});
  };

  const handleRefresh = async () => {
    await loadAllData(token, roomConnection);
  };

  return (
    <SidebarLayout
      user={effectiveUser}
      activeRole={activeRole}
      adminCode={roomConnection.adminCode}
      wsStatus={wsStatus}
      presence={presence}
      liveNotice={liveNotice}
      currentPath={currentPath}
      pendingPaymentsCount={summary?.pendingPaymentsCount || 0}
      pageTitle={pageTitle}
      onNavigate={navigate}
      onSwitchRole={handleSwitchRole}
      onRotateCode={isAdmin ? handleRotateAdminCode : undefined}
      onLogout={handleLogout}
      primaryAction={primaryAction}
    >
      {isBlockedForMember ? (
        <AccessDeniedView
          attemptedPath={currentPath}
          onGoHome={() => navigate('/dashboard')}
        />
      ) : currentPath === '/transaksi' ? (
        <TransactionsView
          user={effectiveUser}
          token={token}
          transactions={transactions}
          members={members}
          communityName={settings?.communityName}
          loading={loading}
          externalCreateTrigger={createTxTrigger}
          onRefresh={handleRefresh}
          onOpenReceipt={handleOpenImage}
        />
      ) : currentPath === '/anggota' && isAdmin ? (
        <MembersView
          token={token}
          members={members}
          currentPeriod={summary?.currentPeriod || '2026-11'}
          loading={loading}
          onRefresh={handleRefresh}
        />
      ) : currentPath === '/verifikasi' && isAdmin ? (
        <VerificationView
          token={token}
          payments={payments}
          loading={loading}
          onRefresh={handleRefresh}
          onOpenReceipt={handleOpenImage}
        />
      ) : currentPath === '/pengaturan' && isAdmin ? (
        <SettingsView
          token={token}
          adminCode={roomConnection.adminCode}
          adminInviteCode={adminInviteCode}
          settings={settings}
          paymentMethods={paymentMethods}
          onRefresh={handleRefresh}
          onRotateCode={handleRotateAdminCode}
          onRotateInviteCode={handleRotateInviteCode}
          onOpenImage={handleOpenImage}
        />
      ) : currentPath === '/bayar-kas' ? (
        <PayDuesView
          token={token}
          paymentMethods={paymentMethods.filter((m) => m.isActive)}
          monthlyDueAmount={summary?.monthlyDueAmount || 50000}
          currentPeriod={summary?.currentPeriod || '2026-11'}
          onSuccess={async () => {
            await handleRefresh();
            setJustSubmittedPayment(true);
            window.location.hash = '#/riwayat-saya';
            setCurrentPath('/riwayat-saya');
          }}
          onOpenImage={handleOpenImage}
        />
      ) : currentPath === '/riwayat-saya' ? (
        <MyHistoryView
          payments={payments}
          loading={loading}
          justSubmitted={justSubmittedPayment}
          onGoToPay={() => navigate('/bayar-kas')}
          onOpenReceipt={handleOpenImage}
        />
      ) : (
        <DashboardView
          user={effectiveUser}
          summary={summary}
          myPayments={payments}
          loading={loading}
          onNavigate={navigate}
          onOpenReceipt={handleOpenImage}
          onOpenNewTransaction={
            isAdmin
              ? () => {
                  navigate('/transaksi');
                  setCreateTxTrigger((n) => n + 1);
                }
              : undefined
          }
        />
      )}

      <ImageModal
        src={previewImage?.src || null}
        title={previewImage?.title || ''}
        subtitle={previewImage?.subtitle}
        onClose={() => setPreviewImage(null)}
      />
    </SidebarLayout>
  );
}

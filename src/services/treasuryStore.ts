import {signInWithPopup, signOut, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  DashboardSummary,
  MemberPaymentSummary,
  MemberStatus,
  PaymentMethod,
  PaymentMethodType,
  PaymentSubmission,
  PublicUser,
  RoomConnection,
  Transaction,
  TransactionType,
  TreasurySettings,
  UserRole,
} from '../types.ts';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'skystore1997@gmail.com';
const BASE_URL = import.meta.env.BASE_URL || '/';

const DEMO_QRIS = `${BASE_URL}src/assets/images/qris_casper_code_1795918255184.jpg`;
const DEMO_BUKTI = `${BASE_URL}src/assets/images/bukti_transfer_demo_1795918255783.jpg`;
const DEMO_NOTA = `${BASE_URL}src/assets/images/nota_pembelian_demo_1795918256541.jpg`;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const demoSyncBus = new EventTarget();

function randomCode(prefix: string, len = 4): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < len; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

function makeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${raw}`;
}

function toIso(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  return fallback;
}

// ============================================================================
// DEMO SANDBOX STATE (Offline preview without Google Login)
// ============================================================================

interface DemoDbState {
  adminCode: string;
  adminInviteCode: string;
  revision: number;
  settings: TreasurySettings;
  members: MemberPaymentSummary[];
  transactions: Transaction[];
  paymentMethods: PaymentMethod[];
  payments: PaymentSubmission[];
}

function createInitialDemoState(): DemoDbState {
  return {
    adminCode: 'CSPR-7492',
    adminInviteCode: 'ADM-884210',
    revision: 1,
    settings: {
      communityName: 'Casper',
      monthlyDueAmount: 50000,
      currentPeriod: '2026-11',
      dueDayOfMonth: 10,
    },
    members: [
      {
        id: 'mem-admin',
        name: 'Bima Pratama',
        email: 'admin@casper.id',
        phone: '0812-3400-1100',
        division: 'Ketua & Bendahara',
        joinedAt: '2025-01-15',
        status: 'aktif',
        hasPaidCurrentMonth: true,
        hasPendingCurrentMonth: false,
        lastPaidAt: '2026-11-02T09:15:00.000Z',
      },
      {
        id: 'mem-andi',
        name: 'Andi Saputra',
        email: 'andi@casper.id',
        phone: '0813-9876-5432',
        division: 'Driver Cilacap Kota',
        joinedAt: '2025-02-10',
        status: 'aktif',
        hasPaidCurrentMonth: false,
        hasPendingCurrentMonth: true,
        lastPaidAt: '2026-10-08T14:20:00.000Z',
      },
      {
        id: 'mem-siti',
        name: 'Siti Nurhaliza',
        email: 'siti@casper.id',
        phone: '0856-2211-8899',
        division: 'Driver Sidanegara',
        joinedAt: '2025-03-04',
        status: 'aktif',
        hasPaidCurrentMonth: true,
        hasPendingCurrentMonth: false,
        lastPaidAt: '2026-11-05T10:12:00.000Z',
      },
      {
        id: 'mem-reza',
        name: 'Reza Mahendra',
        email: 'reza@casper.id',
        phone: '0821-7788-3344',
        division: 'Driver Gumilir',
        joinedAt: '2025-04-20',
        status: 'aktif',
        hasPaidCurrentMonth: false,
        hasPendingCurrentMonth: false,
        lastPaidAt: '2026-10-09T18:05:00.000Z',
      },
      {
        id: 'mem-dewi',
        name: 'Dewi Anggraini',
        email: 'dewi@casper.id',
        phone: '0878-5544-2211',
        division: 'Driver Kroya',
        joinedAt: '2025-06-11',
        status: 'aktif',
        hasPaidCurrentMonth: true,
        hasPendingCurrentMonth: false,
        lastPaidAt: '2026-11-06T11:30:00.000Z',
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        type: 'income',
        category: 'Saldo Awal',
        description: 'Saldo kas awal komunitas Casper periode sebelumnya',
        amount: 2450000,
        date: '2026-11-01',
        receiptImage: null,
        memberId: null,
        memberName: null,
        paymentSubmissionId: null,
        createdBy: 'Bima Pratama',
        createdAt: '2026-11-01T08:00:00.000Z',
      },
      {
        id: 'tx-2',
        type: 'income',
        category: 'Iuran Kas',
        description: 'Iuran kas November 2026 — Siti Nurhaliza',
        amount: 50000,
        date: '2026-11-05',
        receiptImage: DEMO_BUKTI,
        memberId: 'mem-siti',
        memberName: 'Siti Nurhaliza',
        paymentSubmissionId: 'pay-2',
        createdBy: 'Bima Pratama',
        createdAt: '2026-11-05T10:30:00.000Z',
      },
      {
        id: 'tx-3',
        type: 'expense',
        category: 'Konsumsi Rapat',
        description: 'Konsumsi kopdar rutin & koordinasi driver Cilacap',
        amount: 325000,
        date: '2026-11-08',
        receiptImage: DEMO_NOTA,
        memberId: null,
        memberName: null,
        paymentSubmissionId: null,
        createdBy: 'Bima Pratama',
        createdAt: '2026-11-08T19:45:00.000Z',
      },
      {
        id: 'tx-4',
        type: 'income',
        category: 'Iuran Kas',
        description: 'Iuran kas November 2026 — Dewi Anggraini',
        amount: 50000,
        date: '2026-11-06',
        receiptImage: DEMO_BUKTI,
        memberId: 'mem-dewi',
        memberName: 'Dewi Anggraini',
        paymentSubmissionId: null,
        createdBy: 'Bima Pratama',
        createdAt: '2026-11-06T12:00:00.000Z',
      },
    ],
    paymentMethods: [
      {
        id: 'pm-bca',
        name: 'Bank BCA',
        type: 'bank',
        accountNumber: '8820194421',
        accountHolder: 'Bima Pratama (Kas Casper)',
        qrisImage: null,
        instructions: 'Transfer sesuai nominal iuran dan sertakan nama Anda di berita transfer.',
        isActive: true,
      },
      {
        id: 'pm-dana',
        name: 'DANA / GoPay',
        type: 'ewallet',
        accountNumber: '0812-3400-1100',
        accountHolder: 'Komunitas Casper Cilacap',
        qrisImage: null,
        instructions: 'Kirim ke nomor DANA/GoPay di atas lalu unggah tangkapan layar bukti transfer.',
        isActive: true,
      },
      {
        id: 'pm-qris',
        name: 'QRIS Kas Casper',
        type: 'qris',
        accountNumber: 'ID102026889910',
        accountHolder: 'Kas Komunitas Casper',
        qrisImage: DEMO_QRIS,
        instructions: 'Pindai QRIS dari aplikasi e-wallet atau m-banking mana saja.',
        isActive: true,
      },
    ],
    payments: [
      {
        id: 'pay-1',
        memberId: 'mem-andi',
        memberName: 'Andi Saputra',
        memberEmail: 'andi@casper.id',
        methodId: 'pm-dana',
        methodName: 'DANA / GoPay',
        amount: 50000,
        period: '2026-11',
        note: 'Iuran kas bulan November 2026 via DANA',
        proofImage: DEMO_BUKTI,
        status: 'pending',
        adminNote: null,
        submittedAt: '2026-11-10T09:20:00.000Z',
        verifiedAt: null,
        verifiedBy: null,
      },
      {
        id: 'pay-2',
        memberId: 'mem-siti',
        memberName: 'Siti Nurhaliza',
        memberEmail: 'siti@casper.id',
        methodId: 'pm-bca',
        methodName: 'Bank BCA',
        amount: 50000,
        period: '2026-11',
        note: 'Transfer m-BCA untuk kas November',
        proofImage: DEMO_BUKTI,
        status: 'approved',
        adminNote: 'Mutasi BCA sesuai, terima kasih.',
        submittedAt: '2026-11-05T10:12:00.000Z',
        verifiedAt: '2026-11-05T10:30:00.000Z',
        verifiedBy: 'Bima Pratama',
      },
      {
        id: 'pay-3',
        memberId: 'mem-andi',
        memberName: 'Andi Saputra',
        memberEmail: 'andi@casper.id',
        methodId: 'pm-qris',
        methodName: 'QRIS Kas Casper',
        amount: 50000,
        period: '2026-10',
        note: 'Iuran kas Oktober 2026',
        proofImage: DEMO_BUKTI,
        status: 'approved',
        adminNote: 'Lunas Oktober 2026.',
        submittedAt: '2026-10-08T14:20:00.000Z',
        verifiedAt: '2026-10-08T15:00:00.000Z',
        verifiedBy: 'Bima Pratama',
      },
    ],
  };
}

let demoDb: DemoDbState = createInitialDemoState();
let demoActiveRole: UserRole | null = null;

function notifyDemoChange(message: string) {
  demoDb.revision += 1;
  demoSyncBus.dispatchEvent(new CustomEvent('change', {detail: {message, revision: demoDb.revision}}));
}

function buildDemoSummary(isAdmin: boolean): DashboardSummary {
  const totalIncome = demoDb.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = demoDb.transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const activeMembers = demoDb.members.filter((m) => m.status === 'aktif');
  const paidCount = activeMembers.filter((m) => m.hasPaidCurrentMonth).length;
  const recentTransactions = [...demoDb.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  return {
    balance: totalIncome - totalExpense,
    totalIncome,
    totalExpense,
    monthlyDueAmount: demoDb.settings.monthlyDueAmount,
    currentPeriod: demoDb.settings.currentPeriod,
    dueDayOfMonth: demoDb.settings.dueDayOfMonth,
    activeMemberCount: activeMembers.length,
    paidCount,
    unpaidCount: Math.max(0, activeMembers.length - paidCount),
    pendingPaymentsCount: demoDb.payments.filter((p) => p.status === 'pending').length,
    revision: demoDb.revision,
    recentTransactions,
    ...(isAdmin ? {memberStatuses: demoDb.members} : {}),
  };
}

// ============================================================================
// FIREBASE AUTH & SEEDING
// ============================================================================

async function seedInitialFirestoreTreasury(adminUid: string, adminName: string, adminEmail: string) {
  const configRef = doc(db, 'treasury', 'config');
  const configSnap = await getDoc(configRef);
  if (configSnap.exists()) {
    return;
  }

  const batch = writeBatch(db);
  const defaultRoomCode = randomCode('CSPR', 4);
  const defaultInviteCode = randomCode('ADM', 6);
  const now = serverTimestamp();

  batch.set(configRef, {
    communityName: 'Casper',
    monthlyDueAmount: 50000,
    currentPeriod: '2026-11',
    dueDayOfMonth: 10,
    activeMemberCount: 1,
    paidCount: 0,
    unpaidCount: 1,
    hasPrimaryAdmin: true,
    updatedAt: now,
  });

  batch.set(doc(db, 'treasurySecrets', 'admin'), {
    adminCode: defaultRoomCode,
    adminInviteCode: defaultInviteCode,
    updatedAt: now,
  });

  batch.set(doc(db, 'roomCodes', defaultRoomCode), {
    code: defaultRoomCode,
    isActive: true,
    createdByUid: adminUid,
    createdAt: now,
  });

  batch.set(doc(db, 'inviteCodes', defaultInviteCode), {
    code: defaultInviteCode,
    isActive: true,
    createdByUid: adminUid,
    createdAt: now,
  });

  batch.set(doc(db, 'paymentMethods', 'pm-bca'), {
    id: 'pm-bca',
    communityId: 'casper',
    name: 'Bank BCA',
    type: 'bank',
    accountNumber: '8820194421',
    accountHolder: `${adminName} (Kas Casper)`,
    qrisImage: null,
    instructions: 'Transfer sesuai nominal iuran lalu unggah bukti transfer di aplikasi.',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'paymentMethods', 'pm-dana'), {
    id: 'pm-dana',
    communityId: 'casper',
    name: 'DANA / GoPay',
    type: 'ewallet',
    accountNumber: '0812-3400-1100',
    accountHolder: 'Komunitas Casper Cilacap',
    qrisImage: null,
    instructions: 'Kirim ke nomor DANA/GoPay di atas lalu unggah tangkapan layar bukti transfer.',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'paymentMethods', 'pm-qris'), {
    id: 'pm-qris',
    communityId: 'casper',
    name: 'QRIS Kas Casper',
    type: 'qris',
    accountNumber: 'ID102026889910',
    accountHolder: 'Kas Komunitas Casper',
    qrisImage: DEMO_QRIS,
    instructions: 'Pindai QRIS melalui aplikasi m-banking atau e-wallet Anda.',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'transactions', 'tx-init-1'), {
    id: 'tx-init-1',
    communityId: 'casper',
    type: 'income',
    category: 'Saldo Awal',
    description: `Saldo kas awal komunitas Casper (${adminEmail})`,
    amount: 500000,
    date: new Date().toISOString().slice(0, 10),
    receiptImage: null,
    memberId: null,
    memberName: null,
    paymentSubmissionId: null,
    createdBy: adminName,
    createdByUid: adminUid,
    createdAt: now,
    updatedAt: now,
  });

  await batch.commit();
}

export async function loginWithGoogle(): Promise<{token: string; user: PublicUser}> {
  const result = await signInWithPopup(auth, googleProvider);
  const fbUser = result.user;
  const uid = fbUser.uid;
  const email = (fbUser.email || '').trim().toLowerCase();
  const displayName = (fbUser.displayName || email.split('@')[0] || 'Pengguna Casper').trim();

  if (!email) {
    throw new ApiError('Akun Google Anda tidak memiliki alamat email yang valid.', 400);
  }

  let isAdminUser = email === BOOTSTRAP_ADMIN_EMAIL;

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      isAdminUser = true;
    } else if (isAdminUser) {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        name: displayName,
        email,
        claimType: 'bootstrap',
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      const now = serverTimestamp();
      await setDoc(userRef, {
        uid,
        name: displayName,
        email,
        phone: '-',
        division: isAdminUser ? 'Admin & Bendahara' : 'Anggota Casper',
        role: isAdminUser ? 'admin' : 'anggota',
        activeRole: 'none',
        joinedAdminCode: '',
        memberId: uid,
        status: 'aktif',
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  try {
    const memberRef = doc(db, 'members', uid);
    const memberSnap = await getDoc(memberRef);
    if (!memberSnap.exists()) {
      const now = serverTimestamp();
      await setDoc(memberRef, {
        id: uid,
        uid,
        name: displayName,
        email,
        phone: '-',
        division: isAdminUser ? 'Admin & Bendahara' : 'Anggota Casper',
        joinedAt: new Date().toISOString().slice(0, 10),
        status: 'aktif',
        hasPaidCurrentMonth: false,
        hasPendingCurrentMonth: false,
        lastPaidAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `members/${uid}`);
  }

  if (isAdminUser) {
    try {
      await seedInitialFirestoreTreasury(uid, displayName, email);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'treasury/config');
    }
  }

  return {
    token: `firebase:${uid}`,
    user: {
      id: uid,
      name: displayName,
      email,
      role: isAdminUser ? 'admin' : 'anggota',
      memberId: uid,
    },
  };
}

export function loginWithDemo(role: UserRole): {token: string; user: PublicUser} {
  demoActiveRole = null;
  if (role === 'admin') {
    return {
      token: 'demo:admin',
      user: {
        id: 'usr-admin-demo',
        name: 'Bima Pratama',
        email: 'admin@casper.id',
        role: 'admin',
        memberId: 'mem-admin',
      },
    };
  }

  return {
    token: 'demo:anggota',
    user: {
      id: 'usr-andi-demo',
      name: 'Andi Saputra',
      email: 'andi@casper.id',
      role: 'anggota',
      memberId: 'mem-andi',
    },
  };
}

export function setDemoActiveRole(role: UserRole | null): void {
  demoActiveRole = role;
}

export async function clearActiveRoomRole(token: string | null): Promise<void> {
  if (!token) return;
  if (token.startsWith('demo:')) {
    demoActiveRole = null;
    return;
  }
  if (token.startsWith('firebase:') && auth.currentUser) {
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        activeRole: 'none',
        joinedAdminCode: '',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore transient errors when switching role
    }
  }
}

export async function restoreFirebaseSession(
  fbUser: User,
  cached?: {user?: PublicUser; roomConnection?: RoomConnection | null},
): Promise<{
  token: string;
  user: PublicUser;
  roomConnection: RoomConnection | null;
  disconnectNotice: string | null;
}> {
  const uid = fbUser.uid;
  const email = (fbUser.email || cached?.user?.email || '').trim().toLowerCase();
  const displayName = (
    fbUser.displayName ||
    cached?.user?.name ||
    email.split('@')[0] ||
    'Pengguna Casper'
  ).trim();
  const token = `firebase:${uid}`;

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    const userData = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : null;

    let isAdminUser =
      email === BOOTSTRAP_ADMIN_EMAIL ||
      userData?.role === 'admin' ||
      userData?.activeRole === 'admin';

    if (!isAdminUser) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', uid));
        if (adminSnap.exists()) isAdminUser = true;
      } catch {
        // Ignore if admin check fails
      }
    }

    const restoredUser: PublicUser = {
      id: uid,
      name: String(userData?.name || displayName),
      email: String(userData?.email || email),
      role: isAdminUser ? 'admin' : 'anggota',
      memberId: String(userData?.memberId || uid),
    };

    const activeRole = userData?.activeRole;
    const joinedAdminCode =
      typeof userData?.joinedAdminCode === 'string' ? userData.joinedAdminCode.trim() : '';

    if (activeRole === 'admin' && isAdminUser) {
      let adminCode = cached?.roomConnection?.adminCode || 'CSPR-7492';
      try {
        const secSnap = await getDoc(doc(db, 'treasurySecrets', 'admin'));
        if (secSnap.exists() && secSnap.data()?.adminCode) {
          adminCode = String(secSnap.data().adminCode);
        }
      } catch {
        // Fallback to cached adminCode if offline
      }
      return {
        token,
        user: restoredUser,
        roomConnection: {
          activeRole: 'admin',
          adminCode,
          revision: Date.now(),
        },
        disconnectNotice: null,
      };
    }

    if (activeRole === 'anggota' && joinedAdminCode) {
      try {
        const roomSnap = await getDoc(doc(db, 'roomCodes', joinedAdminCode));
        if (roomSnap.exists() && roomSnap.data()?.isActive === true) {
          return {
            token,
            user: restoredUser,
            roomConnection: {
              activeRole: 'anggota',
              adminCode: joinedAdminCode,
              revision: Date.now(),
            },
            disconnectNotice: null,
          };
        }
        return {
          token,
          user: restoredUser,
          roomConnection: null,
          disconnectNotice:
            'KodeAdmin telah diperbarui oleh Admin. Masukkan KodeAdmin terbaru untuk terhubung kembali.',
        };
      } catch {
        if (cached?.roomConnection?.activeRole === 'anggota') {
          return {
            token,
            user: restoredUser,
            roomConnection: cached.roomConnection,
            disconnectNotice: null,
          };
        }
      }
    }

    return {
      token,
      user: restoredUser,
      roomConnection: null,
      disconnectNotice: null,
    };
  } catch {
    if (cached?.user?.id === uid) {
      return {
        token,
        user: cached.user,
        roomConnection: cached.roomConnection ?? null,
        disconnectNotice: null,
      };
    }
    return {
      token,
      user: {
        id: uid,
        name: displayName,
        email,
        role: email === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : 'anggota',
        memberId: uid,
      },
      roomConnection: cached?.roomConnection ?? null,
      disconnectNotice: null,
    };
  }
}

export async function logoutSession(token: string | null): Promise<void> {
  demoActiveRole = null;
  if (token?.startsWith('firebase:')) {
    await signOut(auth).catch(() => {
      // ignore signOut errors
    });
  }
}

// ============================================================================
// UNIFIED API HANDLER (Routes /api/* to Firebase Firestore or Demo Sandbox)
// ============================================================================

async function syncTreasuryMemberCounts() {
  const membersSnap = await getDocs(collection(db, 'members'));
  const allMembers = membersSnap.docs.map((d) => d.data());
  const active = allMembers.filter((m) => m.status === 'aktif');
  const paid = active.filter((m) => m.hasPaidCurrentMonth === true).length;
  const configRef = doc(db, 'treasury', 'config');
  const configSnap = await getDoc(configRef);
  if (configSnap.exists()) {
    await updateDoc(configRef, {
      activeMemberCount: active.length,
      paidCount: paid,
      unpaidCount: Math.max(0, active.length - paid),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function dispatchApiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const token = options.token || '';
  const body = (options.body || {}) as Record<string, unknown>;

  if (token.startsWith('demo:')) {
    return handleDemoRequest<T>(path, method, token, body);
  }

  if (token.startsWith('firebase:')) {
    return handleFirebaseRequest<T>(path, method, body);
  }

  throw new ApiError('Sesi tidak ditemukan. Silakan masuk terlebih dahulu.', 401);
}

// --- DEMO SANDBOX HANDLER ---
function handleDemoRequest<T>(
  path: string,
  method: string,
  token: string,
  body: Record<string, unknown>,
): T {
  const baseRole: UserRole = token === 'demo:admin' ? 'admin' : 'anggota';
  const isAdmin = demoActiveRole === 'admin' && baseRole === 'admin';
  const currentUserName = baseRole === 'admin' ? 'Bima Pratama' : 'Andi Saputra';
  const currentMemberId = baseRole === 'admin' ? 'mem-admin' : 'mem-andi';
  const currentEmail = baseRole === 'admin' ? 'admin@casper.id' : 'andi@casper.id';

  if (path === '/api/room/select-role' && method === 'POST') {
    const selection = body.selection === 'admin' ? 'admin' : 'anggota';
    if (selection === 'admin') {
      if (baseRole !== 'admin') {
        throw new ApiError(
          'Akun demo Anggota tidak memiliki akses Admin. Gunakan tombol Admin Demo atau klaim dengan Kode Undangan.',
          403,
        );
      }
      demoActiveRole = 'admin';
      return {
        token,
        connection: {activeRole: 'admin', adminCode: demoDb.adminCode, revision: demoDb.revision},
      } as T;
    }

    const code = typeof body.adminCode === 'string' ? body.adminCode.trim().toUpperCase() : '';
    if (!code || code !== demoDb.adminCode) {
      throw new ApiError(
        `KodeAdmin tidak cocok (untuk uji coba demo gunakan: ${demoDb.adminCode}).`,
        403,
      );
    }
    demoActiveRole = 'anggota';
    return {
      token,
      connection: {activeRole: 'anggota', adminCode: demoDb.adminCode, revision: demoDb.revision},
    } as T;
  }

  if (path === '/api/room/rotate-code' && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat memperbarui KodeAdmin.', 403);
    demoDb.adminCode = randomCode('CSPR', 4);
    notifyDemoChange('KodeAdmin diperbarui');
    return {token, adminCode: demoDb.adminCode, revision: demoDb.revision} as T;
  }

  if (path === '/api/room/rotate-invite-code' && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat memperbarui Kode Undangan.', 403);
    demoDb.adminInviteCode = randomCode('ADM', 6);
    notifyDemoChange('Kode Undangan Admin diperbarui');
    return {adminInviteCode: demoDb.adminInviteCode} as T;
  }

  if (path === '/api/dashboard' && method === 'GET') {
    return buildDemoSummary(isAdmin) as T;
  }

  if (path === '/api/transactions' && method === 'GET') {
    const sorted = [...demoDb.transactions].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
    return {transactions: sorted} as T;
  }

  if (path === '/api/transactions' && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mencatat transaksi.', 403);
    const member = demoDb.members.find((m) => m.id === body.memberId) || null;
    const tx: Transaction = {
      id: makeId('tx'),
      type: body.type === 'expense' ? 'expense' : 'income',
      category: String(body.category || 'Lainnya'),
      description: String(body.description || ''),
      amount: Number(body.amount || 0),
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      receiptImage: typeof body.receiptImage === 'string' ? body.receiptImage : null,
      memberId: member ? member.id : null,
      memberName: member ? member.name : null,
      paymentSubmissionId: null,
      createdBy: currentUserName,
      createdAt: new Date().toISOString(),
    };
    demoDb.transactions.unshift(tx);
    notifyDemoChange(`Transaksi baru: ${tx.description}`);
    return {transaction: tx, revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/transactions/') && method === 'PUT') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengubah transaksi.', 403);
    const id = path.split('/').pop()!;
    const idx = demoDb.transactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new ApiError('Transaksi tidak ditemukan.', 404);
    const member = demoDb.members.find((m) => m.id === body.memberId) || null;
    demoDb.transactions[idx] = {
      ...demoDb.transactions[idx],
      type: body.type === 'expense' ? 'expense' : 'income',
      category: String(body.category || demoDb.transactions[idx].category),
      description: String(body.description || demoDb.transactions[idx].description),
      amount: Number(body.amount || demoDb.transactions[idx].amount),
      date: String(body.date || demoDb.transactions[idx].date),
      receiptImage:
        body.receiptImage !== undefined
          ? (body.receiptImage as string | null)
          : demoDb.transactions[idx].receiptImage,
      memberId: member ? member.id : null,
      memberName: member ? member.name : null,
    };
    notifyDemoChange('Transaksi diperbarui');
    return {transaction: demoDb.transactions[idx], revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/transactions/') && method === 'DELETE') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat menghapus transaksi.', 403);
    const id = path.split('/').pop()!;
    demoDb.transactions = demoDb.transactions.filter((t) => t.id !== id);
    notifyDemoChange('Transaksi dihapus');
    return {success: true, revision: demoDb.revision} as T;
  }

  if (path === '/api/members' && method === 'GET') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengakses daftar anggota.', 403);
    return {members: demoDb.members} as T;
  }

  if (path === '/api/members' && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat menambah anggota.', 403);
    const m: MemberPaymentSummary = {
      id: makeId('mem'),
      name: String(body.name || ''),
      email: String(body.email || ''),
      phone: String(body.phone || '-'),
      division: String(body.division || 'Anggota Casper'),
      joinedAt: new Date().toISOString().slice(0, 10),
      status: body.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      hasPaidCurrentMonth: false,
      hasPendingCurrentMonth: false,
      lastPaidAt: null,
    };
    demoDb.members.push(m);
    notifyDemoChange(`Anggota baru: ${m.name}`);
    return {member: m, revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/members/') && method === 'PUT') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengubah data anggota.', 403);
    const id = path.split('/').pop()!;
    const idx = demoDb.members.findIndex((m) => m.id === id);
    if (idx === -1) throw new ApiError('Anggota tidak ditemukan.', 404);
    demoDb.members[idx] = {
      ...demoDb.members[idx],
      name: String(body.name || demoDb.members[idx].name),
      email: String(body.email || demoDb.members[idx].email),
      phone: String(body.phone || demoDb.members[idx].phone),
      division: String(body.division || demoDb.members[idx].division),
      status: (body.status as MemberStatus) || demoDb.members[idx].status,
    };
    notifyDemoChange('Data anggota diperbarui');
    return {member: demoDb.members[idx], revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/members/') && method === 'DELETE') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat menghapus anggota.', 403);
    const id = path.split('/').pop()!;
    demoDb.members = demoDb.members.filter((m) => m.id !== id);
    notifyDemoChange('Anggota dihapus');
    return {success: true, revision: demoDb.revision} as T;
  }

  if (path === '/api/payments' && method === 'GET') {
    const list = isAdmin
      ? demoDb.payments
      : demoDb.payments.filter((p) => p.memberId === currentMemberId);
    return {payments: [...list].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))} as T;
  }

  if (path === '/api/payments' && method === 'POST') {
    const pm = demoDb.paymentMethods.find((m) => m.id === body.methodId);
    if (!pm) throw new ApiError('Metode pembayaran tidak ditemukan.', 400);
    const payment: PaymentSubmission = {
      id: makeId('pay'),
      memberId: currentMemberId,
      memberName: currentUserName,
      memberEmail: currentEmail,
      methodId: pm.id,
      methodName: pm.name,
      amount: Number(body.amount || demoDb.settings.monthlyDueAmount),
      period: String(body.period || demoDb.settings.currentPeriod),
      note: String(body.note || ''),
      proofImage: String(body.proofImage || ''),
      status: 'pending',
      adminNote: null,
      submittedAt: new Date().toISOString(),
      verifiedAt: null,
      verifiedBy: null,
    };
    demoDb.payments.unshift(payment);
    const mem = demoDb.members.find((m) => m.id === currentMemberId);
    if (mem) mem.hasPendingCurrentMonth = true;
    notifyDemoChange(`Pengajuan pembayaran baru dari ${currentUserName}`);
    return {payment, revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/payments/') && path.endsWith('/verify') && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat memverifikasi pembayaran.', 403);
    const parts = path.split('/');
    const id = parts[3];
    const pay = demoDb.payments.find((p) => p.id === id);
    if (!pay) throw new ApiError('Pengajuan pembayaran tidak ditemukan.', 404);
    const action = body.action === 'reject' ? 'reject' : 'approve';
    const nowIso = new Date().toISOString();
    pay.status = action === 'approve' ? 'approved' : 'rejected';
    pay.adminNote = typeof body.adminNote === 'string' ? body.adminNote : null;
    pay.verifiedAt = nowIso;
    pay.verifiedBy = currentUserName;

    const mem = demoDb.members.find((m) => m.id === pay.memberId);
    if (mem) {
      mem.hasPendingCurrentMonth = false;
      if (action === 'approve') {
        mem.hasPaidCurrentMonth = true;
        mem.lastPaidAt = nowIso;
      }
    }

    if (action === 'approve') {
      demoDb.transactions.unshift({
        id: `tx-${pay.id}`,
        type: 'income',
        category: 'Iuran Kas',
        description: `Iuran kas ${pay.period} — ${pay.memberName}`,
        amount: pay.amount,
        date: nowIso.slice(0, 10),
        receiptImage: pay.proofImage,
        memberId: pay.memberId,
        memberName: pay.memberName,
        paymentSubmissionId: pay.id,
        createdBy: currentUserName,
        createdAt: nowIso,
      });
    }

    notifyDemoChange(
      action === 'approve' ? `Pembayaran ${pay.memberName} disetujui` : `Pembayaran ${pay.memberName} ditolak`,
    );
    return {payment: pay, revision: demoDb.revision} as T;
  }

  if (path === '/api/payment-methods' && method === 'GET') {
    const methods = isAdmin
      ? demoDb.paymentMethods
      : demoDb.paymentMethods.filter((m) => m.isActive);
    return {
      paymentMethods: methods,
      monthlyDueAmount: demoDb.settings.monthlyDueAmount,
      currentPeriod: demoDb.settings.currentPeriod,
    } as T;
  }

  if (path === '/api/payment-methods' && method === 'POST') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengelola metode pembayaran.', 403);
    const pm: PaymentMethod = {
      id: makeId('pm'),
      name: String(body.name || ''),
      type: (body.type as PaymentMethodType) || 'bank',
      accountNumber: String(body.accountNumber || 'QRIS Digital'),
      accountHolder: String(body.accountHolder || ''),
      qrisImage: typeof body.qrisImage === 'string' ? body.qrisImage : null,
      instructions: String(body.instructions || ''),
      isActive: body.isActive !== false,
    };
    demoDb.paymentMethods.push(pm);
    notifyDemoChange(`Metode pembayaran ditambahkan: ${pm.name}`);
    return {paymentMethod: pm, revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/payment-methods/') && method === 'PUT') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengubah metode pembayaran.', 403);
    const id = path.split('/').pop()!;
    const idx = demoDb.paymentMethods.findIndex((m) => m.id === id);
    if (idx === -1) throw new ApiError('Metode pembayaran tidak ditemukan.', 404);
    demoDb.paymentMethods[idx] = {
      ...demoDb.paymentMethods[idx],
      ...(body.name !== undefined ? {name: String(body.name)} : {}),
      ...(body.type !== undefined ? {type: body.type as PaymentMethodType} : {}),
      ...(body.accountNumber !== undefined ? {accountNumber: String(body.accountNumber)} : {}),
      ...(body.accountHolder !== undefined ? {accountHolder: String(body.accountHolder)} : {}),
      ...(body.instructions !== undefined ? {instructions: String(body.instructions)} : {}),
      ...(body.qrisImage !== undefined ? {qrisImage: body.qrisImage as string | null} : {}),
      ...(body.isActive !== undefined ? {isActive: Boolean(body.isActive)} : {}),
    };
    notifyDemoChange('Metode pembayaran diperbarui');
    return {paymentMethod: demoDb.paymentMethods[idx], revision: demoDb.revision} as T;
  }

  if (path.startsWith('/api/payment-methods/') && method === 'DELETE') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat menghapus metode pembayaran.', 403);
    const id = path.split('/').pop()!;
    demoDb.paymentMethods = demoDb.paymentMethods.filter((m) => m.id !== id);
    notifyDemoChange('Metode pembayaran dihapus');
    return {success: true, revision: demoDb.revision} as T;
  }

  if (path === '/api/settings' && method === 'GET') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengakses pengaturan.', 403);
    return {
      settings: demoDb.settings,
      paymentMethods: demoDb.paymentMethods,
      adminCode: demoDb.adminCode,
      adminInviteCode: demoDb.adminInviteCode,
    } as T;
  }

  if (path === '/api/settings' && method === 'PUT') {
    if (!isAdmin) throw new ApiError('Hanya Admin yang dapat mengubah pengaturan.', 403);
    demoDb.settings = {
      communityName: String(body.communityName || demoDb.settings.communityName),
      monthlyDueAmount: Number(body.monthlyDueAmount || demoDb.settings.monthlyDueAmount),
      currentPeriod: String(body.currentPeriod || demoDb.settings.currentPeriod),
      dueDayOfMonth: Number(body.dueDayOfMonth || demoDb.settings.dueDayOfMonth),
    };
    notifyDemoChange('Pengaturan kas diperbarui');
    return {settings: demoDb.settings, revision: demoDb.revision} as T;
  }

  throw new ApiError('Endpoint tidak ditemukan.', 404);
}

// --- FIREBASE FIRESTORE HANDLER ---
async function handleFirebaseRequest<T>(
  path: string,
  method: string,
  body: Record<string, unknown>,
): Promise<T> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new ApiError('Sesi Google Anda berakhir. Silakan masuk kembali.', 401);
  }
  const uid = fbUser.uid;
  const email = fbUser.email.toLowerCase();
  const displayName = (fbUser.displayName || email.split('@')[0] || 'Pengguna').trim();

  const userRef = doc(db, 'users', uid);
  let userData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(userRef);
    userData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const isUserAdmin =
    email === BOOTSTRAP_ADMIN_EMAIL || userData?.role === 'admin' || userData?.activeRole === 'admin';
  const isAdminSession = userData?.activeRole === 'admin';

  // --- ROLE & KODEADMIN CONNECTION ---
  if (path === '/api/room/select-role' && method === 'POST') {
    const selection = body.selection === 'admin' ? 'admin' : 'anggota';

    if (selection === 'admin') {
      const inviteCode =
        typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : '';

      let hasAdminAccess = email === BOOTSTRAP_ADMIN_EMAIL;
      if (!hasAdminAccess) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          hasAdminAccess = adminSnap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `admins/${uid}`);
        }
      }

      if (!hasAdminAccess) {
        if (!inviteCode) {
          throw new ApiError(
            'Akun Anda terdaftar sebagai Anggota. Masukkan Kode Undangan Admin untuk mendaftar sebagai pengurus Admin, atau pilih Saya Anggota.',
            403,
          );
        }
        try {
          const inviteSnap = await getDoc(doc(db, 'inviteCodes', inviteCode));
          if (!inviteSnap.exists() || inviteSnap.data()?.isActive !== true) {
            throw new ApiError('Kode Undangan Admin tidak valid atau sudah kedaluwarsa.', 403);
          }
          await setDoc(doc(db, 'admins', uid), {
            uid,
            name: displayName,
            email,
            claimType: 'invite',
            inviteCode,
            createdAt: serverTimestamp(),
          });
          hasAdminAccess = true;
        } catch (err) {
          if (err instanceof ApiError) throw err;
          handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
        }
      }

      await seedInitialFirestoreTreasury(uid, displayName, email);
      let adminCode = 'CSPR-7492';
      try {
        const secSnap = await getDoc(doc(db, 'treasurySecrets', 'admin'));
        if (secSnap.exists()) {
          adminCode = String(secSnap.data().adminCode || adminCode);
        }
        await updateDoc(userRef, {
          role: 'admin',
          activeRole: 'admin',
          joinedAdminCode: adminCode,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }

      return {
        token: `firebase:${uid}`,
        connection: {
          activeRole: 'admin',
          adminCode,
          revision: Date.now(),
        } satisfies RoomConnection,
      } as T;
    }

    // selection === 'anggota'
    const submittedCode =
      typeof body.adminCode === 'string' ? body.adminCode.trim().toUpperCase() : '';
    if (!submittedCode || !/^[a-zA-Z0-9_\-]+$/.test(submittedCode)) {
      throw new ApiError('Masukkan KodeAdmin yang valid dari bendahara.', 400);
    }

    try {
      const roomSnap = await getDoc(doc(db, 'roomCodes', submittedCode));
      if (!roomSnap.exists() || roomSnap.data()?.isActive !== true) {
        throw new ApiError(
          'KodeAdmin tidak ditemukan atau sudah tidak aktif. Minta kode terbaru kepada Admin.',
          403,
        );
      }

      await updateDoc(userRef, {
        activeRole: 'anggota',
        joinedAdminCode: submittedCode,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }

    return {
      token: `firebase:${uid}`,
      connection: {
        activeRole: 'anggota',
        adminCode: submittedCode,
        revision: Date.now(),
      } satisfies RoomConnection,
    } as T;
  }

  if (path === '/api/room/rotate-code' && method === 'POST') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat memperbarui KodeAdmin.', 403);
    const newCode = randomCode('CSPR', 4);
    try {
      const secRef = doc(db, 'treasurySecrets', 'admin');
      const secSnap = await getDoc(secRef);
      const oldCode = secSnap.exists() ? String(secSnap.data().adminCode || '') : '';

      const batch = writeBatch(db);
      if (oldCode && oldCode !== newCode) {
        batch.set(doc(db, 'roomCodes', oldCode), {
          code: oldCode,
          isActive: false,
          createdByUid: uid,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'roomCodes', newCode), {
        code: newCode,
        isActive: true,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
      batch.update(secRef, {
        adminCode: newCode,
        updatedAt: serverTimestamp(),
      });
      batch.update(userRef, {
        joinedAdminCode: newCode,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return {token: `firebase:${uid}`, adminCode: newCode, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'treasurySecrets/admin');
    }
  }

  if (path === '/api/room/rotate-invite-code' && method === 'POST') {
    if (!isAdminSession) {
      throw new ApiError('Hanya Admin yang dapat memperbarui Kode Undangan Admin.', 403);
    }
    const newInvite = randomCode('ADM', 6);
    try {
      const secRef = doc(db, 'treasurySecrets', 'admin');
      const secSnap = await getDoc(secRef);
      const oldInvite = secSnap.exists() ? String(secSnap.data().adminInviteCode || '') : '';

      const batch = writeBatch(db);
      if (oldInvite && oldInvite !== newInvite) {
        batch.set(doc(db, 'inviteCodes', oldInvite), {
          code: oldInvite,
          isActive: false,
          createdByUid: uid,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'inviteCodes', newInvite), {
        code: newInvite,
        isActive: true,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
      batch.update(secRef, {
        adminInviteCode: newInvite,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return {adminInviteCode: newInvite} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'inviteCodes');
    }
  }

  // --- DASHBOARD ---
  if (path === '/api/dashboard' && method === 'GET') {
    try {
      const [configSnap, txSnap] = await Promise.all([
        getDoc(doc(db, 'treasury', 'config')),
        getDocs(query(collection(db, 'transactions'), where('communityId', '==', 'casper'))),
      ]);

      const cfg = configSnap.exists()
        ? configSnap.data()
        : {
            communityName: 'Casper',
            monthlyDueAmount: 50000,
            currentPeriod: '2026-11',
            dueDayOfMonth: 10,
            activeMemberCount: 1,
            paidCount: 0,
            unpaidCount: 1,
          };

      const txs: Transaction[] = txSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            type: (data.type === 'expense' ? 'expense' : 'income') as TransactionType,
            category: String(data.category || ''),
            description: String(data.description || ''),
            amount: Number(data.amount || 0),
            date: String(data.date || ''),
            receiptImage: (data.receiptImage as string | null) ?? null,
            memberId: (data.memberId as string | null) ?? null,
            memberName: (data.memberName as string | null) ?? null,
            paymentSubmissionId: (data.paymentSubmissionId as string | null) ?? null,
            createdBy: String(data.createdBy || ''),
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const totalIncome = txs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const totalExpense = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

      let memberStatuses: MemberPaymentSummary[] | undefined;
      let pendingPaymentsCount = 0;
      let activeMemberCount = Number(cfg.activeMemberCount || 0);
      let paidCount = Number(cfg.paidCount || 0);
      let unpaidCount = Number(cfg.unpaidCount || 0);

      if (isAdminSession) {
        const [memSnap, paySnap] = await Promise.all([
          getDocs(collection(db, 'members')),
          getDocs(collection(db, 'payments')),
        ]);
        memberStatuses = memSnap.docs.map((d) => {
          const m = d.data();
          return {
            id: String(m.id || d.id),
            name: String(m.name || ''),
            email: String(m.email || ''),
            phone: String(m.phone || '-'),
            division: String(m.division || ''),
            joinedAt: String(m.joinedAt || ''),
            status: m.status === 'nonaktif' ? 'nonaktif' : 'aktif',
            hasPaidCurrentMonth: Boolean(m.hasPaidCurrentMonth),
            hasPendingCurrentMonth: Boolean(m.hasPendingCurrentMonth),
            lastPaidAt: (m.lastPaidAt as string | null) ?? null,
          };
        });
        const activeList = memberStatuses.filter((m) => m.status === 'aktif');
        activeMemberCount = activeList.length;
        paidCount = activeList.filter((m) => m.hasPaidCurrentMonth).length;
        unpaidCount = Math.max(0, activeMemberCount - paidCount);
        pendingPaymentsCount = paySnap.docs.filter((d) => d.data().status === 'pending').length;
      }

      const summary: DashboardSummary = {
        balance: totalIncome - totalExpense,
        totalIncome,
        totalExpense,
        monthlyDueAmount: Number(cfg.monthlyDueAmount || 50000),
        currentPeriod: String(cfg.currentPeriod || '2026-11'),
        dueDayOfMonth: Number(cfg.dueDayOfMonth || 10),
        activeMemberCount,
        paidCount,
        unpaidCount,
        pendingPaymentsCount,
        revision: Date.now(),
        recentTransactions: txs.slice(0, 6),
        ...(memberStatuses ? {memberStatuses} : {}),
      };
      return summary as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'treasury/config');
    }
  }

  // --- TRANSACTIONS ---
  if (path === '/api/transactions' && method === 'GET') {
    try {
      const snap = await getDocs(
        query(collection(db, 'transactions'), where('communityId', '==', 'casper')),
      );
      const list: Transaction[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            type: (data.type === 'expense' ? 'expense' : 'income') as TransactionType,
            category: String(data.category || ''),
            description: String(data.description || ''),
            amount: Number(data.amount || 0),
            date: String(data.date || ''),
            receiptImage: (data.receiptImage as string | null) ?? null,
            memberId: (data.memberId as string | null) ?? null,
            memberName: (data.memberName as string | null) ?? null,
            paymentSubmissionId: (data.paymentSubmissionId as string | null) ?? null,
            createdBy: String(data.createdBy || ''),
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      return {transactions: list} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'transactions');
    }
  }

  if (path === '/api/transactions' && method === 'POST') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mencatat transaksi.', 403);
    const id = makeId('tx');
    try {
      let memberName: string | null = null;
      const memberId = typeof body.memberId === 'string' && body.memberId ? body.memberId : null;
      if (memberId) {
        const memSnap = await getDoc(doc(db, 'members', memberId));
        if (memSnap.exists()) memberName = String(memSnap.data().name || '');
      }
      const now = serverTimestamp();
      await setDoc(doc(db, 'transactions', id), {
        id,
        communityId: 'casper',
        type: body.type === 'expense' ? 'expense' : 'income',
        category: String(body.category || 'Lainnya'),
        description: String(body.description || ''),
        amount: Number(body.amount || 0),
        date: String(body.date || new Date().toISOString().slice(0, 10)),
        receiptImage: typeof body.receiptImage === 'string' ? body.receiptImage : null,
        memberId,
        memberName,
        paymentSubmissionId: null,
        createdBy: displayName,
        createdByUid: uid,
        createdAt: now,
        updatedAt: now,
      });
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
    }
  }

  if (path.startsWith('/api/transactions/') && method === 'PUT') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengubah transaksi.', 403);
    const id = path.split('/').pop()!;
    try {
      let memberName: string | null = null;
      const memberId = typeof body.memberId === 'string' && body.memberId ? body.memberId : null;
      if (memberId) {
        const memSnap = await getDoc(doc(db, 'members', memberId));
        if (memSnap.exists()) memberName = String(memSnap.data().name || '');
      }
      await updateDoc(doc(db, 'transactions', id), {
        type: body.type === 'expense' ? 'expense' : 'income',
        category: String(body.category || ''),
        description: String(body.description || ''),
        amount: Number(body.amount || 0),
        date: String(body.date || ''),
        receiptImage: typeof body.receiptImage === 'string' ? body.receiptImage : null,
        memberId,
        memberName,
        updatedAt: serverTimestamp(),
      });
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${id}`);
    }
  }

  if (path.startsWith('/api/transactions/') && method === 'DELETE') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat menghapus transaksi.', 403);
    const id = path.split('/').pop()!;
    try {
      await deleteDoc(doc(db, 'transactions', id));
      return {success: true, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `transactions/${id}`);
    }
  }

  // --- MEMBERS ---
  if (path === '/api/members' && method === 'GET') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengakses data anggota.', 403);
    try {
      const snap = await getDocs(collection(db, 'members'));
      const members: MemberPaymentSummary[] = snap.docs.map((d) => {
        const m = d.data();
        return {
          id: String(m.id || d.id),
          name: String(m.name || ''),
          email: String(m.email || ''),
          phone: String(m.phone || '-'),
          division: String(m.division || ''),
          joinedAt: String(m.joinedAt || ''),
          status: m.status === 'nonaktif' ? 'nonaktif' : 'aktif',
          hasPaidCurrentMonth: Boolean(m.hasPaidCurrentMonth),
          hasPendingCurrentMonth: Boolean(m.hasPendingCurrentMonth),
          lastPaidAt: (m.lastPaidAt as string | null) ?? null,
        };
      });
      return {members} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'members');
    }
  }

  if (path === '/api/members' && method === 'POST') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat menambah anggota.', 403);
    const id = makeId('mem');
    try {
      const now = serverTimestamp();
      await setDoc(doc(db, 'members', id), {
        id,
        uid: '',
        name: String(body.name || ''),
        email: String(body.email || '').trim().toLowerCase(),
        phone: String(body.phone || '-'),
        division: String(body.division || 'Anggota Casper'),
        joinedAt: new Date().toISOString().slice(0, 10),
        status: body.status === 'nonaktif' ? 'nonaktif' : 'aktif',
        hasPaidCurrentMonth: false,
        hasPendingCurrentMonth: false,
        lastPaidAt: null,
        createdAt: now,
        updatedAt: now,
      });
      await syncTreasuryMemberCounts();
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `members/${id}`);
    }
  }

  if (path.startsWith('/api/members/') && method === 'PUT') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengubah data anggota.', 403);
    const id = path.split('/').pop()!;
    try {
      await updateDoc(doc(db, 'members', id), {
        name: String(body.name || ''),
        email: String(body.email || '').trim().toLowerCase(),
        phone: String(body.phone || '-'),
        division: String(body.division || ''),
        status: body.status === 'nonaktif' ? 'nonaktif' : 'aktif',
        updatedAt: serverTimestamp(),
      });
      await syncTreasuryMemberCounts();
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
    }
  }

  if (path.startsWith('/api/members/') && method === 'DELETE') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat menghapus anggota.', 403);
    const id = path.split('/').pop()!;
    try {
      await deleteDoc(doc(db, 'members', id));
      await syncTreasuryMemberCounts();
      return {success: true, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `members/${id}`);
    }
  }

  // --- PAYMENTS ---
  if (path === '/api/payments' && method === 'GET') {
    try {
      const q = isAdminSession
        ? collection(db, 'payments')
        : query(collection(db, 'payments'), where('uid', '==', uid));
      const snap = await getDocs(q);
      const payments: PaymentSubmission[] = snap.docs
        .map((d) => {
          const p = d.data();
          return {
            id: String(p.id || d.id),
            memberId: String(p.memberId || ''),
            memberName: String(p.memberName || ''),
            memberEmail: String(p.memberEmail || ''),
            methodId: String(p.methodId || ''),
            methodName: String(p.methodName || ''),
            amount: Number(p.amount || 0),
            period: String(p.period || ''),
            note: String(p.note || ''),
            proofImage: String(p.proofImage || ''),
            status: (p.status as PaymentSubmission['status']) || 'pending',
            adminNote: (p.adminNote as string | null) ?? null,
            submittedAt: String(p.submittedAt || toIso(p.createdAt)),
            verifiedAt: (p.verifiedAt as string | null) ?? null,
            verifiedBy: (p.verifiedBy as string | null) ?? null,
          };
        })
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      return {payments} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'payments');
    }
  }

  if (path === '/api/payments' && method === 'POST') {
    const id = makeId('pay');
    const methodId = String(body.methodId || '');
    try {
      const pmSnap = await getDoc(doc(db, 'paymentMethods', methodId));
      if (!pmSnap.exists()) {
        throw new ApiError('Metode pembayaran tidak ditemukan.', 400);
      }
      const pmName = String(pmSnap.data().name || '');
      const nowIso = new Date().toISOString();
      const now = serverTimestamp();

      await setDoc(doc(db, 'payments', id), {
        id,
        uid,
        memberId: uid,
        memberName: String(userData?.name || displayName),
        memberEmail: email,
        methodId,
        methodName: pmName,
        amount: Number(body.amount || 0),
        period: String(body.period || '2026-11'),
        note: String(body.note || ''),
        proofImage: String(body.proofImage || ''),
        status: 'pending',
        adminNote: null,
        submittedAt: nowIso,
        verifiedAt: null,
        verifiedBy: null,
        createdAt: now,
        updatedAt: now,
      });
      return {id, revision: Date.now()} as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      handleFirestoreError(err, OperationType.CREATE, `payments/${id}`);
    }
  }

  if (path.startsWith('/api/payments/') && path.endsWith('/verify') && method === 'POST') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat memverifikasi pembayaran.', 403);
    const id = path.split('/')[3];
    const action = body.action === 'reject' ? 'reject' : 'approve';
    try {
      const payRef = doc(db, 'payments', id);
      const paySnap = await getDoc(payRef);
      if (!paySnap.exists()) throw new ApiError('Pengajuan pembayaran tidak ditemukan.', 404);
      const p = paySnap.data();
      if (p.status !== 'pending') {
        throw new ApiError('Pembayaran ini sudah diverifikasi sebelumnya.', 400);
      }

      const nowIso = new Date().toISOString();
      const now = serverTimestamp();
      const batch = writeBatch(db);

      batch.update(payRef, {
        status: action === 'approve' ? 'approved' : 'rejected',
        adminNote: typeof body.adminNote === 'string' && body.adminNote ? body.adminNote : null,
        verifiedAt: nowIso,
        verifiedBy: displayName,
        updatedAt: now,
      });

      const memberId = String(p.memberId || '');
      if (memberId) {
        const memRef = doc(db, 'members', memberId);
        const memSnap = await getDoc(memRef);
        if (memSnap.exists()) {
          batch.update(memRef, {
            hasPendingCurrentMonth: false,
            ...(action === 'approve' ? {hasPaidCurrentMonth: true, lastPaidAt: nowIso} : {}),
            updatedAt: now,
          });
        }
      }

      if (action === 'approve') {
        const txId = `tx-${id}`;
        batch.set(doc(db, 'transactions', txId), {
          id: txId,
          communityId: 'casper',
          type: 'income',
          category: 'Iuran Kas',
          description: `Iuran kas ${p.period} — ${p.memberName}`,
          amount: Number(p.amount || 0),
          date: nowIso.slice(0, 10),
          receiptImage: String(p.proofImage || ''),
          memberId: memberId || null,
          memberName: String(p.memberName || ''),
          paymentSubmissionId: id,
          createdBy: displayName,
          createdByUid: uid,
          createdAt: now,
          updatedAt: now,
        });
      }

      await batch.commit();
      await syncTreasuryMemberCounts();
      return {id, revision: Date.now()} as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `payments/${id}`);
    }
  }

  // --- PAYMENT METHODS ---
  if (path === '/api/payment-methods' && method === 'GET') {
    try {
      const [pmSnap, cfgSnap] = await Promise.all([
        getDocs(query(collection(db, 'paymentMethods'), where('communityId', '==', 'casper'))),
        getDoc(doc(db, 'treasury', 'config')),
      ]);
      const allMethods: PaymentMethod[] = pmSnap.docs.map((d) => {
        const m = d.data();
        return {
          id: String(m.id || d.id),
          name: String(m.name || ''),
          type: (m.type as PaymentMethodType) || 'bank',
          accountNumber: String(m.accountNumber || ''),
          accountHolder: String(m.accountHolder || ''),
          qrisImage: (m.qrisImage as string | null) ?? null,
          instructions: String(m.instructions || ''),
          isActive: Boolean(m.isActive),
        };
      });
      const cfg = cfgSnap.exists() ? cfgSnap.data() : {};
      return {
        paymentMethods: isAdminSession ? allMethods : allMethods.filter((m) => m.isActive),
        monthlyDueAmount: Number(cfg.monthlyDueAmount || 50000),
        currentPeriod: String(cfg.currentPeriod || '2026-11'),
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'paymentMethods');
    }
  }

  if (path === '/api/payment-methods' && method === 'POST') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat menambah metode pembayaran.', 403);
    const id = makeId('pm');
    try {
      const now = serverTimestamp();
      await setDoc(doc(db, 'paymentMethods', id), {
        id,
        communityId: 'casper',
        name: String(body.name || ''),
        type: (body.type as PaymentMethodType) || 'bank',
        accountNumber: String(body.accountNumber || 'QRIS Digital'),
        accountHolder: String(body.accountHolder || ''),
        qrisImage: typeof body.qrisImage === 'string' ? body.qrisImage : null,
        instructions: String(body.instructions || ''),
        isActive: body.isActive !== false,
        createdAt: now,
        updatedAt: now,
      });
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `paymentMethods/${id}`);
    }
  }

  if (path.startsWith('/api/payment-methods/') && method === 'PUT') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengubah metode pembayaran.', 403);
    const id = path.split('/').pop()!;
    try {
      const updates: Record<string, unknown> = {updatedAt: serverTimestamp()};
      if (body.name !== undefined) updates.name = String(body.name);
      if (body.type !== undefined) updates.type = body.type;
      if (body.accountNumber !== undefined) updates.accountNumber = String(body.accountNumber || 'QRIS Digital');
      if (body.accountHolder !== undefined) updates.accountHolder = String(body.accountHolder);
      if (body.instructions !== undefined) updates.instructions = String(body.instructions);
      if (body.qrisImage !== undefined) updates.qrisImage = body.qrisImage;
      if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
      await updateDoc(doc(db, 'paymentMethods', id), updates);
      return {id, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paymentMethods/${id}`);
    }
  }

  if (path.startsWith('/api/payment-methods/') && method === 'DELETE') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat menghapus metode pembayaran.', 403);
    const id = path.split('/').pop()!;
    try {
      await deleteDoc(doc(db, 'paymentMethods', id));
      return {success: true, revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `paymentMethods/${id}`);
    }
  }

  // --- SETTINGS ---
  if (path === '/api/settings' && method === 'GET') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengakses pengaturan.', 403);
    try {
      const [cfgSnap, secSnap, pmSnap] = await Promise.all([
        getDoc(doc(db, 'treasury', 'config')),
        getDoc(doc(db, 'treasurySecrets', 'admin')),
        getDocs(query(collection(db, 'paymentMethods'), where('communityId', '==', 'casper'))),
      ]);
      const cfg = cfgSnap.exists() ? cfgSnap.data() : {};
      const sec = secSnap.exists() ? secSnap.data() : {};
      const paymentMethods: PaymentMethod[] = pmSnap.docs.map((d) => {
        const m = d.data();
        return {
          id: String(m.id || d.id),
          name: String(m.name || ''),
          type: (m.type as PaymentMethodType) || 'bank',
          accountNumber: String(m.accountNumber || ''),
          accountHolder: String(m.accountHolder || ''),
          qrisImage: (m.qrisImage as string | null) ?? null,
          instructions: String(m.instructions || ''),
          isActive: Boolean(m.isActive),
        };
      });
      return {
        settings: {
          communityName: String(cfg.communityName || 'Casper'),
          monthlyDueAmount: Number(cfg.monthlyDueAmount || 50000),
          currentPeriod: String(cfg.currentPeriod || '2026-11'),
          dueDayOfMonth: Number(cfg.dueDayOfMonth || 10),
        },
        paymentMethods,
        adminCode: String(sec.adminCode || ''),
        adminInviteCode: String(sec.adminInviteCode || ''),
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'treasury/config');
    }
  }

  if (path === '/api/settings' && method === 'PUT') {
    if (!isAdminSession) throw new ApiError('Hanya Admin yang dapat mengubah pengaturan.', 403);
    try {
      await updateDoc(doc(db, 'treasury', 'config'), {
        communityName: String(body.communityName || 'Casper'),
        monthlyDueAmount: Number(body.monthlyDueAmount || 50000),
        currentPeriod: String(body.currentPeriod || '2026-11'),
        dueDayOfMonth: Number(body.dueDayOfMonth || 10),
        updatedAt: serverTimestamp(),
      });
      return {revision: Date.now()} as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'treasury/config');
    }
  }

  if (isUserAdmin === false && path.startsWith('/api/')) {
    throw new ApiError('Akses ditolak.', 403);
  }
  throw new ApiError('Endpoint tidak ditemukan.', 404);
}

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Member,
  MemberPaymentSummary,
  PaymentMethod,
  PaymentSubmission,
  PublicUser,
  Transaction,
  TreasurySettings,
  UserRole,
} from '../src/types.ts';
import {hashPassword} from './auth.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
  passwordSalt: string;
}

export interface DatabaseSchema {
  adminCode: string;
  adminInviteCode: string;
  customAdminClaimed: boolean;
  revision: number;
  settings: TreasurySettings;
  users: StoredUser[];
  members: Member[];
  paymentMethods: PaymentMethod[];
  transactions: Transaction[];
  paymentSubmissions: PaymentSubmission[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'casper-db.json');

export function generateAdminCode(): string {
  return `CSPR-${crypto.randomInt(1000, 9999)}`;
}

export function generateAdminInviteCode(): string {
  return `ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function createSeedDatabase(): DatabaseSchema {
  const adminCreds = hashPassword('casperadmin');
  const memberCreds = hashPassword('casperanggota');
  const defaultMemberCreds = hashPassword('casper123');

  const members: Member[] = [
    {
      id: 'mem-1',
      name: 'Rizky Pratama',
      email: 'admin@casper.id',
      phone: '0812-3456-7890',
      division: 'Bendahara & Pengurus Inti',
      joinedAt: '2025-01-12',
      status: 'aktif',
    },
    {
      id: 'mem-2',
      name: 'Andi Saputra',
      email: 'andi@casper.id',
      phone: '0813-9821-4401',
      division: 'Divisi Kreatif & Desain',
      joinedAt: '2025-02-04',
      status: 'aktif',
    },
    {
      id: 'mem-3',
      name: 'Siti Rahmawati',
      email: 'siti@casper.id',
      phone: '0856-4410-2219',
      division: 'Divisi Acara',
      joinedAt: '2025-01-18',
      status: 'aktif',
    },
    {
      id: 'mem-4',
      name: 'Budi Santoso',
      email: 'budi@casper.id',
      phone: '0811-7723-9104',
      division: 'Divisi Logistik',
      joinedAt: '2025-03-09',
      status: 'aktif',
    },
    {
      id: 'mem-5',
      name: 'Dewi Lestari',
      email: 'dewi@casper.id',
      phone: '0821-8890-3321',
      division: 'Divisi Humas',
      joinedAt: '2025-04-15',
      status: 'aktif',
    },
    {
      id: 'mem-6',
      name: 'Fajar Nugroho',
      email: 'fajar@casper.id',
      phone: '0819-3301-8872',
      division: 'Divisi Dokumentasi',
      joinedAt: '2025-05-20',
      status: 'aktif',
    },
    {
      id: 'mem-7',
      name: 'Nadia Putri',
      email: 'nadia@casper.id',
      phone: '0878-1129-5503',
      division: 'Divisi Kreatif & Desain',
      joinedAt: '2025-06-11',
      status: 'aktif',
    },
    {
      id: 'mem-8',
      name: 'Dimas Anggara',
      email: 'dimas@casper.id',
      phone: '0812-9004-7182',
      division: 'Divisi Olahraga',
      joinedAt: '2025-08-03',
      status: 'aktif',
    },
  ];

  const users: StoredUser[] = [
    {
      id: 'usr-admin',
      name: 'Rizky Pratama',
      email: 'admin@casper.id',
      role: 'admin',
      memberId: 'mem-1',
      passwordHash: adminCreds.hash,
      passwordSalt: adminCreds.salt,
    },
    {
      id: 'usr-andi',
      name: 'Andi Saputra',
      email: 'andi@casper.id',
      role: 'anggota',
      memberId: 'mem-2',
      passwordHash: memberCreds.hash,
      passwordSalt: memberCreds.salt,
    },
    ...members
      .filter((m) => m.id !== 'mem-1' && m.id !== 'mem-2')
      .map((m) => ({
        id: `usr-${m.id}`,
        name: m.name,
        email: m.email,
        role: 'anggota' as UserRole,
        memberId: m.id,
        passwordHash: defaultMemberCreds.hash,
        passwordSalt: defaultMemberCreds.salt,
      })),
  ];

  const paymentMethods: PaymentMethod[] = [
    {
      id: 'pm-bca',
      name: 'Bank BCA',
      type: 'bank',
      accountNumber: '1234567890',
      accountHolder: 'Rizky Pratama (Bendahara Casper)',
      qrisImage: null,
      instructions: 'Transfer sesuai nominal iuran dan sertakan nama Anda di berita transfer.',
      isActive: true,
    },
    {
      id: 'pm-mandiri',
      name: 'Bank Mandiri',
      type: 'bank',
      accountNumber: '1370009876543',
      accountHolder: 'Komunitas Casper',
      qrisImage: null,
      instructions: 'Pastikan rekening tujuan atas nama Komunitas Casper.',
      isActive: true,
    },
    {
      id: 'pm-dana',
      name: 'DANA / GoPay',
      type: 'ewallet',
      accountNumber: '081234567890',
      accountHolder: 'Rizky Pratama',
      qrisImage: null,
      instructions: 'Kirim ke nomor DANA atau GoPay bendahara lalu unggah tangkapan layar bukti berhasil.',
      isActive: true,
    },
    {
      id: 'pm-qris',
      name: 'QRIS Komunitas Casper',
      type: 'qris',
      accountNumber: 'NMID: ID1020260088123',
      accountHolder: 'Komunitas Casper Indonesia',
      qrisImage: '/src/assets/images/qris_casper_code_1795918255184.jpg',
      instructions: 'Scan QRIS dari aplikasi mobile banking, DANA, OVO, GoPay, atau ShopeePay.',
      isActive: true,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'trx-101',
      type: 'income',
      category: 'Saldo Awal',
      description: 'Saldo kas pindahan periode September 2026',
      amount: 1450000,
      date: '2026-10-01',
      receiptImage: null,
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-10-01T09:00:00.000Z',
    },
    {
      id: 'trx-102',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas Oktober 2026 — Andi Saputra (Bank BCA)',
      amount: 50000,
      date: '2026-10-05',
      receiptImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      memberId: 'mem-2',
      memberName: 'Andi Saputra',
      paymentSubmissionId: 'pay-201',
      createdBy: 'Rizky Pratama',
      createdAt: '2026-10-05T11:20:00.000Z',
    },
    {
      id: 'trx-103',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas Oktober 2026 — Siti Rahmawati, Budi Santoso, Dewi Lestari, Dimas Anggara',
      amount: 200000,
      date: '2026-10-08',
      receiptImage: null,
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-10-08T15:10:00.000Z',
    },
    {
      id: 'trx-104',
      type: 'expense',
      category: 'Konsumsi Rapat',
      description: 'Snack dan air mineral rapat bulanan Casper Oktober 2026',
      amount: 185000,
      date: '2026-10-14',
      receiptImage: '/src/assets/images/nota_pembelian_demo_1795918256541.jpg',
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-10-14T19:40:00.000Z',
    },
    {
      id: 'trx-105',
      type: 'expense',
      category: 'Sewa Tempat',
      description: 'Sewa ruang diskusi Co-Working untuk Kopdar Bulanan',
      amount: 350000,
      date: '2026-10-25',
      receiptImage: '/src/assets/images/nota_pembelian_demo_1795918256541.jpg',
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-10-25T17:00:00.000Z',
    },
    {
      id: 'trx-106',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas November 2026 — Rizky Pratama',
      amount: 50000,
      date: '2026-11-02',
      receiptImage: null,
      memberId: 'mem-1',
      memberName: 'Rizky Pratama',
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-02T08:30:00.000Z',
    },
    {
      id: 'trx-107',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas November 2026 — Siti Rahmawati (QRIS)',
      amount: 50000,
      date: '2026-11-04',
      receiptImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      memberId: 'mem-3',
      memberName: 'Siti Rahmawati',
      paymentSubmissionId: 'pay-202',
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-04T13:15:00.000Z',
    },
    {
      id: 'trx-108',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas November 2026 — Budi Santoso (Bank Mandiri)',
      amount: 50000,
      date: '2026-11-07',
      receiptImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      memberId: 'mem-4',
      memberName: 'Budi Santoso',
      paymentSubmissionId: 'pay-203',
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-07T10:05:00.000Z',
    },
    {
      id: 'trx-109',
      type: 'income',
      category: 'Iuran Kas',
      description: 'Iuran kas November 2026 — Dewi Lestari & Dimas Anggara',
      amount: 100000,
      date: '2026-11-09',
      receiptImage: null,
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-09T16:45:00.000Z',
    },
    {
      id: 'trx-110',
      type: 'income',
      category: 'Sponsor & Donasi',
      description: 'Kontribusi donasi alumni untuk acara akhir tahun Casper',
      amount: 500000,
      date: '2026-11-15',
      receiptImage: null,
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-15T12:00:00.000Z',
    },
    {
      id: 'trx-111',
      type: 'expense',
      category: 'Perlengkapan Acara',
      description: 'Cetak spanduk kegiatan & alat tulis sekretariat',
      amount: 240000,
      date: '2026-11-20',
      receiptImage: '/src/assets/images/nota_pembelian_demo_1795918256541.jpg',
      memberId: null,
      memberName: null,
      paymentSubmissionId: null,
      createdBy: 'Rizky Pratama',
      createdAt: '2026-11-20T14:25:00.000Z',
    },
  ];

  const paymentSubmissions: PaymentSubmission[] = [
    {
      id: 'pay-201',
      memberId: 'mem-2',
      memberName: 'Andi Saputra',
      memberEmail: 'andi@casper.id',
      methodId: 'pm-bca',
      methodName: 'Bank BCA',
      amount: 50000,
      period: '2026-10',
      note: 'Iuran kas bulan Oktober 2026',
      proofImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      status: 'approved',
      adminNote: 'Pembayaran terverifikasi masuk rekening BCA.',
      submittedAt: '2026-10-05T09:10:00.000Z',
      verifiedAt: '2026-10-05T11:20:00.000Z',
      verifiedBy: 'Rizky Pratama',
    },
    {
      id: 'pay-202',
      memberId: 'mem-3',
      memberName: 'Siti Rahmawati',
      memberEmail: 'siti@casper.id',
      methodId: 'pm-qris',
      methodName: 'QRIS Komunitas Casper',
      amount: 50000,
      period: '2026-11',
      note: 'Kas November atas nama Siti',
      proofImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      status: 'approved',
      adminNote: 'Dana masuk via QRIS.',
      submittedAt: '2026-11-04T11:30:00.000Z',
      verifiedAt: '2026-11-04T13:15:00.000Z',
      verifiedBy: 'Rizky Pratama',
    },
    {
      id: 'pay-203',
      memberId: 'mem-4',
      memberName: 'Budi Santoso',
      memberEmail: 'budi@casper.id',
      methodId: 'pm-mandiri',
      methodName: 'Bank Mandiri',
      amount: 50000,
      period: '2026-11',
      note: 'Transfer kas Nov',
      proofImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      status: 'approved',
      adminNote: 'Lunas.',
      submittedAt: '2026-11-07T08:40:00.000Z',
      verifiedAt: '2026-11-07T10:05:00.000Z',
      verifiedBy: 'Rizky Pratama',
    },
    {
      id: 'pay-204',
      memberId: 'mem-2',
      memberName: 'Andi Saputra',
      memberEmail: 'andi@casper.id',
      methodId: 'pm-dana',
      methodName: 'DANA / GoPay',
      amount: 50000,
      period: '2026-09',
      note: 'Percobaan upload bukti September',
      proofImage: '/src/assets/images/nota_pembelian_demo_1795918256541.jpg',
      status: 'rejected',
      adminNote: 'Foto yang diunggah bukan bukti transfer DANA. Mohon unggah ulang tangkapan layar yang benar.',
      submittedAt: '2026-09-12T10:00:00.000Z',
      verifiedAt: '2026-09-12T14:20:00.000Z',
      verifiedBy: 'Rizky Pratama',
    },
    {
      id: 'pay-205',
      memberId: 'mem-2',
      memberName: 'Andi Saputra',
      memberEmail: 'andi@casper.id',
      methodId: 'pm-bca',
      methodName: 'Bank BCA',
      amount: 50000,
      period: '2026-11',
      note: 'Pembayaran uang kas November 2026',
      proofImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      status: 'pending',
      adminNote: null,
      submittedAt: '2026-11-26T15:30:00.000Z',
      verifiedAt: null,
      verifiedBy: null,
    },
    {
      id: 'pay-206',
      memberId: 'mem-7',
      memberName: 'Nadia Putri',
      memberEmail: 'nadia@casper.id',
      methodId: 'pm-qris',
      methodName: 'QRIS Komunitas Casper',
      amount: 50000,
      period: '2026-11',
      note: 'Iuran kas November via QRIS',
      proofImage: '/src/assets/images/bukti_transfer_demo_1795918255783.jpg',
      status: 'pending',
      adminNote: null,
      submittedAt: '2026-11-27T09:15:00.000Z',
      verifiedAt: null,
      verifiedBy: null,
    },
  ];

  return {
    adminCode: generateAdminCode(),
    adminInviteCode: generateAdminInviteCode(),
    customAdminClaimed: false,
    revision: 1,
    settings: {
      communityName: 'Casper',
      monthlyDueAmount: 50000,
      currentPeriod: '2026-11',
      dueDayOfMonth: 10,
    },
    users,
    members,
    paymentMethods,
    transactions,
    paymentSubmissions,
  };
}

let cachedDb: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (cachedDb) {
    return cachedDb;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (!fs.existsSync(DB_PATH)) {
    cachedDb = createSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    let needsSave = false;
    if (!parsed.adminCode) {
      parsed.adminCode = generateAdminCode();
      needsSave = true;
    }
    if (!parsed.adminInviteCode) {
      parsed.adminInviteCode = generateAdminInviteCode();
      needsSave = true;
    }
    if (typeof parsed.customAdminClaimed !== 'boolean') {
      parsed.customAdminClaimed = false;
      needsSave = true;
    }
    if (typeof parsed.revision !== 'number') {
      parsed.revision = 1;
      needsSave = true;
    }
    cachedDb = parsed;
    if (needsSave) {
      saveDb(cachedDb);
    }
    return cachedDb;
  } catch {
    cachedDb = createSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  db.revision = (db.revision || 0) + 1;
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  cachedDb = db;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    memberId: user.memberId,
  };
}

export function computeMemberPaymentStatuses(db: DatabaseSchema, period: string): MemberPaymentSummary[] {
  const approvedForPeriod = new Set(
    db.paymentSubmissions
      .filter((p) => p.period === period && p.status === 'approved')
      .map((p) => p.memberId),
  );
  const pendingForPeriod = new Set(
    db.paymentSubmissions
      .filter((p) => p.period === period && p.status === 'pending')
      .map((p) => p.memberId),
  );

  const manualPaidMemberIds = new Set<string>();
  for (const trx of db.transactions) {
    if (trx.type === 'income' && trx.date.startsWith(period)) {
      if (trx.memberId) {
        manualPaidMemberIds.add(trx.memberId);
      } else if (trx.description.includes('Dewi Lestari') && trx.description.includes('Dimas Anggara')) {
        manualPaidMemberIds.add('mem-5');
        manualPaidMemberIds.add('mem-8');
      }
    }
  }

  return db.members.map((member) => {
    const memberApprovals = db.paymentSubmissions
      .filter((p) => p.memberId === member.id && p.status === 'approved')
      .sort((a, b) => (b.verifiedAt || b.submittedAt).localeCompare(a.verifiedAt || a.submittedAt));

    const memberDirectTx = db.transactions
      .filter((t) => t.type === 'income' && t.memberId === member.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    const lastPaidAt = memberApprovals[0]?.verifiedAt || memberDirectTx[0]?.date || null;

    return {
      ...member,
      hasPaidCurrentMonth: approvedForPeriod.has(member.id) || manualPaidMemberIds.has(member.id),
      hasPendingCurrentMonth: pendingForPeriod.has(member.id),
      lastPaidAt,
    };
  });
}

export function computeTotals(db: DatabaseSchema) {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const trx of db.transactions) {
    if (trx.type === 'income') {
      totalIncome += trx.amount;
    } else {
      totalExpense += trx.amount;
    }
  }
  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
  };
}

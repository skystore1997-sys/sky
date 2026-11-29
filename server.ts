import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {createServer as createViteServer} from 'vite';
import {WebSocket, WebSocketServer} from 'ws';
import {
  createAuthMiddleware,
  hashPassword,
  requireAdmin,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  computeMemberPaymentStatuses,
  computeTotals,
  generateAdminCode,
  generateAdminInviteCode,
  getDb,
  saveDb,
  toPublicUser,
} from './server/db.ts';
import type {
  MemberStatus,
  PaymentMethodType,
  PresenceInfo,
  RealtimeMessage,
  TransactionType,
  UserRole,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_DATA_LENGTH = 3_000_000;

function sanitizeImageInput(input: unknown): {valid: boolean; value: string | null} {
  if (input === null || input === undefined || input === '') {
    return {valid: true, value: null};
  }
  if (typeof input !== 'string') {
    return {valid: false, value: null};
  }
  const trimmed = input.trim();
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return {valid: true, value: trimmed};
  }
  const dataUrlPattern = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
  if (dataUrlPattern.test(trimmed) && trimmed.length <= MAX_IMAGE_DATA_LENGTH) {
    return {valid: true, value: trimmed};
  }
  return {valid: false, value: null};
}

function parsePositiveAmount(val: unknown): number | null {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000_000) {
    return null;
  }
  return Math.round(num);
}

interface WsClientMeta {
  userId: string;
  name: string;
  activeRole: UserRole;
  adminCode: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '4mb'}));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({server: httpServer, path: '/ws'});
  const clients = new Map<WebSocket, WsClientMeta>();

  // Initialize DB on startup
  getDb();

  function getPresence(adminCode: string): PresenceInfo {
    let adminOnline = false;
    let membersOnline = 0;
    for (const meta of clients.values()) {
      if (meta.adminCode.toUpperCase() === adminCode.toUpperCase()) {
        if (meta.activeRole === 'admin') {
          adminOnline = true;
        } else {
          membersOnline += 1;
        }
      }
    }
    return {
      onlineCount: (adminOnline ? 1 : 0) + membersOnline,
      adminOnline,
      membersOnline,
    };
  }

  function broadcastPresence(adminCode: string): void {
    const db = getDb();
    const presence = getPresence(adminCode);
    const msg: RealtimeMessage = {
      type: 'presence:update',
      revision: db.revision,
      presence,
    };
    const payload = JSON.stringify(msg);
    for (const [socket, meta] of clients.entries()) {
      if (
        socket.readyState === WebSocket.OPEN &&
        meta.adminCode.toUpperCase() === adminCode.toUpperCase()
      ) {
        socket.send(payload);
      }
    }
  }

  function broadcastStateChange(eventName: string, message?: string): void {
    const db = getDb();
    const msg: RealtimeMessage = {
      type: 'state:changed',
      eventName,
      revision: db.revision,
      presence: getPresence(db.adminCode),
      message,
    };
    const payload = JSON.stringify(msg);
    for (const [socket, meta] of clients.entries()) {
      if (
        socket.readyState === WebSocket.OPEN &&
        meta.adminCode.toUpperCase() === db.adminCode.toUpperCase()
      ) {
        socket.send(payload);
      }
    }
  }

  wss.on('connection', (socket, req) => {
    try {
      const reqUrl = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
      const token = reqUrl.searchParams.get('token') || '';
      const code = (reqUrl.searchParams.get('code') || '').trim().toUpperCase();
      const payload = verifyAuthToken(token);
      const db = getDb();

      if (!payload || !code || code !== db.adminCode.toUpperCase()) {
        socket.close(4003, 'KodeAdmin atau sesi tidak valid.');
        return;
      }

      const user = db.users.find((u) => u.id === payload.sub);
      if (!user) {
        socket.close(4003, 'Pengguna tidak ditemukan.');
        return;
      }

      const activeRole: UserRole =
        user.role === 'admin' && payload.activeRole === 'admin' ? 'admin' : 'anggota';

      clients.set(socket, {
        userId: user.id,
        name: user.name,
        activeRole,
        adminCode: db.adminCode,
      });

      const initMsg: RealtimeMessage = {
        type: 'sync:init',
        revision: db.revision,
        presence: getPresence(db.adminCode),
        adminCode: activeRole === 'admin' ? db.adminCode : undefined,
      };
      socket.send(JSON.stringify(initMsg));
      broadcastPresence(db.adminCode);

      socket.on('close', () => {
        const meta = clients.get(socket);
        clients.delete(socket);
        if (meta) {
          broadcastPresence(meta.adminCode);
        }
      });

      socket.on('error', () => {
        clients.delete(socket);
      });
    } catch {
      socket.close(4000, 'Koneksi gagal.');
    }
  });

  const authenticate = createAuthMiddleware((id) => {
    const db = getDb();
    const found = db.users.find((u) => u.id === id);
    return found ? toPublicUser(found) : null;
  });

  // --- AUTH ROUTES ---
  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({error: 'Email dan kata sandi wajib diisi.'});
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({error: 'Email atau kata sandi salah.'});
      return;
    }

    const token = signAuthToken(user.id, user.role);
    res.json({
      token,
      user: toPublicUser(user),
    });
  });

  app.post('/api/auth/demo', (req, res) => {
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'anggota' ? 'anggota' : null;
    if (!role) {
      res.status(400).json({error: 'Pilih peran demo yang valid (admin atau anggota).'});
      return;
    }

    const db = getDb();
    const targetEmail = role === 'admin' ? 'admin@casper.id' : 'andi@casper.id';
    const user = db.users.find((u) => u.email.toLowerCase() === targetEmail);
    if (!user) {
      res.status(404).json({error: 'Akun demo tidak ditemukan.'});
      return;
    }

    const token = signAuthToken(user.id, user.role);
    res.json({
      token,
      user: toPublicUser(user),
    });
  });

  app.get('/api/auth/me', authenticate, (req: AuthenticatedRequest, res) => {
    res.json({user: req.authUser, activeRole: req.activeRole});
  });

  app.get('/api/auth/registration-status', (_req, res) => {
    const db = getDb();
    const envInvite = process.env.ADMIN_INVITE_CODE?.trim();
    const adminRequiresInviteCode = Boolean(envInvite) || db.customAdminClaimed;
    res.json({adminRequiresInviteCode});
  });

  app.post('/api/auth/register', (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const division = typeof req.body?.division === 'string' ? req.body.division.trim() : '';
    const role: UserRole | null =
      req.body?.role === 'admin' ? 'admin' : req.body?.role === 'anggota' ? 'anggota' : null;
    const inviteCode =
      typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';

    if (!role) {
      res.status(400).json({error: 'Pilih jenis pendaftaran: Admin atau Anggota.'});
      return;
    }
    if (!name || name.length < 2) {
      res.status(400).json({error: 'Nama lengkap wajib diisi (minimal 2 karakter).'});
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({error: 'Masukkan alamat email yang valid.'});
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({error: 'Kata sandi minimal 6 karakter.'});
      return;
    }
    if (
      db.users.some((u) => u.email.toLowerCase() === email) ||
      db.members.some((m) => m.email.toLowerCase() === email)
    ) {
      res.status(409).json({error: 'Email tersebut sudah terdaftar. Silakan masuk dengan akun Anda.'});
      return;
    }

    if (role === 'admin') {
      const envInvite = process.env.ADMIN_INVITE_CODE?.trim().toUpperCase();
      if (envInvite) {
        const aBuf = Buffer.from(inviteCode, 'utf8');
        const bBuf = Buffer.from(envInvite, 'utf8');
        if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
          res.status(403).json({
            error: 'Kode Undangan Admin tidak valid. Hubungi pengurus Admin utama.',
          });
          return;
        }
      } else if (db.customAdminClaimed) {
        const expected = db.adminInviteCode.toUpperCase();
        const aBuf = Buffer.from(inviteCode, 'utf8');
        const bBuf = Buffer.from(expected, 'utf8');
        if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
          res.status(403).json({
            error:
              'Admin utama sudah terdaftar. Masukkan Kode Undangan Admin dari menu Pengaturan Admin.',
          });
          return;
        }
      }
      db.customAdminClaimed = true;
    }

    const memberId = `mem-${crypto.randomUUID().slice(0, 8)}`;
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const creds = hashPassword(password);

    const newMember = {
      id: memberId,
      name,
      email,
      phone: phone || '-',
      division: division || (role === 'admin' ? 'Admin & Bendahara' : 'Anggota Casper'),
      joinedAt: new Date().toISOString().slice(0, 10),
      status: 'aktif' as const,
    };

    const newUser = {
      id: userId,
      name,
      email,
      role,
      memberId,
      passwordHash: creds.hash,
      passwordSalt: creds.salt,
    };

    db.members.push(newMember);
    db.users.push(newUser);
    saveDb(db);

    broadcastStateChange(
      'member:created',
      `${role === 'admin' ? 'Admin' : 'Anggota'} baru mendaftar: ${name}`,
    );

    const token = signAuthToken(newUser.id, newUser.role);
    res.status(201).json({
      token,
      user: toPublicUser(newUser),
    });
  });

  // --- POST-LOGIN ROLE & KODEADMIN ROOM CONNECTION ---
  app.post('/api/room/select-role', authenticate, (req: AuthenticatedRequest, res) => {
    const selection =
      req.body?.selection === 'admin'
        ? 'admin'
        : req.body?.selection === 'anggota'
          ? 'anggota'
          : null;

    if (!selection) {
      res.status(400).json({error: 'Pilih salah satu peran: Saya Admin atau Saya Anggota.'});
      return;
    }

    const db = getDb();
    const authUser = req.authUser!;

    if (selection === 'admin') {
      if (authUser.role !== 'admin') {
        res.status(403).json({
          error:
            'Akun Anda terdaftar sebagai Anggota. Untuk masuk sebagai Admin, silakan keluar dan login dengan akun Admin.',
        });
        return;
      }

      const freshToken = signAuthToken(authUser.id, authUser.role, 'admin', db.adminCode);
      res.json({
        token: freshToken,
        connection: {
          activeRole: 'admin',
          adminCode: db.adminCode,
          revision: db.revision,
        },
      });
      return;
    }

    // selection === 'anggota'
    const submittedCode =
      typeof req.body?.adminCode === 'string' ? req.body.adminCode.trim().toUpperCase() : '';
    if (!submittedCode) {
      res.status(400).json({error: 'Masukkan KodeAdmin yang diberikan oleh Admin.'});
      return;
    }

    if (submittedCode !== db.adminCode.toUpperCase()) {
      res.status(403).json({
        error: 'KodeAdmin tidak valid atau tidak cocok dengan ruang kas Admin yang aktif.',
      });
      return;
    }

    const freshToken = signAuthToken(authUser.id, authUser.role, 'anggota', db.adminCode);
    res.json({
      token: freshToken,
      connection: {
        activeRole: 'anggota',
        adminCode: db.adminCode,
        revision: db.revision,
      },
    });
  });

  app.post('/api/room/rotate-code', authenticate, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const oldCode = db.adminCode;
    db.adminCode = generateAdminCode();
    saveDb(db);

    const freshToken = signAuthToken(
      req.authUser!.id,
      req.authUser!.role,
      'admin',
      db.adminCode,
    );

    const rotateMsg: RealtimeMessage = {
      type: 'room:code_rotated',
      revision: db.revision,
      adminCode: db.adminCode,
      message: 'Admin memperbarui KodeAdmin. Anggota diminta memasukkan KodeAdmin terbaru.',
    };
    const payload = JSON.stringify(rotateMsg);

    for (const [socket, meta] of clients.entries()) {
      if (meta.adminCode.toUpperCase() === oldCode.toUpperCase()) {
        if (meta.activeRole === 'admin') {
          meta.adminCode = db.adminCode;
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(payload);
          }
        } else {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(payload);
            socket.close(4001, 'KodeAdmin diperbarui oleh Admin.');
          }
          clients.delete(socket);
        }
      }
    }

    res.json({
      token: freshToken,
      adminCode: db.adminCode,
      revision: db.revision,
    });
  });

  app.post('/api/room/rotate-invite-code', authenticate, requireAdmin, (_req, res) => {
    const db = getDb();
    db.adminInviteCode = generateAdminInviteCode();
    saveDb(db);
    res.json({
      adminInviteCode: db.adminInviteCode,
      revision: db.revision,
    });
  });

  // --- DASHBOARD ---
  app.get('/api/dashboard', authenticate, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const {totalIncome, totalExpense, balance} = computeTotals(db);
    const period = db.settings.currentPeriod;
    const memberStatuses = computeMemberPaymentStatuses(db, period);
    const activeMembers = memberStatuses.filter((m) => m.status === 'aktif');
    const paidCount = activeMembers.filter((m) => m.hasPaidCurrentMonth).length;
    const unpaidCount = Math.max(0, activeMembers.length - paidCount);
    const pendingPaymentsCount = db.paymentSubmissions.filter((p) => p.status === 'pending').length;

    const recentTransactions = [...db.transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);

    const payload: Record<string, unknown> = {
      balance,
      totalIncome,
      totalExpense,
      monthlyDueAmount: db.settings.monthlyDueAmount,
      currentPeriod: period,
      dueDayOfMonth: db.settings.dueDayOfMonth,
      activeMemberCount: activeMembers.length,
      paidCount,
      unpaidCount,
      pendingPaymentsCount,
      revision: db.revision,
      recentTransactions,
    };

    if (req.activeRole === 'admin') {
      payload.memberStatuses = memberStatuses;
    }

    res.json(payload);
  });

  // --- TRANSACTIONS ---
  app.get('/api/transactions', authenticate, (_req, res) => {
    const db = getDb();
    const sorted = [...db.transactions].sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
    res.json({transactions: sorted, revision: db.revision});
  });

  app.post('/api/transactions', authenticate, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const type: TransactionType | null =
      req.body?.type === 'income' || req.body?.type === 'expense' ? req.body.type : null;
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const amount = parsePositiveAmount(req.body?.amount);
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
    const memberId =
      typeof req.body?.memberId === 'string' && req.body.memberId.trim()
        ? req.body.memberId.trim()
        : null;
    const imageCheck = sanitizeImageInput(req.body?.receiptImage);

    if (!type || !category || !description || !amount || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({error: 'Data transaksi tidak lengkap atau tidak valid.'});
      return;
    }
    if (!imageCheck.valid) {
      res.status(400).json({error: 'Format gambar nota tidak valid (gunakan PNG/JPG/WEBP maks 2MB).'});
      return;
    }

    const linkedMember = memberId ? db.members.find((m) => m.id === memberId) : null;

    const newTransaction = {
      id: `trx-${crypto.randomUUID().slice(0, 8)}`,
      type,
      category,
      description,
      amount,
      date,
      receiptImage: imageCheck.value,
      memberId: linkedMember ? linkedMember.id : null,
      memberName: linkedMember ? linkedMember.name : null,
      paymentSubmissionId: null,
      createdBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };

    db.transactions.push(newTransaction);
    saveDb(db);
    broadcastStateChange('tx:created', `Transaksi baru: ${description}`);
    res.status(201).json({transaction: newTransaction, revision: db.revision});
  });

  app.put('/api/transactions/:id', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const idx = db.transactions.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Transaksi tidak ditemukan.'});
      return;
    }

    const existing = db.transactions[idx];
    const type: TransactionType | null =
      req.body?.type === 'income' || req.body?.type === 'expense' ? req.body.type : existing.type;
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : existing.category;
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : existing.description;
    const amount = req.body?.amount !== undefined ? parsePositiveAmount(req.body.amount) : existing.amount;
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : existing.date;
    const imageCheck =
      req.body?.receiptImage !== undefined
        ? sanitizeImageInput(req.body.receiptImage)
        : {valid: true, value: existing.receiptImage};

    if (!type || !category || !description || !amount || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({error: 'Data transaksi tidak valid.'});
      return;
    }
    if (!imageCheck.valid) {
      res.status(400).json({error: 'Format gambar nota tidak valid.'});
      return;
    }

    const memberId =
      req.body?.memberId !== undefined
        ? typeof req.body.memberId === 'string' && req.body.memberId.trim()
          ? req.body.memberId.trim()
          : null
        : existing.memberId;
    const linkedMember = memberId ? db.members.find((m) => m.id === memberId) : null;

    db.transactions[idx] = {
      ...existing,
      type,
      category,
      description,
      amount,
      date,
      receiptImage: imageCheck.value,
      memberId: linkedMember ? linkedMember.id : null,
      memberName: linkedMember ? linkedMember.name : null,
    };

    saveDb(db);
    broadcastStateChange('tx:updated', `Transaksi diperbarui: ${description}`);
    res.json({transaction: db.transactions[idx], revision: db.revision});
  });

  app.delete('/api/transactions/:id', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const idx = db.transactions.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Transaksi tidak ditemukan.'});
      return;
    }
    const deleted = db.transactions[idx];
    db.transactions.splice(idx, 1);
    saveDb(db);
    broadcastStateChange('tx:deleted', `Transaksi dihapus: ${deleted.description}`);
    res.json({success: true, revision: db.revision});
  });

  // --- MEMBERS (Admin only) ---
  app.get('/api/members', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const period =
      typeof req.query.period === 'string' && /^\d{4}-\d{2}$/.test(req.query.period)
        ? req.query.period
        : db.settings.currentPeriod;
    const members = computeMemberPaymentStatuses(db, period);
    res.json({members, period, revision: db.revision});
  });

  app.post('/api/members', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const division = typeof req.body?.division === 'string' ? req.body.division.trim() : 'Anggota Umum';
    const status: MemberStatus = req.body?.status === 'nonaktif' ? 'nonaktif' : 'aktif';
    const password =
      typeof req.body?.password === 'string' && req.body.password.length >= 6
        ? req.body.password
        : 'casper123';

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({error: 'Nama lengkap dan email yang valid wajib diisi.'});
      return;
    }

    if (
      db.members.some((m) => m.email.toLowerCase() === email) ||
      db.users.some((u) => u.email.toLowerCase() === email)
    ) {
      res.status(409).json({error: 'Email tersebut sudah terdaftar pada anggota lain.'});
      return;
    }

    const memberId = `mem-${crypto.randomUUID().slice(0, 8)}`;
    const newMember = {
      id: memberId,
      name,
      email,
      phone: phone || '-',
      division: division || 'Anggota Umum',
      joinedAt: new Date().toISOString().slice(0, 10),
      status,
    };

    const creds = hashPassword(password);
    db.members.push(newMember);
    db.users.push({
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'anggota',
      memberId,
      passwordHash: creds.hash,
      passwordSalt: creds.salt,
    });

    saveDb(db);
    broadcastStateChange('member:created', `Anggota baru ditambahkan: ${name}`);
    res.status(201).json({member: newMember, revision: db.revision});
  });

  app.put('/api/members/:id', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const idx = db.members.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Anggota tidak ditemukan.'});
      return;
    }

    const existing = db.members[idx];
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : existing.email;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : existing.phone;
    const division = typeof req.body?.division === 'string' ? req.body.division.trim() : existing.division;
    const status: MemberStatus =
      req.body?.status === 'nonaktif' ? 'nonaktif' : req.body?.status === 'aktif' ? 'aktif' : existing.status;

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({error: 'Nama dan email anggota tidak valid.'});
      return;
    }

    const duplicate = db.members.find((m) => m.id !== existing.id && m.email.toLowerCase() === email);
    if (duplicate) {
      res.status(409).json({error: 'Email sudah digunakan oleh anggota lain.'});
      return;
    }

    db.members[idx] = {
      ...existing,
      name,
      email,
      phone: phone || '-',
      division: division || 'Anggota Umum',
      status,
    };

    const userIdx = db.users.findIndex((u) => u.memberId === existing.id);
    if (userIdx !== -1) {
      db.users[userIdx] = {
        ...db.users[userIdx],
        name,
        email,
      };
    }

    saveDb(db);
    broadcastStateChange('member:updated', `Data anggota diperbarui: ${name}`);
    res.json({member: db.members[idx], revision: db.revision});
  });

  app.delete('/api/members/:id', authenticate, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.members.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Anggota tidak ditemukan.'});
      return;
    }
    const target = db.members[idx];
    if (req.authUser?.memberId === target.id) {
      res.status(400).json({error: 'Anda tidak dapat menghapus akun admin yang sedang aktif.'});
      return;
    }
    db.members.splice(idx, 1);
    db.users = db.users.filter((u) => u.memberId !== target.id);
    saveDb(db);
    broadcastStateChange('member:deleted', `Anggota dihapus: ${target.name}`);
    res.json({success: true, revision: db.revision});
  });

  // --- PAYMENT SUBMISSIONS ---
  app.get('/api/payments', authenticate, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list =
      req.activeRole === 'admin'
        ? db.paymentSubmissions
        : db.paymentSubmissions.filter((p) => p.memberId === req.authUser?.memberId);

    const sorted = [...list].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    res.json({payments: sorted, revision: db.revision});
  });

  app.post('/api/payments', authenticate, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const memberId = req.authUser?.memberId;
    if (!memberId) {
      res.status(400).json({error: 'Akun Anda tidak terhubung dengan profil anggota.'});
      return;
    }
    const member = db.members.find((m) => m.id === memberId);
    if (!member) {
      res.status(404).json({error: 'Data anggota tidak ditemukan.'});
      return;
    }

    const methodId = typeof req.body?.methodId === 'string' ? req.body.methodId.trim() : '';
    const amount = parsePositiveAmount(req.body?.amount);
    const period =
      typeof req.body?.period === 'string' && /^\d{4}-\d{2}$/.test(req.body.period)
        ? req.body.period
        : db.settings.currentPeriod;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const proofCheck = sanitizeImageInput(req.body?.proofImage);

    const method = db.paymentMethods.find((pm) => pm.id === methodId && pm.isActive);
    if (!method) {
      res.status(400).json({error: 'Metode pembayaran tidak valid atau sedang dinonaktifkan.'});
      return;
    }
    if (!amount) {
      res.status(400).json({error: 'Nominal pembayaran harus lebih besar dari 0.'});
      return;
    }
    if (!proofCheck.valid || !proofCheck.value) {
      res.status(400).json({error: 'Bukti transfer wajib diunggah (PNG/JPG/WEBP maks 2MB).'});
      return;
    }

    const submission = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      memberId: member.id,
      memberName: member.name,
      memberEmail: member.email,
      methodId: method.id,
      methodName: method.name,
      amount,
      period,
      note: note || `Pembayaran kas periode ${period}`,
      proofImage: proofCheck.value,
      status: 'pending' as const,
      adminNote: null,
      submittedAt: new Date().toISOString(),
      verifiedAt: null,
      verifiedBy: null,
    };

    db.paymentSubmissions.push(submission);
    saveDb(db);
    broadcastStateChange('payment:submitted', `Pengajuan pembayaran baru dari ${member.name}`);
    res.status(201).json({payment: submission, revision: db.revision});
  });

  app.post('/api/payments/:id/verify', authenticate, requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.paymentSubmissions.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Pengajuan pembayaran tidak ditemukan.'});
      return;
    }

    const submission = db.paymentSubmissions[idx];
    if (submission.status !== 'pending') {
      res.status(400).json({error: 'Pengajuan pembayaran ini sudah diproses sebelumnya.'});
      return;
    }

    const action = req.body?.action === 'approve' ? 'approve' : req.body?.action === 'reject' ? 'reject' : null;
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : null;

    if (!action) {
      res.status(400).json({error: 'Tindakan verifikasi harus approve atau reject.'});
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedStatus = action === 'approve' ? 'approved' : 'rejected';

    db.paymentSubmissions[idx] = {
      ...submission,
      status: updatedStatus,
      adminNote:
        adminNote ||
        (action === 'approve' ? 'Pembayaran disetujui dan masuk saldo kas.' : 'Pembayaran ditolak oleh Admin.'),
      verifiedAt: nowIso,
      verifiedBy: req.authUser!.name,
    };

    let createdTransaction = null;
    if (action === 'approve') {
      createdTransaction = {
        id: `trx-${crypto.randomUUID().slice(0, 8)}`,
        type: 'income' as const,
        category: 'Iuran Kas',
        description: `Iuran kas ${submission.period} — ${submission.memberName} (${submission.methodName})`,
        amount: submission.amount,
        date: nowIso.slice(0, 10),
        receiptImage: submission.proofImage,
        memberId: submission.memberId,
        memberName: submission.memberName,
        paymentSubmissionId: submission.id,
        createdBy: req.authUser!.name,
        createdAt: nowIso,
      };
      db.transactions.push(createdTransaction);
    }

    saveDb(db);
    broadcastStateChange(
      'payment:verified',
      action === 'approve'
        ? `Pembayaran ${submission.memberName} disetujui`
        : `Pembayaran ${submission.memberName} ditolak`,
    );
    res.json({
      payment: db.paymentSubmissions[idx],
      transaction: createdTransaction,
      revision: db.revision,
    });
  });

  // --- PAYMENT METHODS ---
  app.get('/api/payment-methods', authenticate, (_req, res) => {
    const db = getDb();
    res.json({
      paymentMethods: db.paymentMethods.filter((m) => m.isActive),
      monthlyDueAmount: db.settings.monthlyDueAmount,
      currentPeriod: db.settings.currentPeriod,
      dueDayOfMonth: db.settings.dueDayOfMonth,
      revision: db.revision,
    });
  });

  // --- ADMIN SETTINGS ---
  app.get('/api/settings', authenticate, requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({
      settings: db.settings,
      paymentMethods: db.paymentMethods,
      adminCode: db.adminCode,
      adminInviteCode: db.adminInviteCode,
      revision: db.revision,
    });
  });

  app.put('/api/settings', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const monthlyDueAmount =
      req.body?.monthlyDueAmount !== undefined
        ? parsePositiveAmount(req.body.monthlyDueAmount)
        : db.settings.monthlyDueAmount;
    const communityName =
      typeof req.body?.communityName === 'string' && req.body.communityName.trim()
        ? req.body.communityName.trim()
        : db.settings.communityName;
    const currentPeriod =
      typeof req.body?.currentPeriod === 'string' && /^\d{4}-\d{2}$/.test(req.body.currentPeriod)
        ? req.body.currentPeriod
        : db.settings.currentPeriod;
    const dueDayNum = Number(req.body?.dueDayOfMonth);
    const dueDayOfMonth =
      req.body?.dueDayOfMonth !== undefined && Number.isInteger(dueDayNum) && dueDayNum >= 1 && dueDayNum <= 28
        ? dueDayNum
        : db.settings.dueDayOfMonth;

    if (!monthlyDueAmount) {
      res.status(400).json({error: 'Nominal kas wajib harus berupa angka positif.'});
      return;
    }

    db.settings = {
      communityName,
      monthlyDueAmount,
      currentPeriod,
      dueDayOfMonth,
    };
    saveDb(db);
    broadcastStateChange('settings:updated', 'Pengaturan kas diperbarui oleh Admin');
    res.json({settings: db.settings, revision: db.revision});
  });

  app.post('/api/payment-methods', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const type: PaymentMethodType | null =
      req.body?.type === 'bank' || req.body?.type === 'ewallet' || req.body?.type === 'qris'
        ? req.body.type
        : null;
    const accountNumber = typeof req.body?.accountNumber === 'string' ? req.body.accountNumber.trim() : '';
    const accountHolder = typeof req.body?.accountHolder === 'string' ? req.body.accountHolder.trim() : '';
    const instructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : '';
    const isActive = req.body?.isActive !== false;
    const qrisCheck = sanitizeImageInput(req.body?.qrisImage);

    if (!name || !type || !accountHolder) {
      res.status(400).json({error: 'Nama metode, tipe, dan nama pemilik rekening wajib diisi.'});
      return;
    }
    if (type !== 'qris' && !accountNumber) {
      res.status(400).json({error: 'Nomor rekening atau nomor e-wallet wajib diisi.'});
      return;
    }
    if (!qrisCheck.valid) {
      res.status(400).json({error: 'Gambar QRIS tidak valid (gunakan PNG/JPG/WEBP maks 2MB).'});
      return;
    }
    if (type === 'qris' && !qrisCheck.value) {
      res.status(400).json({error: 'Gambar QRIS wajib diunggah untuk metode QRIS.'});
      return;
    }

    const method = {
      id: `pm-${crypto.randomUUID().slice(0, 8)}`,
      name,
      type,
      accountNumber: accountNumber || 'QRIS Digital',
      accountHolder,
      qrisImage: qrisCheck.value,
      instructions: instructions || 'Lakukan pembayaran sesuai nominal lalu unggah bukti transfer.',
      isActive,
    };

    db.paymentMethods.push(method);
    saveDb(db);
    broadcastStateChange('payment_method:created', `Metode pembayaran ditambahkan: ${name}`);
    res.status(201).json({paymentMethod: method, revision: db.revision});
  });

  app.put('/api/payment-methods/:id', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const idx = db.paymentMethods.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Metode pembayaran tidak ditemukan.'});
      return;
    }

    const existing = db.paymentMethods[idx];
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const type: PaymentMethodType =
      req.body?.type === 'bank' || req.body?.type === 'ewallet' || req.body?.type === 'qris'
        ? req.body.type
        : existing.type;
    const accountNumber =
      typeof req.body?.accountNumber === 'string' ? req.body.accountNumber.trim() : existing.accountNumber;
    const accountHolder =
      typeof req.body?.accountHolder === 'string' ? req.body.accountHolder.trim() : existing.accountHolder;
    const instructions =
      typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : existing.instructions;
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive;
    const qrisCheck =
      req.body?.qrisImage !== undefined
        ? sanitizeImageInput(req.body.qrisImage)
        : {valid: true, value: existing.qrisImage};

    if (!name || !accountHolder) {
      res.status(400).json({error: 'Nama metode dan pemilik akun tidak valid.'});
      return;
    }
    if (!qrisCheck.valid) {
      res.status(400).json({error: 'Gambar QRIS tidak valid.'});
      return;
    }

    db.paymentMethods[idx] = {
      ...existing,
      name,
      type,
      accountNumber: accountNumber || 'QRIS Digital',
      accountHolder,
      qrisImage: qrisCheck.value,
      instructions,
      isActive,
    };
    saveDb(db);
    broadcastStateChange('payment_method:updated', `Metode pembayaran diperbarui: ${name}`);
    res.json({paymentMethod: db.paymentMethods[idx], revision: db.revision});
  });

  app.delete('/api/payment-methods/:id', authenticate, requireAdmin, (req, res) => {
    const db = getDb();
    const idx = db.paymentMethods.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Metode pembayaran tidak ditemukan.'});
      return;
    }
    const removed = db.paymentMethods[idx];
    db.paymentMethods.splice(idx, 1);
    saveDb(db);
    broadcastStateChange('payment_method:deleted', `Metode pembayaran dihapus: ${removed.name}`);
    res.json({success: true, revision: db.revision});
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'Endpoint tidak ditemukan.'});
  });

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build belum tersedia.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Casper Kas server & WebSocket listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server Casper Kas:', err);
  process.exit(1);
});

import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import type {PublicUser, UserRole} from '../src/types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export function hashPassword(password: string, existingSalt?: string): {hash: string; salt: string} {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return {hash: derived, salt};
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, target);
}

export interface TokenPayload {
  sub: string;
  role: UserRole;
  activeRole?: UserRole;
  roomCode?: string;
  exp: number;
}

export function signAuthToken(
  userId: string,
  role: UserRole,
  activeRole?: UserRole,
  roomCode?: string,
): string {
  const payload: TokenPayload = {
    sub: userId,
    role,
    activeRole,
    roomCode,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, signature] = parts;
  if (!encoded || !signature) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  activeRole?: UserRole;
  roomCode?: string;
}

export function createAuthMiddleware(getUserById: (id: string) => PublicUser | null) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.'});
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.'});
      return;
    }
    const user = getUserById(payload.sub);
    if (!user) {
      res.status(401).json({error: 'Akun pengguna tidak ditemukan.'});
      return;
    }
    req.authUser = user;
    req.activeRole = payload.activeRole || user.role;
    req.roomCode = payload.roomCode;
    next();
  };
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({error: 'Autentikasi diperlukan.'});
    return;
  }
  if (req.authUser.role !== 'admin' || req.activeRole !== 'admin') {
    res.status(403).json({error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin.'});
    return;
  }
  next();
}

export type UserRole = 'admin' | 'anggota';

export type MemberStatus = 'aktif' | 'nonaktif';

export type TransactionType = 'income' | 'expense';

export type PaymentMethodType = 'bank' | 'ewallet' | 'qris';

export type PaymentSubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  memberId: string | null;
}

export interface RoomConnection {
  activeRole: UserRole;
  adminCode: string;
  revision: number;
}

export interface PresenceInfo {
  onlineCount: number;
  adminOnline: boolean;
  membersOnline: number;
}

export interface RealtimeMessage {
  type: 'sync:init' | 'state:changed' | 'presence:update' | 'room:code_rotated';
  eventName?: string;
  revision: number;
  presence?: PresenceInfo;
  adminCode?: string;
  message?: string;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  phone: string;
  division: string;
  joinedAt: string;
  status: MemberStatus;
}

export interface MemberPaymentSummary extends Member {
  hasPaidCurrentMonth: boolean;
  hasPendingCurrentMonth: boolean;
  lastPaidAt: string | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  date: string;
  receiptImage: string | null;
  memberId: string | null;
  memberName: string | null;
  paymentSubmissionId: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodType;
  accountNumber: string;
  accountHolder: string;
  qrisImage: string | null;
  instructions: string;
  isActive: boolean;
}

export interface PaymentSubmission {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  methodId: string;
  methodName: string;
  amount: number;
  period: string;
  note: string;
  proofImage: string;
  status: PaymentSubmissionStatus;
  adminNote: string | null;
  submittedAt: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
}

export interface TreasurySettings {
  communityName: string;
  monthlyDueAmount: number;
  currentPeriod: string;
  dueDayOfMonth: number;
}

export interface DashboardSummary {
  balance: number;
  totalIncome: number;
  totalExpense: number;
  monthlyDueAmount: number;
  currentPeriod: string;
  dueDayOfMonth: number;
  activeMemberCount: number;
  paidCount: number;
  unpaidCount: number;
  pendingPaymentsCount: number;
  revision: number;
  recentTransactions: Transaction[];
  memberStatuses?: MemberPaymentSummary[];
}

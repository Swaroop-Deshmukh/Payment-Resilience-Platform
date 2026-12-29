export interface UserResponse {
  id: number;
  fullName: string;
  email: string;
  status: string;
  role: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  userId: number;
  fullName: string;
  email: string;
  role: string;
}

export interface WalletResponse {
  id: number;
  userId: number;
  currency: string;
  balancePaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransferRequest {
  sourceWalletId: number;
  destinationWalletId: number;
  amountPaise: number;
}

export interface TransferResponse {
  transactionReference: string;
  sourceWalletId: number;
  destinationWalletId: number;
  amountPaise: number;
  currency: string;
  status: string;
  createdAt: string;
  completedAt: string | null;
}

export interface LedgerEntryResponse {
  id: number;
  walletId: number;
  entryType: string;
  amountPaise: number;
  createdAt: string;
}

export interface TransactionDetailResponse {
  transactionReference: string;
  sourceWalletId: number;
  destinationWalletId: number;
  amountPaise: number;
  currency: string;
  status: string;
  createdAt: string;
  completedAt: string | null;
  ledgerEntries: LedgerEntryResponse[];
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface PaginationParams {
  page?: number;
  size?: number;
}

export interface AdminMetricsResponse {
  totalUsers: number;
  totalWallets: number;
  totalVolumePaise: number;
  completedCount: number;
  failedCount: number;
  pendingOutboxCount: number;
}

export interface OutboxEventResponse {
  id: number;
  eventId: string;
  aggregateId: string;
  eventType: string;
  status: string;
  retryCount: number;
  createdAt: string;
  publishedAt: string | null;
  lockedAt: string | null;
}

export interface ReconciliationResponse {
  totalDebitsPaise: number;
  totalCreditsPaise: number;
  ledgerBalanced: boolean;
  mismatchedWalletsCount: number;
  invalidCompletedTransactionsCount: number;
  totalWalletsChecked: number;
  totalCompletedTransactionsChecked: number;
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message?: string;
  details?: Record<string, string>;
}

export interface OutboxRecoveryResponse {
  id: number;
  eventId: string;
  aggregateId: string;
  eventType: string;
  status: string;
  retryCount: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface ConsumerDeadLetterResponse {
  id: number;
  eventId: string | null;
  topic: string;
  errorMessage: string;
  status: string;
  replayAttempts: number;
  replayedBy: string | null;
  replayedAt: string | null;
  createdAt: string;
}

export interface ReconciliationRunResponse {
  id: number;
  status: string;
  totalDebitsPaise: number;
  totalCreditsPaise: number;
  ledgerBalanced: boolean;
  mismatchedWalletsCount: number;
  invalidCompletedTransactionsCount: number;
  totalWalletsChecked: number;
  totalCompletedTransactionsChecked: number;
  startedAt: string;
  completedAt: string;
}

export interface ReconciliationMismatchResponse {
  id: number;
  mismatchType: string;
  entityType: string;
  entityId: string;
  expectedValue: string;
  actualValue: string;
  details: string;
  createdAt: string;
}

export interface BeneficiaryResponse {
  id: number;
  targetWalletId: number;
  nickname: string;
  createdAt: string;
}

export interface NotificationResponse {
  id: number;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AdminAuditLogResponse {
  id: number;
  adminEmail: string;
  action: string;
  targetResource: string;
  result: string;
  details: string;
  createdAt: string;
}

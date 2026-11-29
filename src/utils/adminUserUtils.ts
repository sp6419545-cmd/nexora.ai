export const OWNER_SUPER_ADMIN_EMAIL = 'vermasantosh15885@gmail.com';

export type SuspensionDurationPreset = '24h' | '7d' | '30d' | 'permanent';
export type AccountStatusFilter = 'all' | 'active' | 'suspended' | 'removed';

export interface AdminAccountRow {
  id: string;
  name: string;
  email: string;
  grade: string;
  role: string;
  accountStatus: 'active' | 'suspended' | 'removed';
  status: 'Active' | 'Suspended' | 'Removed';
  suspensionReason?: string;
  suspendedUntilMs?: number | null;
  createdAtMs?: number;
  testsTaken: number;
  xp: number;
}

export function isOwnerSuperAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === OWNER_SUPER_ADMIN_EMAIL;
}

export function computeSuspensionExpiryMs(
  preset: SuspensionDurationPreset,
  nowMs: number = Date.now()
): number | null {
  switch (preset) {
    case '24h':
      return nowMs + 24 * 60 * 60 * 1000;
    case '7d':
      return nowMs + 7 * 24 * 60 * 60 * 1000;
    case '30d':
      return nowMs + 30 * 24 * 60 * 60 * 1000;
    case 'permanent':
    default:
      return null;
  }
}

export function isSuspensionExpired(
  accountStatus?: string | null,
  suspendedUntilMs?: number | null,
  nowMs: number = Date.now()
): boolean {
  if (accountStatus !== 'suspended') return false;
  if (typeof suspendedUntilMs !== 'number' || !Number.isFinite(suspendedUntilMs) || suspendedUntilMs <= 0) {
    return false;
  }
  return suspendedUntilMs <= nowMs;
}

export function formatSuspensionRemaining(
  suspendedUntilMs?: number | null,
  nowMs: number = Date.now()
): string {
  if (typeof suspendedUntilMs !== 'number' || !Number.isFinite(suspendedUntilMs) || suspendedUntilMs <= 0) {
    return 'Permanent suspension until reactivated by Owner';
  }
  const diff = suspendedUntilMs - nowMs;
  if (diff <= 0) return 'Suspension expired';
  const totalMinutes = Math.ceil(diff / (60 * 1000));
  if (totalMinutes < 60) return `${totalMinutes} minute(s) remaining`;
  const totalHours = Math.ceil(totalMinutes / 60);
  if (totalHours < 48) return `${totalHours} hour(s) remaining`;
  const days = Math.ceil(totalHours / 24);
  return `${days} day(s) remaining`;
}

export function mapAccountStatusLabel(
  accountStatus?: string | null
): 'Active' | 'Suspended' | 'Removed' {
  if (accountStatus === 'suspended') return 'Suspended';
  if (accountStatus === 'removed') return 'Removed';
  return 'Active';
}

export function filterAdminAccounts(
  rows: AdminAccountRow[],
  options: { searchQuery: string; statusFilter: AccountStatusFilter }
): AdminAccountRow[] {
  const q = options.searchQuery.trim().toLowerCase();
  return rows.filter((row) => {
    if (options.statusFilter !== 'all' && row.accountStatus !== options.statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      row.name.toLowerCase().includes(q) ||
      row.email.toLowerCase().includes(q) ||
      row.id.toLowerCase().includes(q)
    );
  });
}

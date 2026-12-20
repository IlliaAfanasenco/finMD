import type { Permission } from '@/domain/access/permissions';
import type { FinancialTransaction } from '@/domain/finance/model';
import { transferAccountAccess } from '@/features/finance/finance-access';
import type { FinanceSession } from '@/features/finance/use-finance';

export function transactionNumber(id: string) {
  return 'TX-' + id.slice(0, 8).toUpperCase();
}

export function canActOnTransaction(
  { access, target, workspace }: Pick<FinanceSession, 'access' | 'target' | 'workspace'>,
  permission: Permission,
  row: FinancialTransaction,
) {
  return (
    !workspace.partialTransfers.has(row.id) &&
    access.can(permission, target(row.registrationId, row.id)) &&
    (!row.transfer ||
      transferAccountAccess(workspace, row, permission, (required, registrationId, id) =>
        access.can(required, target(registrationId, id)),
      ))
  );
}
